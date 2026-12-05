/** Shared OCR selection; chatbot presets must retain their separate models. */
export const OCR_MODELS = {
  Gemini: "gemini-4-carbon",
  OpenAI: "gpt-6.2-sol",
} as const;

export function isAllowedOcrUrl(value: string): boolean {
  try {
    const host = new URL(value).hostname.toLowerCase();
    return host === "generativelanguage.googleapis.com" || host === "api.openai.com";
  } catch {
    return false;
  }
}

export function integrationPresetModel(category: "ocr" | "chatbot" | "excel_ai" | "ai_brain", provider: string, previous: string): string {
  if (category !== "ocr") return previous;
  if (provider === "Gemini") return OCR_MODELS.Gemini;
  if (provider === "OpenAI") return OCR_MODELS.OpenAI;
  return previous;
}