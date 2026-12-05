import { describe, expect, test } from "bun:test";
import { integrationMutationError, isAiBrainRow, isRemovedOcrProvider, type IntegrationRow } from "./api-integrations.server";

const row: IntegrationRow = {
  id: "00000000-0000-4000-8000-000000000001", category: "ocr", label: "Google Gemini",
  url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions", model: "gemini-4-carbon",
  api_key: null, env_key: "GEMINI_API_KEY", priority: 1, enabled: true, updated_at: "2026-12-05",
};

describe("two-provider OCR mutation policy", () => {
  test("no new OCR API can be created, even another official-provider row", () => {
    expect(integrationMutationError({ action: "create", category: "ocr", url: row.url }, [row])).toContain("no other OCR API can be added");
  });
  test("chatbot and Excel AI creation remain independent", () => {
    expect(integrationMutationError({ action: "create", category: "chatbot", url: "https://example.com/v1" }, [row])).toBeNull();
    expect(integrationMutationError({ action: "create", category: "excel_ai", url: "https://example.com/v1" }, [row])).toBeNull();
  });
  test("an OCR row cannot be edited into AI Brain or a custom provider", () => {
    expect(integrationMutationError({ action: "update", id: row.id, url: "https://api.bsmengg.com/v1/chat/completions" }, [row])).toContain("official Google Gemini or OpenAI");
    expect(integrationMutationError({ action: "update", id: row.id, url: "https://example.com/v1/chat/completions" }, [row])).toContain("official Google Gemini or OpenAI");
  });
  test("the separate AI Brain editor keeps its own URL but remains excluded from OCR resolution", () => {
    const brain = { ...row, label: "AI Brain", env_key: "HR_BRAIN_API_KEY" };
    expect(integrationMutationError({ action: "update", id: brain.id, url: "https://api.bsmengg.com/v1/chat/completions" }, [brain])).toBeNull();
  });
  test("official OCR URL and model edits remain allowed", () => {
    expect(integrationMutationError({ action: "update", id: row.id, url: "https://api.openai.com/v1/chat/completions" }, [row])).toBeNull();
    expect(integrationMutationError({ action: "update", id: row.id }, [row])).toBeNull();
  });
  test("AI Brain is never an OCR reader, in its own category or a legacy OCR-labelled row", () => {
    const legacy = { ...row, label: "AI Brain", url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions", env_key: "HR_BRAIN_API_KEY" };
    expect(isRemovedOcrProvider(legacy)).toBe(true);
    expect(isAiBrainRow({ ...row, category: "ai_brain", label: "AI Brain" })).toBe(true);
    expect(isAiBrainRow(row)).toBe(false);
  });
});
