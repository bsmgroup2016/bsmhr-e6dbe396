import {
  FLAT_DOCUMENT_JSON_SCHEMA, FLAT_ROW_JSON_SCHEMA,
  flatTimeCardDocumentSchema, normalizeFlatRow, calculatedHours,
  flaggedFields, mergeTargetedResolution,
  type ConsensusField, type ConsensusResult, type FlatTimeCard,
} from "@/core/time-card-consensus";
import { TIME_CARD_READ_INSTRUCTION } from "@/core/time-card-read";
import { OCR_MODELS } from "@/core/ocr-models";
import { OCR_FALLBACK_MODELS, canFallbackOcrModel } from "./ocr-model-fallback.server";

export const CARBON_MODEL = OCR_MODELS.Gemini;
export const SOL_MODEL = OCR_MODELS.OpenAI;
export const TARGETED_CONCURRENCY = 3;
const READ_PROMPT = `${TIME_CARD_READ_INSTRUCTION}\nInstead of nested cards/days, return {"rows":[...]} using the supplied flat-row schema. Preserve every worked date, including Sundays, and every distinct physical card. Do not emit genuinely OFF/empty rows. Read dates from the printed date and card's own month/year, never a guessed period. Transcribe printed identity, site, normal-hours and OT-hours separately. Transcribe reported_total_hours only if a total is printed; never add hours or perform arithmetic. Break minutes must be explicitly visible in the document; otherwise null. Illegible cells are null with lowered confidence. Never replace a source value with a plausible default.`;
export const TARGETED_STATIC_PROMPT = `You verify Singapore time-card cells against the original image. Resolve ONLY the supplied flagged field names for ONE identified card/date. Do not change any unflagged cell or perform arithmetic. Illegible values stay null; confidence must reflect uncertainty. Return only the requested keys. Fixed field definitions and schema:\n${JSON.stringify(FLAT_ROW_JSON_SCHEMA)}`;

export interface ConsensusDependencies {
  geminiKey: string;
  openaiKey: string;
  fetch?: typeof fetch;
}
export class ConsensusProviderError extends Error {
  constructor(public provider: "Gemini" | "OpenAI", public status: number | null, public reason: "timeout" | "network" | "response" = "response", public model: string | null = provider === "Gemini" ? CARBON_MODEL : SOL_MODEL) {
    super(`${provider} OCR ${status === 401 || status === 403 ? "authentication was rejected" : status === 402 ? "billing or account limit blocked the request" : status === 404 ? "requested model is unavailable" : status === 429 ? "rate limit reached" : reason === "timeout" ? "request timed out" : reason === "network" ? "connection failed" : "verification could not complete"}${status ? ` (HTTP ${status})` : ""}${model ? ` — model ${model}` : ""}`);
  }
}
function reportProviderFailure(provider: ConsensusProviderError["provider"], error: unknown) {
  // Only generated diagnostics; upstream text, keys, source images and worker identities never enter logs.
  console.warn("Timecard OCR provider failure", {
    provider,
    model: error instanceof ConsensusProviderError ? error.model : provider === "Gemini" ? CARBON_MODEL : SOL_MODEL,
    status: error instanceof ConsensusProviderError ? error.status : null,
    reason: error instanceof ConsensusProviderError ? error.reason : "invalid_response",
  });
}
function imageParts(dataUrl: string) {
  const match = /^data:(image\/(?:png|jpeg|webp|gif)|application\/pdf);base64,([A-Za-z0-9+/=\r\n]+)$/.exec(dataUrl);
  if (!match) throw new Error("Invalid time-card image or PDF data");
  return { mimeType: match[1], data: match[2], dataUrl };
}
function completionText(value: unknown): string {
  const body = value as { choices?: { message?: { content?: string } }[] };
  return body?.choices?.[0]?.message?.content ?? "";
}
function parseJson(text: string) {
  const clean = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  return JSON.parse(clean) as unknown;
}
async function post(deps: ConsensusDependencies, provider: ConsensusProviderError["provider"], url: string, headers: Record<string, string>, body: unknown, timeout: number, model?: string): Promise<unknown> {
  const send = deps.fetch ?? fetch;
  let response: Response;
  try {
    response = await send(url, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(timeout) });
  } catch (error) {
    throw new ConsensusProviderError(provider, null, error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError") ? "timeout" : "network", model);
  }
  if (!response.ok) {
    await response.body?.cancel();
    throw new ConsensusProviderError(provider, response.status, "response", model);
  }
  try { return await response.json(); } catch { throw new ConsensusProviderError(provider, null, "response", model); }
}

export function buildGeminiRequest(dataUrl: string) {
  const media = imageParts(dataUrl);
  return {
    systemInstruction: { parts: [{ text: `${READ_PROMPT}\nRead the original independently. Inspect both halves, every handwritten row, decimal OT and crossed/OFF dates. Do not copy neighbouring rows. Recheck date alignment before returning.` }] },
    contents: [{ role: "user", parts: [{ inlineData: { mimeType: media.mimeType, data: media.data } }, { text: "Read all physical cards and every worked date directly from the original." }] }],
    generationConfig: { responseMimeType: "application/json", responseJsonSchema: FLAT_DOCUMENT_JSON_SCHEMA, mediaResolution: "MEDIA_RESOLUTION_HIGH", thinkingConfig: { thinkingLevel: "HIGH" } },
  };
}
export function buildOpenAiRequest(dataUrl: string, row: FlatTimeCard, fields: ConsensusField[]) {
  const media = imageParts(dataUrl);
  const properties = Object.fromEntries(fields.map(field => [field, FLAT_ROW_JSON_SCHEMA.properties[field]]));
  return {
    model: SOL_MODEL, stream: false, reasoning_effort: "high", max_completion_tokens: 2000,
    response_format: { type: "json_schema", json_schema: { name: "timecard_flagged_cells", strict: true, schema: { type: "object", additionalProperties: false, properties, required: fields } } },
    messages: [
      { role: "system", content: TARGETED_STATIC_PROMPT },
      { role: "user", content: [
        media.mimeType === "application/pdf" ? { type: "file", file: { filename: "timecard.pdf", file_data: dataUrl } } : { type: "image_url", image_url: { url: dataUrl } },
        { type: "text", text: JSON.stringify({ card_index: row.card_index, date: row.date, flagged_fields: fields, instruction: "Locate this physical card/date and transcribe only these fields from the original; do not infer missing values." }) },
      ] },
    ],
  };
}

/** Gemini reads the whole card; OpenAI verifies only uncertain cells; a person gives final approval. */
export async function verifyTimeCardConsensus(dataUrl: string, deps: ConsensusDependencies): Promise<ConsensusResult[]> {
  imageParts(dataUrl);
  if (!deps.geminiKey) throw new Error("Official Gemini OCR key is not configured");
  const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${CARBON_MODEL}:generateContent`;
  let google: unknown;
  let verificationModel: string = CARBON_MODEL;
  const fallbackGemini = async (error: unknown) => {
    if (!canFallbackOcrModel(error)) throw error;
    verificationModel = OCR_FALLBACK_MODELS.Gemini;
    console.info("Timecard OCR model fallback", { provider: "Gemini", model: verificationModel });
    const request = buildGeminiRequest(dataUrl);
    request.generationConfig.thinkingConfig.thinkingLevel = "LOW";
    return post(deps, "Gemini", `https://generativelanguage.googleapis.com/v1beta/models/${verificationModel}:generateContent`, { "x-goog-api-key": deps.geminiKey }, request, 120_000, verificationModel);
  };
  try { google = await post(deps, "Gemini", geminiUrl, { "x-goog-api-key": deps.geminiKey }, buildGeminiRequest(dataUrl), 120_000); }
  catch (error) {
    reportProviderFailure("Gemini", error);
    if (error instanceof ConsensusProviderError && [401, 402, 403, 429].includes(error.status ?? 0)) throw error;
    const quick = buildGeminiRequest(dataUrl);
    quick.generationConfig.thinkingConfig.thinkingLevel = "LOW";
    if (error instanceof ConsensusProviderError && error.status === 404) google = await fallbackGemini(error);
    else {
      try { google = await post(deps, "Gemini", geminiUrl, { "x-goog-api-key": deps.geminiKey }, quick, 150_000); }
      catch (retryError) { reportProviderFailure("Gemini", retryError); google = await fallbackGemini(retryError); }
    }
  }
  const response = google as { candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[] };
  const text = response.candidates?.[0]?.content?.parts?.filter(part => !part.thought).map(part => part.text ?? "").join("") ?? "";
  let verified: FlatTimeCard[];
  try { verified = flatTimeCardDocumentSchema.parse(parseJson(text)).rows.map(normalizeFlatRow); }
  catch { throw new Error("Gemini returned invalid time-card JSON; no unverified result was accepted"); }

  const results: ConsensusResult[] = [];
  let paused = false;
  const resolveRow = async (verifiedRow: FlatTimeCard): Promise<ConsensusResult> => {
    const fields = flaggedFields(verifiedRow);
    const skipped = fields.length > 0 && paused;
    let row = verifiedRow, remaining = fields, failed = false;
    if (fields.length && !paused) {
      if (!deps.openaiKey) {
        failed = true;
      } else {
        try {
          const request = buildOpenAiRequest(dataUrl, row, fields);
          let answer: unknown;
          try { answer = await post(deps, "OpenAI", "https://api.openai.com/v1/chat/completions", { Authorization: `Bearer ${deps.openaiKey}` }, request, 60_000); }
          catch (error) {
            reportProviderFailure("OpenAI", error);
            if (!canFallbackOcrModel(error)) throw error;
            console.info("Timecard OCR model fallback", { provider: "OpenAI", model: OCR_FALLBACK_MODELS.OpenAI });
            answer = await post(deps, "OpenAI", "https://api.openai.com/v1/chat/completions", { Authorization: `Bearer ${deps.openaiKey}` }, { ...request, model: OCR_FALLBACK_MODELS.OpenAI }, 60_000, OCR_FALLBACK_MODELS.OpenAI);
          }
          row = mergeTargetedResolution(row, fields, parseJson(completionText(answer)));
          // OpenAI is the targeted reviewer. Deterministic checks run again; anything unresolved stays for human review.
          remaining = flaggedFields(row);
        } catch (error) {
          reportProviderFailure("OpenAI", error);
          failed = true;
          if (error instanceof ConsensusProviderError && [401, 402, 403, 404, 429].includes(error.status ?? 0)) paused = true;
        }
      }
    }
    return { row, calculated_hours: calculatedHours(row), flagged_fields: remaining, tie_breaker_failed: failed || skipped, verification_model: verificationModel };
  };
  // Flagged rows run in bounded groups after Gemini; later calls pause after provider denial or quota responses.
  for (let offset = 0; offset < verified.length; offset += TARGETED_CONCURRENCY) {
    results.push(...await Promise.all(verified.slice(offset, offset + TARGETED_CONCURRENCY).map(resolveRow)));
  }
  return results;
}
