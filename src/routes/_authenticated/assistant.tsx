import { createFileRoute, redirect } from "@tanstack/react-router";

// Chatbot training now lives under Settings → Chatbot Training.
export const Route = createFileRoute("/_authenticated/assistant")({
  beforeLoad: () => {
    throw redirect({ to: "/settings", search: { tab: "hr-agent" } });
  },
});
