import { createFileRoute } from "@tanstack/react-router";
import { userRoles } from "@/lib/r2.server";
import { canUseHrAgent } from "@/core/access";
import { z } from "zod";
import { verifyUser } from "@/lib/r2.server";
import { getSupabaseConfig } from "@/lib/supabase-config";

// HR Assistant / HR Agent: uses the trained chatbot (Settings → Chatbot Training) with
// data lookups that run under the caller's own session, so RLS decides what they see.
const Part = z.union([
  z.object({ type: z.literal("text"), text: z.string().max(60000) }),
  z.object({ type: z.literal("image_url"), image_url: z.object({ url: z.string().regex(/^data:image\/(png|jpe?g|webp|gif);base64,/).max(7_000_000) }) }),
]);
const Body = z.object({
  messages: z.array(z.object({
    role: z.enum(["user", "assistant"]),
    content: z.union([z.string().min(1).max(60000), z.array(Part).min(1).max(8)]),
  })).min(1).max(40),
  model: z.string().max(80).optional(),
});

export const Route = createFileRoute("/api/chat")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const userId = await verifyUser(request);
        if (userId && !canUseHrAgent(await userRoles(userId))) return Response.json({ error: "HR Agent is only available to admin, HR, accounts and manager accounts." }, { status: 403 });
        if (!userId) return Response.json({ error: "Please sign in." }, { status: 401 });
        const { activeProviders } = await import("@/lib/api-integrations.server");
        const list = await activeProviders("chatbot").catch(() => []);
        return Response.json({ models: list.map((p) => ({ id: p.id, name: p.name, model: p.model })) }, { headers: { "Cache-Control": "no-store" } });
      },
      POST: async ({ request }) => {
        const userId = await verifyUser(request);
        if (userId && !canUseHrAgent(await userRoles(userId))) return Response.json({ error: "HR Agent is only available to admin, HR, accounts and manager accounts." }, { status: 403 });
        const auth = request.headers.get("authorization");
        if (!userId || !auth) return Response.json({ error: "Please sign in to use the assistant." }, { status: 401 });
        const parsed = Body.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return Response.json({ error: "Invalid message or attachment." }, { status: 400 });
        try {
          const { runAssistant } = await import("@/lib/assistant.server");
          const model = parsed.data.model && parsed.data.model !== "auto" ? parsed.data.model : undefined;
          const out = await runAssistant(parsed.data.messages, auth, getSupabaseConfig().anonKey, userId, model ? { providerId: model } : {});
          return Response.json(out);
        } catch (e) {
          console.error("[api/chat]", e);
          return Response.json({ error: e instanceof Error ? e.message : "The assistant is unavailable right now." }, { status: 502 });
        }
      },
    },
  },
});
