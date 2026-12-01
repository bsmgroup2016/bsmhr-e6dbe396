import { createFileRoute } from "@tanstack/react-router";
import { userRoles, restGet } from "@/lib/r2.server";
import { loadMemory } from "@/lib/agent-memory.server";
import { canUseHrAgent } from "@/core/access";
import { z } from "zod";
import { r2Client, verifyUser } from "@/lib/r2.server";

// Per-user HR Agent chat history, stored as one private JSON file in main R2.
const Msg = z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(20000), files: z.array(z.string().max(200)).max(10).optional() });
const Thread = z.object({
  id: z.string().regex(/^[a-z0-9-]{6,40}$/),
  title: z.string().max(120),
  updatedAt: z.number(),
  messages: z.array(Msg).max(200),
});
type ThreadT = z.infer<typeof Thread>;
const MAX_THREADS = 100;

const keyFor = (uid: string) => `chat-history/${uid.replace(/[^a-zA-Z0-9-]/g, "")}.json`;

async function load(uid: string): Promise<ThreadT[]> {
  const { client, base } = r2Client(keyFor(uid));
  const res = await client.fetch(`${base}/${keyFor(uid)}`);
  if (res.status === 404) return [];
  if (!res.ok) throw new Error(`R2 read ${res.status}`);
  const parsed = z.array(Thread).safeParse(await res.json().catch(() => []));
  return parsed.success ? parsed.data : [];
}

async function save(uid: string, threads: ThreadT[]) {
  const { client, base } = r2Client(keyFor(uid));
  const res = await client.fetch(`${base}/${keyFor(uid)}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(threads.sort((a, b) => b.updatedAt - a.updatedAt).slice(0, MAX_THREADS)),
  });
  if (!res.ok) throw new Error(`R2 write ${res.status}`);
}

const fail = (e: unknown) => {
  console.error("[api/chat-history]", e);
  return Response.json({ error: "Chat history is unavailable right now." }, { status: 502 });
};

export const Route = createFileRoute("/api/chat-history")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const uid = await verifyUser(request);
        if (uid && !canUseHrAgent(await userRoles(uid))) return Response.json({ error: "HR Agent is only available to admin, HR, accounts and manager accounts." }, { status: 403 });
        if (!uid) return Response.json({ error: "Please sign in." }, { status: 401 });
        if (new URL(request.url).searchParams.get("scope") === "all") {
          // Super-admin only: read-only view of every staff member's HR Agent chats.
          if (!(await userRoles(uid)).includes("admin")) return Response.json({ error: "Only admins can view other users' chats." }, { status: 403 });
          try {
            const rows = await restGet("user_roles?select=user_id&role=in.(admin,hr,accounts,manager)");
            const ids = [...new Set(rows.map((r) => String(r.user_id)))].filter((id) => /^[a-f0-9-]{36}$/.test(id));
            const profiles = ids.length ? await restGet(`profiles?select=id,full_name,email&id=in.(${ids.join(",")})`) : [];
            const users = await Promise.all(ids.map(async (id) => {
              const p = profiles.find((x) => x.id === id);
              return { userId: id, name: p?.full_name || p?.email || "Unknown user", email: p?.email ?? null, threads: await load(id).catch(() => []), memory: await loadMemory(id).catch(() => []) };
            }));
            return Response.json({ users: users.filter((u) => u.threads.length || u.memory.length) }, { headers: { "Cache-Control": "no-store" } });
          } catch (e) { return fail(e); }
        }
        try { return Response.json({ threads: await load(uid) }, { headers: { "Cache-Control": "no-store" } }); }
        catch (e) { return fail(e); }
      },
      PUT: async ({ request }) => {
        const uid = await verifyUser(request);
        if (uid && !canUseHrAgent(await userRoles(uid))) return Response.json({ error: "HR Agent is only available to admin, HR, accounts and manager accounts." }, { status: 403 });
        if (!uid) return Response.json({ error: "Please sign in." }, { status: 401 });
        const p = Thread.safeParse(await request.json().catch(() => null));
        if (!p.success) return Response.json({ error: "Invalid conversation." }, { status: 400 });
        try {
          const list = (await load(uid)).filter((t) => t.id !== p.data.id);
          await save(uid, [p.data, ...list]);
          return Response.json({ ok: true });
        } catch (e) { return fail(e); }
      },
      DELETE: async ({ request }) => {
        const uid = await verifyUser(request);
        if (uid && !canUseHrAgent(await userRoles(uid))) return Response.json({ error: "HR Agent is only available to admin, HR, accounts and manager accounts." }, { status: 403 });
        if (!uid) return Response.json({ error: "Please sign in." }, { status: 401 });
        const id = new URL(request.url).searchParams.get("id") ?? "";
        try {
          await save(uid, (await load(uid)).filter((t) => t.id !== id));
          return Response.json({ ok: true });
        } catch (e) { return fail(e); }
      },
    },
  },
});
