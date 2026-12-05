import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { ArrowDown, Bot, Brain, CalendarClock, FileSpreadsheet, Lightbulb, PanelLeft, PenLine, Plus, RotateCcw, Search, Settings, ShieldAlert, Trash2, Users, UsersRound } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { ChatComposer, FileChips } from "@/components/chat-composer";
import { ChatMessageActions } from "@/components/chat-message-actions";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { AgentMemoryDialog } from "@/components/agent-memory-dialog";
import { AllChatsDialog } from "@/components/all-chats-dialog";
import { useHrChat } from "@/hooks/use-hr-chat";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/hr-agent")({
  head: () => ({ meta: [
    { title: "HR Agent — BSM HR" },
    { name: "description", content: "Your private HR conversations and workforce assistance in BSM HR." },
    { property: "og:title", content: "HR Agent — BSM HR" },
    { property: "og:description", content: "Your private HR conversations and workforce assistance in BSM HR." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: HrAgentPage,
});

const STARTERS = [
  { icon: ShieldAlert, title: "Permits", text: "Which work permits expire this month?" },
  { icon: CalendarClock, title: "Attendance", text: "Summarise today's attendance" },
  { icon: Users, title: "Workers", text: "Show available workers by company" },
  { icon: PenLine, title: "Write", text: "Draft a leave approval note" },
  { icon: FileSpreadsheet, title: "Analyse file", text: "I will attach an Excel file — summarise it and highlight issues" },
  { icon: Lightbulb, title: "Agent's choice", text: "What needs my attention today across all companies?" },
];

const DAY = 86400000;
function groupLabel(ts: number) {
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const t = start.getTime();
  if (ts >= t) return "Today";
  if (ts >= t - DAY) return "Yesterday";
  if (ts >= t - 7 * DAY) return "Previous 7 days";
  if (ts >= t - 30 * DAY) return "Previous 30 days";
  return "Older";
}

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

function HrAgentPage() {
  const { user, roles } = useAuth();
  const { messages, busy, error, send, retry, clear, threads, activeId, select, remove, loaded, stop } = useHrChat(user?.id);
  const scrollRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const [sidebar, setSidebar] = useState(true);
  const [atBottom, setAtBottom] = useState(true);

  useEffect(() => { endRef.current?.scrollIntoView({ block: "end" }); }, [messages, busy]);
  useEffect(() => { if (!busy) inputRef.current?.focus(); }, [busy, activeId]);

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = threads
      .filter((t) => !q || t.title.toLowerCase().includes(q) || t.messages.some((m) => m.content.toLowerCase().includes(q)))
      .slice().sort((a, b) => b.updatedAt - a.updatedAt);
    const out: { label: string; items: typeof list }[] = [];
    for (const t of list) {
      const label = groupLabel(t.updatedAt);
      const g = out.find((x) => x.label === label);
      if (g) g.items.push(t); else out.push({ label, items: [t] });
    }
    return out;
  }, [threads, query]);

  const fullName = (user?.user_metadata?.full_name as string | undefined) ?? "";
  const name = fullName.split(" ")[0] ?? "";
  const activeTitle = threads.find((t) => t.id === activeId)?.title;

  const composer = (
    <div className="mx-auto w-full max-w-3xl">
      <ChatComposer ref={inputRef} stacked busy={busy} onStop={stop} placeholder="How can I help you today?" onSend={send} className="rounded-2xl p-3"
        toolbar={<div className="flex items-center justify-end gap-2 text-xs text-muted-foreground"><span className="hidden items-center gap-1 sm:flex"><span className="h-1.5 w-1.5 rounded-full bg-success" />Live company data</span><span className="font-medium text-foreground">HR Brain</span><span>Auto</span></div>} />
      {messages.length > 0 && <p className="mt-2 text-center text-[11px] text-muted-foreground">HR Agent can make mistakes. Please double-check important figures.</p>}
    </div>
  );

  return (
    <AppShell>
      <div className="flex h-[calc(100svh-9rem)] min-h-0 overflow-hidden rounded-xl border bg-background shadow-sm">
        {sidebar && (
          <aside className="hidden w-72 shrink-0 flex-col border-r bg-muted/40 md:flex">
            <div className="flex items-center gap-2 px-3 pt-3">
              <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setSidebar(false)} aria-label="Hide sidebar" title="Hide sidebar"><PanelLeft className="h-4 w-4" /></Button>
              <span className="font-serif text-xl tracking-tight">HR Agent</span>
            </div>
            <nav className="space-y-0.5 px-2 pt-3">
              <button onClick={clear} className="flex w-full items-center gap-3 rounded-lg bg-muted px-3 py-2 text-sm font-medium hover:bg-muted/80"><Plus className="h-4 w-4" />New chat</button>
              <button onClick={() => searchRef.current?.focus()} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm hover:bg-muted"><Search className="h-4 w-4" />Search</button>
            </nav>
            <div className="px-3 pb-1 pt-4">
              <p className="pb-2 text-xs font-medium text-muted-foreground">Recents</p>
              <input ref={searchRef} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search chats…" aria-label="Search chats" className="h-8 w-full rounded-lg border bg-background px-2.5 text-sm outline-hidden focus-visible:ring-2 focus-visible:ring-ring" />
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3 pt-2">
              {!loaded && <p className="px-2 text-xs text-muted-foreground">Loading…</p>}
              {loaded && groups.length === 0 && <p className="px-2 text-xs text-muted-foreground">{query ? "No chats match your search." : "No saved chats yet."}</p>}
              {groups.map((g) => (
                <div key={g.label} className="mb-3">
                  <p className="px-3 pb-1 text-[11px] text-muted-foreground">{g.label}</p>
                  {g.items.map((t) => (
                    <div key={t.id} className={cn("group flex items-center rounded-lg transition-colors hover:bg-muted", t.id === activeId && "bg-muted")}>
                      <button onClick={() => select(t.id)} className={cn("min-w-0 flex-1 truncate px-3 py-1.5 text-left text-sm", t.id === activeId && "font-medium")}>{t.title}</button>
                      <button onClick={() => void remove(t.id)} className="mr-1 shrink-0 rounded p-1 text-muted-foreground opacity-0 hover:text-destructive focus-visible:opacity-100 group-hover:opacity-100" aria-label="Delete chat" title="Delete chat">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              ))}
            </div>
            <div className="flex items-center gap-2 border-t px-3 py-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-medium text-primary-foreground">{(fullName || user?.email || "U").charAt(0).toUpperCase()}</div>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{fullName || user?.email}</p>
                <p className="truncate text-[11px] text-muted-foreground">{roles[0] ? roles[0].charAt(0).toUpperCase() + roles[0].slice(1) : "Member"}</p>
              </div>
              <Popover>
                <PopoverTrigger asChild>
                  <Button size="icon" variant="ghost" className="ml-auto h-8 w-8 shrink-0" aria-label="Agent settings" title="Agent settings"><Settings className="h-4 w-4" /></Button>
                </PopoverTrigger>
                <PopoverContent side="top" align="end" className="w-64 p-1">
                  <p className="px-3 pb-1 pt-2 text-xs font-medium text-muted-foreground">Settings</p>
              <AgentMemoryDialog>
                <button className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm hover:bg-muted"><Brain className="h-4 w-4" />Memory</button>
              </AgentMemoryDialog>
              {roles.includes("admin") && (
                <AllChatsDialog>
                  <button className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm hover:bg-muted"><UsersRound className="h-4 w-4" />All users' chats & memory</button>
                </AllChatsDialog>
              )}
                </PopoverContent>
              </Popover>
            </div>
          </aside>
        )}

        <div className="relative flex min-w-0 flex-1 flex-col">
          <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-4 py-2.5">
            <div className="flex min-w-0 items-center gap-2">
              {!sidebar && <Button size="icon" variant="ghost" className="hidden h-8 w-8 md:inline-flex" onClick={() => setSidebar(true)} aria-label="Show sidebar" title="Show sidebar"><PanelLeft className="h-4 w-4" /></Button>}
              <h1 className="truncate text-sm font-medium">{activeTitle ?? "HR Agent"}</h1>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <span className="md:hidden"><AgentMemoryDialog /></span>
              <Button size="icon" variant="ghost" onClick={clear} className="h-8 w-8 md:hidden" aria-label="New chat"><Plus className="h-4 w-4" /></Button>
            </div>
          </header>

          {messages.length === 0 ? (
            <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-6 overflow-y-auto px-4 pb-16">
              <h2 className="flex items-center gap-3 text-center font-serif text-4xl tracking-tight sm:text-5xl">
                <Bot className="h-9 w-9 shrink-0 text-primary" />
                {greeting()}{name ? `, ${name}` : ""}
              </h2>
              {composer}
              <div className="flex max-w-3xl flex-wrap justify-center gap-2">
                {STARTERS.map((s) => (
                  <button key={s.title} onClick={() => send(s.text)} title={s.text} className="flex items-center gap-1.5 rounded-lg border bg-background px-3 py-1.5 text-sm transition-colors hover:bg-muted">
                    <s.icon className="h-4 w-4 text-muted-foreground" />{s.title}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <>
              <div ref={scrollRef} onScroll={(e) => { const el = e.currentTarget; setAtBottom(el.scrollHeight - el.scrollTop - el.clientHeight < 80); }} className="min-h-0 flex-1 overflow-y-auto">
                <div className="mx-auto max-w-3xl space-y-8 px-4 py-6">
                  {messages.map((m, i) => m.role === "user" ? (
                    <div key={i} className="flex justify-end">
                      <div className="max-w-[80%] whitespace-pre-wrap rounded-3xl bg-muted px-4 py-2.5 text-sm text-foreground">
                        {m.content}<FileChips files={m.files} />
                      </div>
                    </div>
                  ) : (
                    <div key={i} className="flex gap-3">
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border bg-background"><Bot className="h-4 w-4 text-primary" /></div>
                      <div className="ai-md min-w-0 flex-1 pt-0.5 text-sm leading-relaxed">
                        <div id={`hr-msg-${i}`}><ReactMarkdown remarkPlugins={[remarkGfm]}>{m.content}</ReactMarkdown></div>
                        <ChatMessageActions
                          content={m.content}
                          question={messages[i - 1]?.content}
                          canTeach={roles.includes("admin")}
                          onRegenerate={i === messages.length - 1 && !busy ? retry : undefined}
                          getHtml={() => document.getElementById(`hr-msg-${i}`)?.innerHTML}
                        />
                      </div>
                    </div>
                  ))}
                  {busy && messages[messages.length - 1]?.role === "user" && (
                    <div className="flex items-center gap-3" aria-label="Assistant is thinking">
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border bg-background"><Bot className="h-4 w-4 animate-pulse text-primary" /></div>
                      <span className="text-sm text-muted-foreground">Thinking and checking company records…</span>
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
              </div>
              {!atBottom && (
                <button onClick={() => endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" })} className="absolute bottom-32 left-1/2 -translate-x-1/2 rounded-full border bg-background p-2 shadow-md hover:bg-muted" aria-label="Scroll to bottom">
                  <ArrowDown className="h-4 w-4" />
                </button>
              )}
              <div className="px-4 pb-3 pt-1">{composer}</div>
            </>
          )}
        </div>
      </div>
    </AppShell>
  );
}
