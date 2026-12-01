import { useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Bot, Plus, SendHorizontal, Sparkles, User, MessageSquare } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/hr-agent")({
  head: () => ({ meta: [{ title: "HR Agent" }] }),
  component: HrAgentPage,
});

type Msg = { id: number; role: "user" | "assistant"; text: string };
type Chat = { id: number; title: string; messages: Msg[] };

const STARTERS = [
  "Which work permits expire this month?",
  "Summarise today's attendance",
  "Show available workers by company",
  "Draft a leave approval note",
];

function HrAgentPage() {
  const [chats, setChats] = useState<Chat[]>([{ id: 1, title: "New chat", messages: [] }]);
  const [activeId, setActiveId] = useState(1);
  const [input, setInput] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  const active = chats.find((c) => c.id === activeId) ?? chats[0]!;

  useEffect(() => endRef.current?.scrollIntoView({ behavior: "smooth" }), [active.messages.length]);

  const newChat = () => {
    const id = Date.now();
    setChats((c) => [{ id, title: "New chat", messages: [] }, ...c]);
    setActiveId(id);
  };

  const send = (text: string) => {
    const t = text.trim();
    if (!t) return;
    setInput("");
    setChats((cs) =>
      cs.map((c) =>
        c.id !== active.id
          ? c
          : {
              ...c,
              title: c.messages.length ? c.title : t.slice(0, 40),
              messages: [
                ...c.messages,
                { id: Date.now(), role: "user", text: t },
                { id: Date.now() + 1, role: "assistant", text: "HR Agent is not connected yet. This is a preview of the chat interface." },
              ],
            },
      ),
    );
  };

  return (
    <AppShell>
      <div className="flex h-[calc(100svh-4rem)] min-h-0">
        <aside className="hidden w-64 shrink-0 flex-col border-r bg-muted/20 p-3 md:flex">
          <Button onClick={newChat} variant="outline" className="mb-3 justify-start gap-2">
            <Plus className="h-4 w-4" /> New chat
          </Button>
          <div className="min-h-0 flex-1 space-y-1 overflow-y-auto">
            {chats.map((c) => (
              <button
                key={c.id}
                onClick={() => setActiveId(c.id)}
                className={cn(
                  "flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-muted",
                  c.id === activeId && "bg-muted font-medium",
                )}
              >
                <MessageSquare className="h-4 w-4 shrink-0 opacity-60" />
                <span className="truncate">{c.title}</span>
              </button>
            ))}
          </div>
        </aside>

        <section className="flex min-w-0 flex-1 flex-col">
          <header className="flex items-center justify-between border-b px-4 py-3">
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-primary" />
              <h1 className="font-semibold">HR Agent</h1>
            </div>
            <Button size="sm" variant="ghost" className="md:hidden" onClick={newChat}>
              <Plus className="h-4 w-4" />
            </Button>
          </header>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {active.messages.length === 0 ? (
              <div className="mx-auto flex h-full max-w-2xl flex-col items-center justify-center gap-6 px-4 text-center">
                <div className="rounded-full bg-primary/10 p-4"><Bot className="h-8 w-8 text-primary" /></div>
                <h2 className="text-2xl font-semibold">How can I help with HR today?</h2>
                <div className="grid w-full gap-2 sm:grid-cols-2">
                  {STARTERS.map((s) => (
                    <button key={s} onClick={() => send(s)} className="rounded-lg border p-3 text-left text-sm hover:bg-muted">
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="mx-auto max-w-3xl space-y-6 px-4 py-6">
                {active.messages.map((m) => (
                  <div key={m.id} className={cn("flex gap-3", m.role === "user" && "flex-row-reverse")}>
                    <div className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-full", m.role === "user" ? "bg-primary text-primary-foreground" : "bg-muted")}>
                      {m.role === "user" ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
                    </div>
                    <div className={cn("min-w-0 max-w-[80%] whitespace-pre-wrap rounded-2xl px-4 py-2 text-sm", m.role === "user" ? "bg-primary text-primary-foreground" : "bg-muted")}>
                      {m.text}
                    </div>
                  </div>
                ))}
                <div ref={endRef} />
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => { e.preventDefault(); send(input); }}
            className="border-t p-3"
          >
            <div className="mx-auto flex max-w-3xl items-end gap-2 rounded-2xl border bg-background p-2">
              <Textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(input); } }}
                placeholder="Message HR Agent..."
                rows={1}
                className="max-h-40 min-h-10 resize-none border-0 shadow-none focus-visible:ring-0"
              />
              <Button type="submit" size="icon" disabled={!input.trim()} aria-label="Send">
                <SendHorizontal className="h-4 w-4" />
              </Button>
            </div>
          </form>
        </section>
      </div>
    </AppShell>
  );
}
