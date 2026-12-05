import { describe, expect, it } from "bun:test";
import { integrationPresetModel, isAllowedOcrUrl } from "./ocr-models";

describe("OCR model selections", () => {
  it("selects Gemini 4 Carbon for OCR", () => {
    expect(integrationPresetModel("ocr", "Gemini", "gemini-3.1-pro-preview")).toBe("gemini-4-carbon");
  });
  it("selects GPT 6.2 Sol for OCR", () => {
    expect(integrationPresetModel("ocr", "OpenAI", "gpt-5.5")).toBe("gpt-6.2-sol");
  });
  it("leaves chatbot models unchanged", () => {
    expect(integrationPresetModel("chatbot", "Gemini", "gemini-3.1-pro-preview")).toBe("gemini-3.1-pro-preview");
    expect(integrationPresetModel("chatbot", "OpenAI", "gpt-5.5")).toBe("gpt-5.5");
  });
  it("allows only the official Gemini and OpenAI hosts for OCR", () => {
    expect(isAllowedOcrUrl("https://generativelanguage.googleapis.com/v1beta/openai/chat/completions")).toBe(true);
    expect(isAllowedOcrUrl("https://api.openai.com/v1/chat/completions")).toBe(true);
    expect(isAllowedOcrUrl("https://api.bsmengg.com/v1/chat/completions")).toBe(false);
    expect(isAllowedOcrUrl("https://api.openai.com.example.com/v1/chat/completions")).toBe(false);
    expect(isAllowedOcrUrl("not a URL")).toBe(false);
  });
});