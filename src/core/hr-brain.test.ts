import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import {
  CHATBOT_BRAIN_BASE_URL,
  HR_BRAIN_BASE_URL,
  chatbotBrainBaseUrl,
  hrBrainBody,
} from "./hr-brain";
import { handleHrBrain } from "../lib/hr-brain.server";

describe("AI Brain and Chat Brain separation", () => {
  test("Chat Brain uses api2 while internal AI Brain keeps api", () => {
    expect(CHATBOT_BRAIN_BASE_URL).toBe("https://api2.bsmengg.com/v1");
    expect(HR_BRAIN_BASE_URL).toBe("https://api.bsmengg.com/v1");
  });
  test("a server override wins, blank overrides fall back, trailing slashes are trimmed", () => {
    expect(chatbotBrainBaseUrl("https://other.example/v1/")).toBe("https://other.example/v1");
    expect(chatbotBrainBaseUrl("   ")).toBe(CHATBOT_BRAIN_BASE_URL);
    expect(chatbotBrainBaseUrl(undefined)).toBe(CHATBOT_BRAIN_BASE_URL);
  });
  test("chat has no direct AI Brain engine or credential path", () => {
    const source = readFileSync("src/lib/assistant.server.ts", "utf8");
    expect(source).not.toContain("HR_BRAIN_BASE_URL");
    expect(source).not.toContain("HR_BRAIN_API_KEY");
    expect(source).not.toContain("options.engine");
  });
  test("Live Chat cannot select AI Brain in the browser or server request", () => {
    expect(readFileSync("src/components/live-chat-widget.tsx", "utf8")).not.toContain("AI Brain");
    expect(readFileSync("src/routes/api/public/live-chat.ts", "utf8")).not.toContain("hr-brain");
  });
  test("the internal AI Brain route keeps api while OCR remains independent", () => {
    expect(readFileSync("src/lib/hr-brain.server.ts", "utf8")).toContain("HR_BRAIN_BASE_URL");
    expect(readFileSync("src/lib/ocr.server.ts", "utf8")).not.toContain("HR_BRAIN_BASE_URL");
  });
});

describe("AI Brain request contract", () => {
  const messages = [{ role: "user", content: "Say OK" }];
  test("always uses hr-brain even if a caller supplies another model", () => {
    expect(hrBrainBody({ messages, model: "other" }).model).toBe("hr-brain");
  });
  test("defaults to 2048 tokens and non-streaming", () => {
    expect(hrBrainBody({ messages })).toMatchObject({ max_tokens: 2048, stream: false });
  });
  test("tiny positive token budgets are raised to 1024", () => {
    expect(hrBrainBody({ messages, max_tokens: 16 }).max_tokens).toBe(1024);
    expect(hrBrainBody({ messages, max_tokens: 50 }).max_tokens).toBe(1024);
  });
  test("prepends system prompt and preserves tool messages, tools and temperature", () => {
    const tools = [{ type: "function" as const, function: { name: "lookup", parameters: { type: "object" } } }];
    const body = hrBrainBody({ messages, systemPrompt: "System", temperature: 0.2, tools });
    expect(body.messages).toEqual([{ role: "system", content: "System" }, ...messages]);
    expect(body.tools).toEqual(tools);
    expect(body.temperature).toBe(0.2);
  });
  test("rejects empty messages and invalid options", () => {
    expect(() => hrBrainBody({ messages: [] })).toThrow();
    expect(() => hrBrainBody({ messages, temperature: 4 })).toThrow();
    expect(() => hrBrainBody({ messages, max_tokens: -1 })).toThrow();
  });
});

describe("AI Brain authenticated forwarding", () => {
  function setup(options: { signedIn?: boolean; admin?: boolean; upstream?: Response } = {}) {
    let forwarded: { url: string; init?: RequestInit } | null = null;
    const deps = {
      verifyUser: async () => options.signedIn === false ? null : "test-user",
      isAdmin: async () => options.admin !== false,
      apiKey: (): string | undefined => "fixture-only-credential",
      baseUrl: () => undefined,
      fetch: (async (url: string | URL | Request, init?: RequestInit) => {
        forwarded = { url: String(url), ...(init ? { init } : {}) };
        return options.upstream ?? Response.json({ model: "hr-brain", choices: [{ message: { content: "OK" } }] });
      }) as typeof fetch,
    };
    return { deps, forwarded: () => forwarded };
  }
  const request = (stream = false) => new Request("https://hrbsm.xyz/api/public/hr-brain", {
    method: "POST", body: JSON.stringify({ messages: [{ role: "user", content: "Say OK" }], stream }),
  });
  test("signed-out requests never reach the provider", async () => {
    const s = setup({ signedIn: false });
    expect((await handleHrBrain(request(), s.deps)).status).toBe(401);
    expect(s.forwarded()).toBeNull();
  });
  test("non-admin requests never reach the provider", async () => {
    const s = setup({ admin: false });
    expect((await handleHrBrain(request(), s.deps)).status).toBe(403);
    expect(s.forwarded()).toBeNull();
  });
  test("forwards the exact endpoint and standard request with defaults", async () => {
    const s = setup();
    const response = await handleHrBrain(request(), s.deps);
    expect(await response.json()).toMatchObject({ model: "hr-brain" });
    const call = s.forwarded();
    expect(call?.url).toBe("https://api.bsmengg.com/v1/chat/completions");
    expect(JSON.parse(String(call?.init?.body))).toMatchObject({ model: "hr-brain", max_tokens: 2048, stream: false });
    expect(new Headers(call?.init?.headers).get("Authorization")).toBe("Bearer fixture-only-credential");
  });
  test("SSE bytes pass through without JSON wrapping", async () => {
    const bytes = 'data: {"choices":[{"delta":{"content":"OK"}}]}\n\ndata: [DONE]\n\n';
    const s = setup({ upstream: new Response(bytes, { headers: { "Content-Type": "text/event-stream" } }) });
    const response = await handleHrBrain(request(true), s.deps);
    expect(response.headers.get("Content-Type")).toBe("text/event-stream");
    expect(await response.text()).toBe(bytes);
  });
  test("saved AI Brain settings supply the endpoint and model after authorization", async () => {
    const s = setup();
    const response = await handleHrBrain(request(), {
      ...s.deps,
      apiKey: async () => "fixture-only-credential",
      baseUrl: async () => "https://api.bsmengg.com/v1",
      model: async () => "saved-brain-model",
    });
    expect(response.status).toBe(200);
    expect(s.forwarded()?.url).toBe("https://api.bsmengg.com/v1/chat/completions");
    expect(JSON.parse(String(s.forwarded()?.init?.body)).model).toBe("saved-brain-model");
  });
  test("unauthorized requests never read saved AI Brain credentials", async () => {
    const s = setup({ signedIn: false });
    let reads = 0;
    const response = await handleHrBrain(request(), {
      ...s.deps,
      apiKey: async () => { reads++; return undefined; },
    });
    expect(response.status).toBe(401);
    expect(reads).toBe(0);
  });
  test("calls Worker fetch unbound to avoid Illegal invocation", async () => {
    const s = setup();
    let invoked = false;
    s.deps.fetch = (async function (this: unknown, _input: string | URL | Request, _init?: RequestInit) {
      if (this !== undefined) throw new TypeError("Illegal invocation");
      invoked = true;
      return Response.json({ model: "hr-brain", choices: [{ message: { content: "OK" } }] });
    }) as typeof fetch;
    const response = await handleHrBrain(request(), s.deps);
    expect(response.status).toBe(200);
    expect(invoked).toBe(true);
  });
  test("non-200 provider errors surface status without reflecting provider secrets", async () => {
    const s = setup({ upstream: new Response("fixture-only-credential", { status: 401 }) });
    const response = await handleHrBrain(request(), s.deps);
    expect(response.status).toBe(502);
    const text = await response.text();
    expect(text).toContain("401");
    expect(text).not.toContain("fixture-only-credential");
  });
  test("missing secret returns configuration error without forwarding", async () => {
    const s = setup(); s.deps.apiKey = () => undefined;
    expect((await handleHrBrain(request(), s.deps)).status).toBe(503);
    expect(s.forwarded()).toBeNull();
  });
  test("preflight permits known origins without authentication", async () => {
    const s = setup({ signedIn: false });
    const response = await handleHrBrain(new Request("https://hrbsm.xyz/api/public/hr-brain", {
      method: "OPTIONS", headers: { Origin: "https://www.hrbsm.xyz" },
    }), s.deps);
    expect(response.status).toBe(204);
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe("https://www.hrbsm.xyz");
    expect(s.forwarded()).toBeNull();
  });
  test("untrusted origins are blocked", async () => {
    const s = setup();
    expect((await handleHrBrain(new Request("https://hrbsm.xyz/api/public/hr-brain", {
      method: "OPTIONS", headers: { Origin: "https://untrusted.example" },
    }), s.deps)).status).toBe(403);
  });

  const helper = { apiKey: "fixture-helper-credential", baseUrl: "https://api2.bsmengg.com/v1", model: "chat-brain" };
  const completion = (model: string, content: string) => Response.json({ model, choices: [{ message: { content } }] });

  test("returns independent AI Brain and Chat Brain opinions from two bounded requests", async () => {
    const s = setup();
    const calls: { url: string; model: string }[] = [];
    s.deps.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
      const target = String(url);
      const model = JSON.parse(String(init?.body)).model;
      calls.push({ url: target, model });
      return target.includes("api2.") ? completion("chat-brain-upstream", "Second opinion") : completion("brain-upstream", "Primary opinion");
    }) as typeof fetch;
    const response = await handleHrBrain(request(), { ...s.deps, helper: () => helper });
    expect(response.status).toBe(200);
    const result = await response.json();
    expect(result.provider).toBe("AI Brain");
    expect(result.choices[0].message.content).toBe("Primary opinion");
    expect(result.secondOpinion.provider).toBe("Chat Brain");
    expect(result.secondOpinion.choices[0].message.content).toBe("Second opinion");
    expect(calls.map(call => call.url)).toEqual([
      "https://api.bsmengg.com/v1/chat/completions",
      "https://api2.bsmengg.com/v1/chat/completions",
    ]);
    expect(calls.map(call => call.model)).toEqual(["hr-brain", "chat-brain"]);
  });

  test("keeps a successful AI Brain answer visible when Chat Brain fails", async () => {
    const s = setup();
    s.deps.fetch = (async (url: string | URL | Request) => String(url).includes("api2.")
      ? new Response("quota", { status: 429 }) : completion("brain-upstream", "Primary opinion")) as typeof fetch;
    const response = await handleHrBrain(request(), { ...s.deps, helper: () => helper });
    expect(response.status).toBe(200);
    const result = await response.json();
    expect(result.provider).toBe("AI Brain");
    expect(result.helperError).toContain("429");
  });

  test("keeps Chat Brain's separate answer visible when AI Brain fails", async () => {
    const s = setup();
    s.deps.fetch = (async (url: string | URL | Request) => String(url).includes("api2.")
      ? completion("chat-brain-upstream", "Second opinion") : new Response("busy", { status: 503 })) as typeof fetch;
    const response = await handleHrBrain(request(), { ...s.deps, helper: () => helper });
    expect(response.status).toBe(200);
    const result = await response.json();
    expect(result.provider).toBe("Chat Brain");
    expect(result.choices[0].message.content).toBe("Second opinion");
    expect(result.primaryError).toContain("503");
  });

  test("reports both failures without reflecting either credential", async () => {
    const s = setup();
    s.deps.fetch = (async (_url: string | URL | Request, _init?: RequestInit) => new Response("fixture-only-credential fixture-helper-credential", { status: 401 })) as typeof fetch;
    const response = await handleHrBrain(request(), { ...s.deps, helper: () => helper });
    expect(response.status).toBe(502);
    const text = await response.text();
    expect(text).toContain("AI Brain and Chat Brain");
    expect(text).not.toContain("fixture-only-credential");
    expect(text).not.toContain("fixture-helper-credential");
  });

  test("streaming never resolves or calls the second-opinion provider", async () => {
    const bytes = 'data: {"choices":[{"delta":{"content":"OK"}}]}\n\ndata: [DONE]\n\n';
    const s = setup({ upstream: new Response(bytes, { headers: { "Content-Type": "text/event-stream" } }) });
    let helperReads = 0;
    const response = await handleHrBrain(request(true), { ...s.deps, helper: () => { helperReads++; return helper; } });
    expect(response.status).toBe(200);
    expect(response.headers.get("X-AI-Provider")).toBe("AI Brain");
    expect(helperReads).toBe(0);
  });
});