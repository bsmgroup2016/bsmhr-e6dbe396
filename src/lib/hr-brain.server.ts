import { HR_BRAIN_BASE_URL, hrBrainBody } from "@/core/hr-brain";

export type BrainConnection = {
  apiKey?: string;
  baseUrl?: string;
  model?: string;
};

type Dependencies = {
  verifyUser: (request: Request) => Promise<string | null>;
  isAdmin: (userId: string) => Promise<boolean>;
  apiKey: () => string | undefined | Promise<string | undefined>;
  baseUrl: () => string | undefined | Promise<string | undefined>;
  model?: () => string | undefined | Promise<string | undefined>;
  /** Enabled Chat Brain connection for an independent non-streaming second opinion. */
  helper?: () => BrainConnection | null | Promise<BrainConnection | null>;
  fetch: typeof fetch;
};

type Completion = { error?: unknown; model?: unknown; choices?: unknown; [key: string]: unknown };
type ProviderName = "AI Brain" | "Chat Brain";
type Attempt = {
  provider: ProviderName;
  result?: Completion;
  error?: string;
  upstreamStatus?: number;
};

const trustedOrigins = new Set([
  "https://hrbsm.xyz", "https://www.hrbsm.xyz", "https://bsmhr.lovable.app",
  "https://id-preview--8a11253f-28d2-4bb4-821d-07f8588d6127.lovable.app",
]);

function providerError(provider: ProviderName, status: number) {
  const reasonsByStatus: Record<number, string> = {
    401: "The provider rejected the configured API key.", 403: "The provider denied access.",
    429: "The provider's quota or rate limit was reached.",
  };
  return `${provider} provider returned HTTP ${status}. ${reasonsByStatus[status] ?? "Check the provider service and configuration."}`;
}

export async function handleHrBrain(request: Request, deps: Dependencies): Promise<Response> {
  const origin = request.headers.get("Origin");
  const headers = new Headers({ "Cache-Control": "no-store", Vary: "Origin" });
  const json = (data: unknown, status: number) => Response.json(data, { status, headers });
  if (origin && origin !== new URL(request.url).origin && !trustedOrigins.has(origin)) {
    return json({ error: "Origin not allowed" }, 403);
  }
  if (origin) headers.set("Access-Control-Allow-Origin", origin);
  headers.set("Access-Control-Allow-Headers", "authorization, content-type");
  headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.method !== "POST") return json({ error: "Use POST" }, 405);
  try {
    const userId = await deps.verifyUser(request);
    if (!userId) return json({ error: "Not signed in" }, 401);
    // Only staff roles (checked by the route) can spend these services' credits.
    if (!(await deps.isAdmin(userId))) return json({ error: "Staff only" }, 403);
    const raw = await request.text();
    if (raw.length > 1_000_000) return json({ error: "Request is too large" }, 413);
    let body: ReturnType<typeof hrBrainBody>;
    try { body = hrBrainBody(JSON.parse(raw)); }
    catch { return json({ error: "Invalid AI Brain request. Check messages and generation options." }, 400); }

    const apiKey = await deps.apiKey();
    const baseUrl = ((await deps.baseUrl()) || HR_BRAIN_BASE_URL).replace(/\/+$/, "");
    const model = await deps.model?.();
    // Streaming stays single-provider: two SSE streams cannot be combined safely.
    const helper = body.stream || !deps.helper ? null : await deps.helper();
    if (!apiKey && !helper?.apiKey) return json({ error: "AI Brain is not configured. Add HR_BRAIN_API_KEY in project secrets." }, 503);
    // Worker fetch requires an unbound invocation, not deps.fetch() with deps as `this`.
    const fetchUpstream = deps.fetch;

    if (body.stream) {
      if (!apiKey) return json({ error: "AI Brain is not configured for streaming." }, 503);
      if (new URL(baseUrl).protocol !== "https:") return json({ error: "AI Brain base URL must use HTTPS" }, 503);
      const upstream = await fetchUpstream(`${baseUrl}/chat/completions`, {
        method: "POST", redirect: "manual", signal: AbortSignal.any([request.signal, AbortSignal.timeout(120_000)]),
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify(body),
      });
      if (upstream.status !== 200) {
        await upstream.body?.cancel();
        return json({ error: providerError("AI Brain", upstream.status), upstreamStatus: upstream.status }, 502);
      }
      const type = upstream.headers.get("Content-Type") ?? "";
      if (!type.includes("text/event-stream") || !upstream.body) {
        await upstream.body?.cancel();
        return json({ error: "AI Brain provider did not return an SSE stream." }, 502);
      }
      headers.set("Content-Type", "text/event-stream");
      headers.set("X-Accel-Buffering", "no");
      headers.set("X-AI-Provider", "AI Brain");
      return new Response(upstream.body, { headers });
    }

    const attempt = async (provider: ProviderName, connection: BrainConnection): Promise<Attempt> => {
      if (!connection.apiKey) return { provider, error: `${provider} is not configured.` };
      const url = (connection.baseUrl || HR_BRAIN_BASE_URL).replace(/\/+$/, "");
      if (new URL(url).protocol !== "https:") return { provider, error: `${provider} base URL must use HTTPS.` };
      try {
        const upstream = await fetchUpstream(`${url}/chat/completions`, {
          method: "POST", redirect: "manual", signal: AbortSignal.any([request.signal, AbortSignal.timeout(120_000)]),
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${connection.apiKey}` },
          body: JSON.stringify({ ...body, ...(connection.model ? { model: connection.model } : {}) }),
        });
        if (upstream.status !== 200) {
          await upstream.body?.cancel();
          return { provider, error: providerError(provider, upstream.status), upstreamStatus: upstream.status };
        }
        const result = await upstream.json().catch(() => null) as Completion | null;
        if (!result || result.error || typeof result.model !== "string" || !Array.isArray(result.choices) || !result.choices.length) {
          return { provider, error: `${provider} provider returned an invalid completion.` };
        }
        return { provider, result };
      } catch {
        return { provider, error: `${provider} could not complete the request. Check connectivity and try again.` };
      }
    };

    const primaryConnection = { apiKey, baseUrl, ...(model ? { model } : {}) };
    const requests: [Promise<Attempt>, Promise<Attempt> | null] = [
      attempt("AI Brain", primaryConnection),
      helper ? attempt("Chat Brain", helper) : null,
    ];
    const [primary, secondary] = await Promise.all([requests[0], requests[1]]);
    if (primary.result) {
      const result: Record<string, unknown> = { ...primary.result, provider: "AI Brain" };
      if (secondary?.result) result.secondOpinion = { ...secondary.result, provider: "Chat Brain" };
      else if (secondary?.error) result.helperError = secondary.error;
      return json(result, 200);
    }
    if (secondary?.result) {
      return json({ ...secondary.result, provider: "Chat Brain", primaryError: primary.error ?? "AI Brain failed." }, 200);
    }
    if (!secondary) {
      return json({ error: primary.error ?? "AI Brain failed.", ...(primary.upstreamStatus === undefined ? {} : { upstreamStatus: primary.upstreamStatus }) }, 502);
    }
    return json({
      error: "AI Brain and Chat Brain could not complete the request. Review both provider errors and retry.",
      primaryError: primary.error ?? "AI Brain failed.",
      helperError: secondary.error ?? "Chat Brain failed.",
      ...(primary.upstreamStatus === undefined ? {} : { upstreamStatus: primary.upstreamStatus }),
      ...(secondary.upstreamStatus === undefined ? {} : { helperUpstreamStatus: secondary.upstreamStatus }),
    }, 502);
  } catch {
    return json({ error: "AI Brain could not complete the request. Check connectivity and try again." }, 502);
  }
}
