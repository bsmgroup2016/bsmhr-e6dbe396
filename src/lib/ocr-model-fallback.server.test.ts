import { expect, test } from "bun:test";
import { canFallbackOcrModel, OCR_FALLBACK_MODELS } from "./ocr-model-fallback.server";
test("owner-authorized fallback stays within Gemini and OpenAI; no Claude model", () => {
  expect(OCR_FALLBACK_MODELS).toEqual({ Gemini: "gemini-3.8-flash", OpenAI: "gpt-6.1-sol" });
});
test("timeouts, network, missing models and provider failures allow bounded model fallback", () => {
  for (const error of [{ reason: "timeout" }, { reason: "network" }, { status: 404 }, { status: 503 }]) expect(canFallbackOcrModel(error)).toBe(true);
});
test("rejected keys, billing and account quotas never trigger alternative model spending", () => {
  for (const status of [401, 402, 403, 429]) expect(canFallbackOcrModel({ status })).toBe(false);
  expect(canFallbackOcrModel(new Error("invalid JSON"))).toBe(false);
});