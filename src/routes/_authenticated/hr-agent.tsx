import { useEffect, useRef } from "react";
import { createFileRoute } from "@tanstack/react-router";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Bot, MessageSquare, Plus, Trash2, RotateCcw, Sparkles, User } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { ChatComposer, FileChips } from "@/components/chat-composer";
import { ChatMessageActions } from "@/components/chat-message-actions";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useHrChat } from "@/hooks/use-hr-chat";
import { useAuth } from "@/lib/auth";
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
  const { user, roles } = useAuth();
  const { messages, busy, error, send, retry, clear, threads, activeId, select, remove, loaded, model, models, setModel } = useHrChat(user?.id);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => { endRef.current?.scrollIntoView({ block: "end" }); }, [messages, busy]);
  useEffect(() => { if (!busy) inputRef.current?.focus(); }, [busy]);

  const submit = (text: string) => send(text);


  return (
    <AppShell>
      <div className="flex h-[calc(100svh-9rem)] min-h-0 overflow-hidden rounded-xl border bg-card">
       <aside className="hidden w-64 shrink-0 flex-col border-r bg-muted/20 p-3 md:flex">
        <Button onClick={clear} variant="outline" className="mb-3 justify-start gap-2"><Plus className="h-4 w-4" />New chat</Button>
        <p className="px-2 pb-1 text-xs font-medium text-muted-foreground">History</p>
        <div className="min-h-0 flex-1 space-y-1 overflow-y-auto">
          {!loaded && <p className="px-2 text-xs text-muted-foreground">Loading…</p>}
          {loaded && threads.length === 0 && <p className="px-2 text-xs text-muted-foreground">No saved chats yet.</p>}
          {threads.map((t) => (
            <div key={t.id} className={cn("group flex items-center rounded-md hover:bg-muted", t.id === activeId && "bg-muted")}>
              <button onClick={() => select(t.id)} className={cn("flex min-w-0 flex-1 items-center gap-2 px-3 py-2 text-left text-sm", t.id === activeId && "font-medium")}>
                <MessageSquare className="h-4 w-4 shrink-0 opacity-60" />
                <span className="truncate">{t.title}</span>
              </button>
              <button onClick={() => void remove(t.id)} className="mr-1 shrink-0 rounded p-1 text-muted-foreground hover:text-destructive" aria-label="Delete chat" title="Delete chat">
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
       </aside>
       <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b px-4 py-3">
          <div className="flex items-center gap-2">
            <Bot className="h-5 w-5 text-primary" />
            <h1 className="font-semibold">HR Agent</h1>
            <span className="hidden items-center gap-1 rounded-full bg-success/15 px-2 py-0.5 text-[11px] text-success sm:flex"><span className="h-1.5 w-1.5 rounded-full bg-success" />Live company data</span>
          </div>
          <div className="flex items-center gap-2">
          <Select value={model} onValueChange={setModel} disabled={busy}>
            <SelectTrigger className="h-8 w-[200px] text-xs" aria-label="Model"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="auto"><span className="flex items-center gap-1.5"><Sparkles className="h-3.5 w-3.5" />Auto (Best Available)</span></SelectItem>
              {models.length > 0 && <SelectSeparator />}
              {models.length > 0 && (
                <SelectGroup>
                  <SelectLabel className="text-xs">Models</SelectLabel>
                  {models.map((m) => <SelectItem key={m.id} value={m.id}>{m.name}{m.model ? ` · ${m.model}` : ""}</SelectItem>)}
                </SelectGroup>
              )}
            </SelectContent>
          </Select>
          <Button size="sm" variant="outline" onClick={clear} className="gap-1 md:hidden"><Plus className="h-4 w-4" />New chat</Button>
          </div>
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
                    {m.role === "user" ? <>{m.content}<FileChips files={m.files} /></> : (
                      <>
                        <div id={`hr-msg-${i}`}><ReactMarkdown remarkPlugins={[remarkGfm]}>{m.content}</ReactMarkdown></div>
                        <ChatMessageActions
                          content={m.content}
                          question={messages[i - 1]?.content}
                          canTeach={roles.includes("admin")}
                          onRegenerate={i === messages.length - 1 && !busy ? retry : undefined}
                          getHtml={() => document.getElementById(`hr-msg-${i}`)?.innerHTML}
                        />
                      </>
                    )}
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

        <div className="border-t p-3">
          <ChatComposer ref={inputRef} busy={busy} placeholder="Ask about your company data or anything else… (attach PDF, Word, Excel, images)" onSend={send} className="mx-auto max-w-3xl" />
        </div>
       </div>
      </div>
    </AppShell>
  );
}
