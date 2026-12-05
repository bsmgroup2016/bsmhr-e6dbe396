import { describe, expect, test } from "bun:test";
import { buildBody, askAiJson } from "./ai.server";
import { clearIntegrationCache, toProvider, type IntegrationRow } from "./api-integrations.server";

const gemini = { name: "gemini", label: "Google Gemini", url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions", apiKey: "fixture-gemini", model: "gemini-4-carbon", extra: {} };
const openai = { name: "openai", label: "OpenAI", url: "https://api.openai.com/v1/chat/completions", apiKey: "fixture-openai", model: "gpt-6.2-sol", extra: {} };

describe("direct Gemini and OpenAI OCR only", () => {
  test("removed Claude OCR rows cannot resolve by endpoint, label or model", () => {
    const row: IntegrationRow = { id: "fixture", category: "ocr", label: "Reader", url: "https://api.bsmengg.com/v1/chat/completions", model: "hr-brain", api_key: "fixture-only", env_key: null, priority: 1, enabled: true, updated_at: "2026-11-25" };
    expect(toProvider({ ...row, url: "https://api.anthropic.com/v1/messages" })).toBeNull();
    expect(toProvider({ ...row, label: "Claude" })).toBeNull();
    expect(toProvider({ ...row, model: "claude-sonnet" })).toBeNull();
    expect(toProvider({ ...row, category: "chatbot", label: "Claude" })?.name).toBe("Claude");
  });

  test("Gemini forwards images and PDFs with high-effort structured OCR", () => {
    const body = buildBody(gemini, { instruction: "Read the printed dates", dataUrl: "data:application/pdf;base64,fixture" });
    expect(body).toMatchObject({ model: "gemini-4-carbon", reasoning_effort: "high" });
    expect(body).not.toHaveProperty("stream");
    expect(body.messages[1]?.content).toEqual([
      { type: "text", text: "Read the printed dates" },
      { type: "image_url", image_url: { url: "data:application/pdf;base64,fixture" } },
    ]);
  });

  test("OpenAI forwards PDFs as document file data with high-effort OCR", () => {
    const body = buildBody(openai, { instruction: "Read the IPA", dataUrl: "data:application/pdf;base64,fixture" });
    expect(body).toMatchObject({ model: "gpt-6.2-sol", reasoning_effort: "high" });
    expect(body.messages[1]?.content).toEqual([
      { type: "text", text: "Read the IPA" },
      { type: "file", file: { filename: "document.pdf", file_data: "data:application/pdf;base64,fixture" } },
    ]);
  });

  test("enabled AI Brain, Claude and custom OCR rows are ignored; only direct OpenAI runs", async () => {
    const originalFetch = globalThis.fetch;
    const oldService = process.env['SB_SERVICE_ROLE_KEY'];
    const called: string[] = [];
    process.env['SB_SERVICE_ROLE_KEY'] = "fixture-service";
    clearIntegrationCache();
    globalThis.fetch = (async (input, init) => {
      const url = String(input);
      if (url.includes("/rest/v1/api_integrations")) {
        return Response.json([
          { id: "gemini", category: "ocr", label: "Google Gemini", url: gemini.url, model: gemini.model, api_key: "unused", enabled: false, priority: 1 },
          { id: "openai", category: "ocr", label: "OpenAI", url: openai.url, model: openai.model, api_key: "fixture-openai", enabled: true, priority: 2 },
          { id: "claude", category: "ocr", label: "Claude", url: "https://api.anthropic.com/v1/messages", model: "claude-sonnet", api_key: "fixture-removed", priority: 3, enabled: true },
          { id: "brain", category: "ocr", label: "AI Brain", url: "https://api.bsmengg.com/v1/chat/completions", model: "hr-brain", api_key: "fixture-brain", priority: 4, enabled: true },
          { id: "custom", category: "ocr", label: "Custom", url: "https://example.com/v1/chat/completions", model: "custom", api_key: "fixture-custom", priority: 5, enabled: true },
        ]);
      }
      called.push(url);
      expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer fixture-openai");
      expect(JSON.parse(String(init?.body)).model).toBe("gpt-6.2-sol");
      return Response.json({ choices: [{ message: { content: '{"employeeName":"OCR Fixture"}' } }] });
    }) as typeof fetch;
    try {
      expect(await askAiJson({ instruction: "Read", dataUrl: "data:image/png;base64,fixture" })).toEqual({ employeeName: "OCR Fixture" });
      expect(called).toEqual([openai.url]);
    } finally {
      globalThis.fetch = originalFetch;
      if (oldService === undefined) delete process.env['SB_SERVICE_ROLE_KEY']; else process.env['SB_SERVICE_ROLE_KEY'] = oldService;
      clearIntegrationCache();
    }
  });
});
