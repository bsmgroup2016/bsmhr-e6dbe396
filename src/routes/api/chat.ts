import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { verifyUser } from "@/lib/r2.server";

const SYSTEM_PROMPT = `You are the BSM Engineering HR Assistant, built into the company's HR software for a Singapore construction manpower supply business (BSM Engineering & Construction, VRL and Pluto under BSM GROUP).
Help HR, accounts and management staff with: HR policies and Singapore MOM rules (work permits, CSOC, leave entitlements), leave and attendance questions (a 9-hour duty includes a 1-hour lunch, so 8 counted hours; time after that is overtime), payroll and claim workflows, employee onboarding (IPA, work permit issuance), and general work tasks such as drafting notices, emails and memos.
Reply in the user's language: English or Bengali. Be concise and practical; use Markdown lists and tables where helpful.
You cannot see or change records in this chat. Never invent employee data, figures or legal facts; when unsure, say so and suggest where in the software to check.`;

const Body = z.object({
  messages: z.array(z.object({
    role: z.enum(["user", "assistant"]),
    content: z.string().min(1).max(8000),
  })).min(1).max(40),
});

export const Route = createFileRoute("/api/chat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const userId = await verifyUser(request);
        if (!userId) return Response.json({ error: "Please sign in to use the assistant." }, { status: 401 });

        const parsed = Body.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return Response.json({ error: "Invalid message." }, { status: 400 });

        const key = process.env["CHAT_BRAIN_API_KEY"];
        if (!key) return Response.json({ error: "The assistant is not configured yet." }, { status: 503 });
        const base = (process.env["CHAT_BRAIN_API_URL"] || "https://api2.bsmengg.com/v1").replace(/\/+$/, "");

        let upstream: Response;
        try {
          upstream = await fetch(`${base}/chat/completions`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}`, Accept: "text/event-stream" },
            body: JSON.stringify({
              model: "chat-brain",
              stream: true,
              messages: [{ role: "system", content: SYSTEM_PROMPT }, ...parsed.data.messages],
            }),
            signal: request.signal,
          });
        } catch (e) {
          console.error("[api/chat] upstream unreachable", e);
          return Response.json({ error: "The assistant could not be reached." }, { status: 502 });
        }
        if (!upstream.ok || !upstream.body) {
          console.error("[api/chat] upstream", upstream.status, (await upstream.text().catch(() => "")).slice(0, 500));
          const busy = upstream.status === 429 || upstream.status >= 500;
          return Response.json({ error: busy ? "The assistant is busy right now. Please retry." : "The assistant request failed." }, { status: 502 });
        }
        return new Response(upstream.body, {
          headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-store", Connection: "keep-alive" },
        });
      },
    },
  },
});
