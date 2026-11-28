import { postChat, type ActiveProvider } from "./api-integrations.server";

export type ChatCompletion = {
  model?: string;
  choices?: { message?: { content?: string | null; tool_calls?: { id: string; function: { name: string; arguments: string } }[] } }[];
};

/** Read a chat completion even when a gateway mislabels it as a stream: plain JSON,
 * JSON followed by a stray "data: [DONE]", or real SSE chunks merged into one message. */
export function parseCompletionText(raw: string): ChatCompletion | null {
  const text = raw.trim();
  const plain = text.replace(/\s*data:\s*\[DONE\]\s*$/, "");
  try {
    return JSON.parse(plain) as ChatCompletion;
  } catch { /* try SSE below */ }
  let content = "";
  let model: string | undefined;
  let found = false;
  const calls = new Map<number, { id: string; function: { name: string; arguments: string } }>();
  for (const line of text.split(/\r?\n/)) {
    const m = /^data:\s*(.*)$/.exec(line.trim());
    if (!m || !m[1] || m[1] === "[DONE]") continue;
    let chunk: { model?: string; choices?: { delta?: { content?: string | null; tool_calls?: { index?: number; id?: string; function?: { name?: string; arguments?: string } }[] }; message?: ChatCompletion["choices"] extends (infer C)[] | undefined ? C extends { message?: infer M } ? M : never : never }[] };
    try { chunk = JSON.parse(m[1]); } catch { continue; }
    found = true;
    model ??= chunk.model;
    const choice = chunk.choices?.[0];
    if (choice?.message) return { model, choices: [{ message: choice.message }] };
    content += choice?.delta?.content ?? "";
    for (const tc of choice?.delta?.tool_calls ?? []) {
      const i = tc.index ?? 0;
      const cur = calls.get(i) ?? { id: "", function: { name: "", arguments: "" } };
      if (tc.id) cur.id = tc.id;
      if (tc.function?.name) cur.function.name += tc.function.name;
      if (tc.function?.arguments) cur.function.arguments += tc.function.arguments;
      calls.set(i, cur);
    }
  }
  if (!found) return null;
  const tool_calls = [...calls.entries()].sort((a, b) => a[0] - b[0]).map(([, c]) => c);
  return { model, choices: [{ message: { content, ...(tool_calls.length ? { tool_calls } : {}) } }] };
}

/** Give the configured first provider a head start, then hedge slow requests.
 * Only a complete, usable answer wins; cancel all losing requests immediately.
 * No settings or keys are changed and every candidate gets the same conversation.
 */
export async function chatbotCompletion(
  providers: ActiveProvider[],
  body: Record<string, unknown>,
  options: { staggerMs?: number; timeoutMs?: number; send?: typeof postChat } = {},
) {
  if (!providers.length) throw new Error("No chatbot provider is configured.");
  const controller = new AbortController();
  const send = options.send ?? postChat;
  const staggerMs = options.staggerMs ?? 1000;
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? 45_000);
  const tasks = providers.map(async (provider, index) => {
    if (index) await new Promise<void>((resolve, reject) => {
      const cancel = () => { clearTimeout(timer); reject(new Error("Request cancelled")); };
      const timer = setTimeout(() => {
        controller.signal.removeEventListener("abort", cancel);
        resolve();
      }, index * staggerMs);
      controller.signal.addEventListener("abort", cancel, { once: true });
      if (controller.signal.aborted) cancel();
    });
    const response = await send(provider, body, { signal: controller.signal });
    if (!response.ok) {
      const detail = (await response.text().catch(() => "")).slice(0, 300);
      throw new Error(`${provider.name}: HTTP ${response.status} ${detail}`);
    }
    const raw = await response.text();
    const completion = parseCompletionText(raw);
    if (!completion) throw new Error(`${provider.name}: unreadable reply (${response.headers.get("content-type") ?? "unknown type"})`);
    const message = completion.choices?.[0]?.message;
    if (!message?.content?.trim() && !message?.tool_calls?.length) throw new Error(`${provider.name}: empty reply`);
    return { completion, provider };
  });
  try {
    return await Promise.any(tasks);
  } catch (error) {
    const reasons = error instanceof AggregateError ? error.errors.map((e) => String(e instanceof Error ? e.message : e)) : [String(error)];
    console.error("[chatbot] all providers failed:", reasons.join(" | "));
    throw new Error("All chatbot providers are unavailable or took too long. Please try again shortly.");
  } finally {
    clearTimeout(timeout);
    controller.abort();
  }
}