import { describe, expect, test } from "bun:test";
import { buildGeminiRequest, buildOpenAiRequest, verifyTimeCardConsensus, ConsensusProviderError, CARBON_MODEL, SOL_MODEL, TARGETED_STATIC_PROMPT, type ConsensusDependencies } from "./time-card-consensus.server";
import type { FlatTimeCard } from "@/core/time-card-consensus";

const image = "data:image/png;base64,Zml4dHVyZQ==";
const row: FlatTimeCard = { card_index: 1, employee_name: "Fixture Worker", employee_code: "B-999", fin: null, site_name: "Fixture Site", date: "2026-11-01", in_time: "07:00", out_time: "20:00", break_minutes: 60, reported_total_hours: 12, confidence: 0.9, normal_hours: 8, ot_hours: 4 };
const completion = (data: unknown) => Response.json({ choices: [{ message: { content: JSON.stringify(data) } }] });
const google = (rows: FlatTimeCard[]) => Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify({ rows }) }] } }] });

function harness(handle: (url: string, body: Record<string, any>) => Response | Promise<Response>) {
  const calls: { url: string; body: Record<string, any> }[] = [];
  const send = Object.assign(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input), body = JSON.parse(String(init?.body)) as Record<string, any>;
    calls.push({ url, body });
    return handle(url, body);
  }, { preconnect: fetch.preconnect });
  const deps: ConsensusDependencies = { geminiKey: "fixture-google", openaiKey: "fixture-openai", fetch: send };
  return { deps, calls };
}

describe("Gemini OCR with flagged-only OpenAI review", () => {
  test("provider diagnostics distinguish unavailable model, quota and timeout", () => {
    expect(new ConsensusProviderError("Gemini", 404).message).toBe("Gemini OCR requested model is unavailable (HTTP 404) — model gemini-4-carbon");
    expect(new ConsensusProviderError("OpenAI", 429).message).toBe("OpenAI OCR rate limit reached (HTTP 429) — model gpt-6.2-sol");
    expect(new ConsensusProviderError("Gemini", null, "timeout").reason).toBe("timeout");
    expect(new ConsensusProviderError("Gemini", null, "network").message).toContain("connection failed");
  });
  test("a clear Gemini row needs no OpenAI call and never calls 9Router", async () => {
    const h = harness(url => {
      if (url.includes("api.bsmengg.com")) throw new Error("9Router must not be called");
      if (url.includes("api.openai.com")) throw new Error("OpenAI must not read a clear row");
      return google([row]);
    });
    const results = await verifyTimeCardConsensus(image, h.deps);
    expect(h.calls.map(call => call.url)).toEqual([`https://generativelanguage.googleapis.com/v1beta/models/gemini-4-carbon:generateContent`]);
    expect(results[0]).toMatchObject({ calculated_hours: 12, flagged_fields: [], tie_breaker_failed: false });
  });
  test("OpenAI reviews only Gemini's uncertain cells and can resolve them", async () => {
    const uncertain = { ...row, out_time: "19:00", break_minutes: null };
    const h = harness(url => url.includes("googleapis.com") ? google([uncertain]) : completion({ ot_hours: 3, reported_total_hours: 11 }));
    const results = await verifyTimeCardConsensus(image, h.deps);
    const targeted = h.calls.find(call => call.url.includes("api.openai.com"));
    expect(h.calls).toHaveLength(2);
    expect(targeted?.body.response_format.json_schema.schema.required).toEqual(["ot_hours", "reported_total_hours"]);
    expect(results[0]).toMatchObject({ row: { ot_hours: 3, reported_total_hours: 11 }, flagged_fields: [], tie_breaker_failed: false });
  });
  test("OpenAI failure preserves Gemini readings and leaves the row flagged for a person", async () => {
    const h = harness(url => url.includes("googleapis.com") ? google([{ ...row, employee_name: null }]) : new Response(null, { status: 401 }));
    const results = await verifyTimeCardConsensus(image, h.deps);
    expect(results[0]).toMatchObject({ tie_breaker_failed: true, row: { employee_name: null } });
    expect(results[0]?.flagged_fields).toContain("employee_name");
  });
  test("missing OpenAI configuration leaves only the uncertain fields for human review", async () => {
    const h = harness(url => url.includes("googleapis.com") ? google([{ ...row, employee_name: null }]) : completion({}));
    const result = await verifyTimeCardConsensus(image, { ...h.deps, openaiKey: "" });
    expect(h.calls).toHaveLength(1);
    expect(result[0]).toMatchObject({ tie_breaker_failed: true, flagged_fields: ["employee_name"] });
  });
  test("independent flagged rows run three at a time and retain date order and hours", async () => {
    const good = Array.from({ length: 7 }, (_, index) => ({ ...row, employee_name: null, date: `2026-11-${String(index + 1).padStart(2, "0")}` }));
    let active = 0, maximum = 0;
    const h = harness(async url => {
      if (url.includes("googleapis.com")) return google(good);
      active++; maximum = Math.max(maximum, active);
      await new Promise(resolve => setTimeout(resolve, 2)); active--;
      return completion({ employee_name: row.employee_name });
    });
    const result = await verifyTimeCardConsensus(image, h.deps);
    expect(maximum).toBe(3);
    expect(result.map(r => r.row.date)).toEqual(good.map(r => r.date));
    expect(result.every(r => r.row.normal_hours === 8 && r.row.ot_hours === 4 && !r.tie_breaker_failed)).toBe(true);
  });
  test("a rate-limit response stops later targeted batches without losing review flags", async () => {
    const good = Array.from({ length: 7 }, (_, index) => ({ ...row, employee_name: null, date: `2026-11-${String(index + 1).padStart(2, "0")}` }));
    const h = harness(url => url.includes("googleapis.com") ? google(good) : new Response(null, { status: 429 }));
    const result = await verifyTimeCardConsensus(image, h.deps);
    expect(h.calls.filter(c => c.url.includes("api.openai.com"))).toHaveLength(3);
    expect(result).toHaveLength(7);
    expect(result.every(r => r.tie_breaker_failed && r.flagged_fields.includes("employee_name"))).toBe(true);
  });
  test("uses official gemini-4-carbon with high-resolution structured JSON", () => {
    const body = buildGeminiRequest(image);
    expect(body.systemInstruction.parts[0]?.text).toContain("MISPLACED MONTH: if the month box is blank and the year box contains a handwritten integer from 1 to 12, interpret that integer as the MONTH");
    expect(body.systemInstruction.parts[0]?.text).toContain("never silently substitute a different year");
    expect(body.systemInstruction.parts[0]?.text).toContain("flag month uncertainty for human editing");
    expect(body.generationConfig).toMatchObject({ responseMimeType: "application/json", mediaResolution: "MEDIA_RESOLUTION_HIGH", thinkingConfig: { thinkingLevel: "HIGH" } });
    expect(body.generationConfig.responseJsonSchema.properties.rows.items.additionalProperties).toBe(false);
    expect(CARBON_MODEL).toBe("gemini-4-carbon");
  });
  test("targeted high-effort reading has strict flagged-only output", () => {
    const body = buildOpenAiRequest(image, row, ["out_time"]);
    expect(body).toMatchObject({ model: "gpt-6.2-sol", reasoning_effort: "high", max_completion_tokens: 2000 });
    expect(SOL_MODEL).toBe("gpt-6.2-sol");
    expect(body.response_format.json_schema.strict).toBe(true);
    expect(body.response_format.json_schema.schema.required).toEqual(["out_time"]);
    expect(Object.keys(body.response_format.json_schema.schema.properties)).toEqual(["out_time"]);
  });
  test("keeps the static cache prefix identical across changed rows and targets", () => {
    const a = buildOpenAiRequest(image, row, ["out_time"]);
    const b = buildOpenAiRequest(image, { ...row, employee_name: "Other fixture" }, ["employee_name"]);
    expect(a.messages[0]?.content).toBe(TARGETED_STATIC_PROMPT);
    expect(a.messages[0]?.content).toBe(b.messages[0]?.content);
    expect(a.messages[1]?.content).not.toEqual(b.messages[1]?.content);
  });
  test("mandatory Gemini authentication or account quota failure never bypasses the account", async () => {
    for (const status of [401, 402, 403, 429]) {
      const h = harness(() => new Response(null, { status }));
      await expect(verifyTimeCardConsensus(image, h.deps)).rejects.toThrow("Gemini OCR");
      expect(h.calls).toHaveLength(1);
    }
  });
  test("OpenAI billing failure does not spend on alternate models or later groups", async () => {
    const good = Array.from({ length: 4 }, (_, index) => ({ ...row, employee_name: null, date: `2026-11-0${index + 1}` }));
    const h = harness(url => url.includes("googleapis.com") ? google(good) : new Response(null, { status: 402 }));
    const results = await verifyTimeCardConsensus(image, h.deps);
    expect(h.calls.filter(c => c.url.includes("api.openai.com"))).toHaveLength(3);
    expect(results.every(r => r.tie_breaker_failed)).toBe(true);
  });
  test("unavailable primary Gemini uses the authorized same-provider fallback and records its model", async () => {
    const h = harness(url => url.includes("gemini-4-carbon") ? new Response(null, { status: 404 }) : google([row]));
    const result = await verifyTimeCardConsensus(image, h.deps);
    expect(h.calls[1]?.url).toContain("gemini-3.8-flash:generateContent");
    expect(result[0]?.verification_model).toBe("gemini-3.8-flash");
  });
  test("two primary Gemini timeouts use one alternate attempt, never an unbounded retry", async () => {
    const h = harness(url => url.includes("gemini-4-carbon") ? Promise.reject(new DOMException("timeout", "TimeoutError")) : google([row]));
    expect((await verifyTimeCardConsensus(image, h.deps))[0]?.verification_model).toBe("gemini-3.8-flash");
    expect(h.calls.filter(c => c.url.includes("googleapis.com"))).toHaveLength(3);
  });
  test("failed Gemini fallback identifies the attempted model", async () => {
    const h = harness(url => url.includes("gemini-4-carbon") ? new Response(null, { status: 404 }) : new Response(null, { status: 402 }));
    await expect(verifyTimeCardConsensus(image, h.deps)).rejects.toThrow("gemini-3.8-flash");
    expect(h.calls).toHaveLength(2);
  });
  test("OpenAI model failure retries only flagged cells with gpt-6.1-sol", async () => {
    const h = harness((url, body) => url.includes("googleapis.com") ? google([{ ...row, employee_name: null }]) : body.model === "gpt-6.2-sol" ? new Response(null, { status: 503 }) : completion({ employee_name: row.employee_name }));
    const result = await verifyTimeCardConsensus(image, h.deps);
    const calls = h.calls.filter(c => c.url.includes("api.openai.com"));
    expect(calls.map(c => c.body.model)).toEqual(["gpt-6.2-sol", "gpt-6.1-sol"]);
    expect(calls[1]?.body.response_format.json_schema.schema.required).toEqual(["employee_name"]);
    expect(result[0]?.flagged_fields).toEqual([]);
  });
  test("unrequested OpenAI edits are rejected rather than altering Gemini fields", async () => {
    const h = harness(url => url.includes("googleapis.com") ? google([{ ...row, employee_name: null }]) : completion({ employee_name: row.employee_name, ot_hours: 99 }));
    const result = await verifyTimeCardConsensus(image, h.deps);
    expect(result[0]?.tie_breaker_failed).toBe(true);
    expect(result[0]?.row.ot_hours).toBe(4);
  });
});
