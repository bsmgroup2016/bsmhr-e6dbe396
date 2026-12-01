import { createFileRoute } from "@tanstack/react-router";
import { canAccess } from "@/core/access";
import { claimMonth } from "@/core/monthly-claim-storage";

export const Route = createFileRoute("/api/public/monthly-claim-files")({
  server: { handlers: { GET: async ({ request }) => {
    const { authenticate, sbRest } = await import("@/lib/api-v1.server");
    const caller = await authenticate(request);
    if (!caller) return new Response("Unauthorized", { status: 401 });
    if (!canAccess("/claim-workflow", caller.roles)) return new Response("Forbidden", { status: 403 });
    let month: string;
    try { month = claimMonth(new URL(request.url).searchParams.get("month") ?? ""); }
    catch { return new Response("Choose a valid claim month", { status: 400 }); }
    const all: unknown[] = [];
    for (let offset = 0; ; offset += 200) {
      // Caller-RLS reads, stable pagination: never list another caller's inaccessible metadata.
      const query = new URLSearchParams({
        select: "key,folder,original_name,size,created_at",
        or: `(folder.eq.time-cards/${month},folder.like.claims/${month}/*)`,
        order: "created_at.desc,key.asc", limit: "200", offset: String(offset),
      });
      const response = await sbRest(caller, `storage_objects?${query}`);
      if (!response.ok) return new Response("Could not read monthly files", { status: 502 });
      const rows: unknown = await response.json();
      if (!Array.isArray(rows)) return new Response("Invalid file response", { status: 502 });
      all.push(...rows);
      if (rows.length < 200) break;
    }
    return Response.json(all, { headers: { "Cache-Control": "no-store" } });
  } } },
});