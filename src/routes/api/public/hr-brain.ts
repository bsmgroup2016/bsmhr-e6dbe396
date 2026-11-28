import { createFileRoute } from "@tanstack/react-router";
import { handleHrBrain } from "@/lib/hr-brain.server";
import { verifyUser, userRoles } from "@/lib/r2.server";
import { listIntegrations, effectiveKey } from "@/lib/api-integrations.server";

const STAFF = ["admin", "hr", "manager", "accounts", "it"];
const isStaff = async (id: string) => (await userRoles(id)).some((r) => STAFF.includes(r));

function handle(request: Request) {
  // Resolve only after handleHrBrain authenticates the caller; never expose keys.
  let settings: ReturnType<typeof listIntegrations> | undefined;
  const brain = async () => {
    settings ??= listIntegrations();
    return (await settings).find((row) => row.category === "ocr" && (row.label === "AI Brain" || row.env_key === "HR_BRAIN_API_KEY"));
  };
  return handleHrBrain(request, {
    verifyUser, isAdmin: isStaff, fetch,
    apiKey: async () => { const row = await brain(); return row ? effectiveKey(row) ?? undefined : process.env["HR_BRAIN_API_KEY"]; },
    baseUrl: async () => { const row = await brain(); return row ? row.url.replace(/\/chat\/completions\/?$/, "") : process.env["HR_BRAIN_BASE_URL"]; },
    model: async () => (await brain())?.model,
  });
}

export const Route = createFileRoute("/api/public/hr-brain")({
  server: { handlers: {
    POST: ({ request }) => handle(request),
    OPTIONS: ({ request }) => handle(request),
  } },
});