import { createFileRoute } from "@tanstack/react-router";
import { handleHrBrain } from "@/lib/hr-brain.server";
import { verifyUser, userRoles } from "@/lib/r2.server";
import { listIntegrations, effectiveKey } from "@/lib/api-integrations.server";
import { chatbotBrainBaseUrl } from "@/core/hr-brain";

const STAFF = ["admin", "hr", "manager", "accounts", "it"];
const isStaff = async (id: string) => (await userRoles(id)).some((r) => STAFF.includes(r));

function handle(request: Request) {
  // Resolve only after handleHrBrain authenticates the caller; never expose keys.
  let settings: ReturnType<typeof listIntegrations> | undefined;
  const rows = async () => {
    settings ??= listIntegrations();
    return settings;
  };
  const brain = async () => (await rows()).find((row) => row.category === "ocr" && (row.label === "AI Brain" || row.env_key === "HR_BRAIN_API_KEY"));
  const chatBrain = async () => (await rows()).find((row) => {
    if (row.category !== "chatbot") return false;
    try { return row.label === "Chat Brain" || new URL(row.url).hostname === "api2.bsmengg.com"; }
    catch { return row.label === "Chat Brain"; }
  });
  return handleHrBrain(request, {
    verifyUser, isAdmin: isStaff, fetch,
    apiKey: async () => { const row = await brain(); return row ? effectiveKey(row) ?? undefined : process.env["HR_BRAIN_API_KEY"]; },
    baseUrl: async () => { const row = await brain(); return row ? row.url.replace(/\/chat\/completions\/?$/, "") : process.env["HR_BRAIN_BASE_URL"]; },
    model: async () => (await brain())?.model,
    helper: async () => {
      const row = await chatBrain();
      // A disabled saved Chat Brain integration stays disabled.
      if (row && !row.enabled) return null;
      return {
        apiKey: row ? effectiveKey(row) ?? undefined : process.env["HR_BRAIN_CHATBOT_API_KEY"] || process.env["HR_BRAIN_API_KEY"],
        baseUrl: row ? row.url.replace(/\/chat\/completions\/?$/, "") : chatbotBrainBaseUrl(process.env["HR_BRAIN_CHATBOT_BASE_URL"]),
        model: row?.model || "chat-brain",
      };
    },
  });
}

export const Route = createFileRoute("/api/public/hr-brain")({
  server: { handlers: {
    POST: ({ request }) => handle(request),
    OPTIONS: ({ request }) => handle(request),
  } },
});
