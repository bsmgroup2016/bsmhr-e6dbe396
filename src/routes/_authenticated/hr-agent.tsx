import { useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Bot, Plus, RotateCcw, SendHorizontal, User } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useHrChat } from "@/hooks/use-hr-chat";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/hr-agent")({
  head: () => ({ meta: [{ title: "HR Agent" }] }),
  component: HrAgentPage,
});

const STARTERS = [
  "Which work permits expire this month?",
  "Summarise today's attendance",
  "Show available workers by company",
  "Draft a leave approval note",
];

function HrAgentPage() {
  const { messages, busy, error, send, retry, clear } = useHrChat();
  const [input, setInput] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => { endRef.current?.scrollIntoView({ block: "end" }); }, [messages, busy]);
  useEffect(() => { if (!busy) inputRef.current?.focus(); }, [busy]);

  const submit = (text: string) => {
    if (!text.trim() || busy) return;
    setInput("");
    send(text);
  };

  return (
    <AppShell>
      <div className="flex h-[calc(100svh-9rem)] min-h-0 flex-col rounded-xl border bg-card">
        <header className="flex items-center justify-between border-b px-4 py-3">
          <div className="flex items-center gap-2">
            <Bot className="h-5 w-5 text-primary" />
            <h1 className="font-semibold">HR Agent</h1>
            <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">Same chat as the HR Assistant button</span>
          </div>
          <Button size="sm" variant="outline" onClick={clear} className="gap-1"><Plus className="h-4 w-4" />New chat</Button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {messages.length === 0 ? (
            <div className="mx-auto flex h-full max-w-2xl flex-col items-center justify-center gap-6 px-4 text-center">
              <div className="rounded-full bg-primary/10 p-4"><Bot className="h-8 w-8 text-primary" /></div>
              <h2 className="text-2xl font-semibold">How can I help with HR today?</h2>
              <div className="grid w-full gap-2 sm:grid-cols-2">
                {STARTERS.map((s) => (
                  <button key={s} onClick={() => submit(s)} className="rounded-lg border p-3 text-left text-sm hover:bg-muted">{s}</button>
                ))}
              </div>
            </div>
          ) : (
            <div className="mx-auto max-w-3xl space-y-6 px-4 py-6">
              {messages.map((m, i) => (
                <div key={i} className={cn("flex gap-3", m.role === "user" && "flex-row-reverse")}>
                  <div className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-full", m.role === "user" ? "bg-primary text-primary-foreground" : "bg-muted")}>
                    {m.role === "user" ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
                  </div>
                  <div className={cn("min-w-0 max-w-[85%] text-sm", m.role === "user" ? "whitespace-pre-wrap rounded-2xl bg-primary px-4 py-2 text-primary-foreground" : "ai-md pt-1")}>
                    {m.role === "user" ? m.content : <ReactMarkdown remarkPlugins={[remarkGfm]}>{m.content}</ReactMarkdown>}
                  </div>
                </div>
              ))}
              {busy && messages[messages.length - 1]?.role === "user" && (
                <div className="flex gap-1 pl-11" aria-label="Assistant is typing">
                  {[0, 150, 300].map((d) => <span key={d} className="h-2 w-2 animate-bounce rounded-full bg-muted-foreground" style={{ animationDelay: `${d}ms` }} />)}
                </div>
              )}
              {error && (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  <span className="min-w-0">{error}</span>
                  <Button size="sm" variant="outline" className="shrink-0" onClick={retry}><RotateCcw className="mr-1 h-3 w-3" />Retry</Button>
                </div>
              )}
              <div ref={endRef} />
            </div>
          )}
        </div>

        <form onSubmit={(e) => { e.preventDefault(); submit(input); }} className="border-t p-3">
          <div className="mx-auto flex max-w-3xl items-end gap-2 rounded-2xl border bg-background p-2">
            <Textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(input); } }}
              placeholder="Message HR Agent..."
              rows={1}
              className="max-h-40 min-h-10 resize-none border-0 shadow-none focus-visible:ring-0"
            />
            <Button type="submit" size="icon" disabled={busy || !input.trim()} aria-label="Send"><SendHorizontal className="h-4 w-4" /></Button>
          </div>
        </form>
      </div>
    </AppShell>
  );
}
