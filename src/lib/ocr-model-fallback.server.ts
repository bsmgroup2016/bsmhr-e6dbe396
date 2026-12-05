/** Bounded same-vendor retries; rejected keys and account quotas are not bypassed. */
export const OCR_FALLBACK_MODELS = { Gemini: "gemini-3.8-flash", OpenAI: "gpt-6.1-sol" } as const;
export function canFallbackOcrModel(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const e = error as { status?: number | null; reason?: string };
  return e.reason === "timeout" || e.reason === "network" || e.status === 404 || (typeof e.status === "number" && e.status >= 500);
}