import { createFileRoute } from "@tanstack/react-router";
import { userRoles } from "@/lib/r2.server";
import { canUseHrAgent } from "@/core/access";
import { verifyUser } from "@/lib/r2.server";
import { forgetFact, loadMemory, rememberFact, saveMemory } from "@/lib/agent-memory.server";

const fail = (e: unknown) => {
  console.error("[api/agent-memory]", e);
  return Response.json({ error: "Memory is unavailable right now." }, { status: 502 });
};

export const Route = createFileRoute("/api/agent-memory")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const uid = await verifyUser(request);
        if (uid && !canUseHrAgent(await userRoles(uid))) return Response.json({ error: "HR Agent is only available to admin, HR, accounts and manager accounts." }, { status: 403 });
        if (!uid) return Response.json({ error: "Please sign in." }, { status: 401 });
        try { return Response.json({ items: await loadMemory(uid) }, { headers: { "Cache-Control": "no-store" } }); }
        catch (e) { return fail(e); }
      },
      POST: async ({ request }) => {
        const uid = await verifyUser(request);
        if (uid && !canUseHrAgent(await userRoles(uid))) return Response.json({ error: "HR Agent is only available to admin, HR, accounts and manager accounts." }, { status: 403 });
        if (!uid) return Response.json({ error: "Please sign in." }, { status: 401 });
        const body = (await request.json().catch(() => null)) as { text?: unknown } | null;
        if (typeof body?.text !== "string" || !body.text.trim()) return Response.json({ error: "Enter something to remember." }, { status: 400 });
        try { return Response.json(await rememberFact(uid, body.text)); } catch (e) { return fail(e); }
      },
      DELETE: async ({ request }) => {
        const uid = await verifyUser(request);
        if (uid && !canUseHrAgent(await userRoles(uid))) return Response.json({ error: "HR Agent is only available to admin, HR, accounts and manager accounts." }, { status: 403 });
        if (!uid) return Response.json({ error: "Please sign in." }, { status: 401 });
        const id = new URL(request.url).searchParams.get("id");
        try {
          if (id === "all") await saveMemory(uid, []);
          else if (id) await saveMemory(uid, (await loadMemory(uid)).filter((m) => m.id !== id));
          return Response.json({ ok: true });
        } catch (e) { return fail(e); }
      },
    },
  },
});
