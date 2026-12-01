import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Link } from "@tanstack/react-router";
import { Bot, Maximize2, RotateCcw, Send, Sparkles, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useHrChat } from "@/hooks/use-hr-chat";
import { useAuth } from "@/lib/auth";
import { hasAssignedRole } from "@/core/access";

const STARTERS = [
  "Leave policy help",
  "Attendance summary help",
  "Draft HR notice",
  "Work permit renewal steps",
];

export function AiAssistantWidget() {
  const { user, roles } = useAuth();
  const [open, setOpen] = useState(false);
  const { messages, busy, error, send: sendText, retry, clear } = useHrChat();
  const [input, setInput] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => { endRef.current?.scrollIntoView({ block: "end" }); }, [messages, busy]);

  if (!user || !hasAssignedRole(roles)) return null;

  const send = (text = input) => {
    if (!text.trim() || busy) return;
    setInput("");
    sendText(text);
  };

  return (
    <>
      {open && (
        <div className="fixed bottom-44 right-4 z-50 flex h-[min(600px,70vh)] w-[min(420px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border bg-card shadow-2xl md:bottom-28 md:right-6">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-b bg-primary px-4 py-3 text-primary-foreground">
            <div className="min-w-0">
              <div className="flex items-center gap-2 font-semibold"><Sparkles className="h-4 w-4 shrink-0" /><span className="truncate">HR Assistant</span><Link to="/hr-agent" onClick={() => setOpen(false)} className="ml-1 rounded p-1 hover:bg-primary-foreground/15" title="Open full HR Agent" aria-label="Open full HR Agent"><Maximize2 className="h-3.5 w-3.5" /></Link></div>
              <span className="mt-1 inline-block rounded-full bg-primary-foreground/15 px-2 py-0.5 text-[11px]">Auto (Best Available)</span>
            </div>
            <div className="flex shrink-0 gap-1">
              <Button size="icon" variant="ghost" className="h-8 w-8 text-primary-foreground hover:bg-primary-foreground/15" onClick={clear} aria-label="Clear conversation" title="Clear conversation"><Trash2 className="h-4 w-4" /></Button>
              <Button size="icon" variant="ghost" className="h-8 w-8 text-primary-foreground hover:bg-primary-foreground/15" onClick={() => setOpen(false)} aria-label="Close assistant"><X className="h-4 w-4" /></Button>
            </div>
          </div>
          <div className="flex-1 space-y-3 overflow-y-auto p-4">
            {messages.length === 0 && (
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground">Ask about HR policies, leave, attendance, payroll or let me draft a notice. English or Bengali.</p>
                <div className="flex flex-wrap gap-2">
                  {STARTERS.map((s) => (
                    <button key={s} onClick={() => send(s)} className="rounded-full border px-3 py-1.5 text-xs hover:bg-accent">{s}</button>
                  ))}
                </div>
              </div>
            )}
            {messages.map((m, i) => (
              <div key={i} className={m.role === "user" ? "flex justify-end" : "flex justify-start"}>
                <div className={m.role === "user"
                  ? "max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-sm bg-primary px-3 py-2 text-sm text-primary-foreground"
                  : "ai-md max-w-[90%] rounded-2xl rounded-bl-sm bg-muted px-3 py-2 text-sm"}>
                  {m.role === "user" ? m.content : <ReactMarkdown remarkPlugins={[remarkGfm]}>{m.content}</ReactMarkdown>}
                </div>
              </div>
            ))}
            {busy && messages[messages.length - 1]?.role === "user" && (
              <div className="flex gap-1 px-2 py-2" aria-label="Assistant is typing">
                {[0, 150, 300].map((d) => <span key={d} className="h-2 w-2 animate-bounce rounded-full bg-muted-foreground" style={{ animationDelay: `${d}ms` }} />)}
              </div>
            )}
            {error && (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                <span className="min-w-0">{error}</span>
                <Button size="sm" variant="outline" className="h-7 shrink-0" onClick={retry}><RotateCcw className="mr-1 h-3 w-3" />Retry</Button>
              </div>
            )}
            <div ref={endRef} />
          </div>
          <div className="flex gap-2 border-t p-3">
            <Textarea
              rows={1}
              value={input}
              placeholder="Ask the HR assistant…"
              className="min-h-10 resize-none"
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
            />
            <Button size="icon" onClick={() => send()} disabled={busy || !input.trim()} aria-label="Send"><Send className="h-4 w-4" /></Button>
          </div>
        </div>
      )}
      <Button
        size="icon"
        onClick={() => setOpen((o) => !o)}
        className="fixed bottom-24 right-4 z-50 h-16 w-16 rounded-full border-2 border-background bg-primary text-primary-foreground shadow-xl ring-2 ring-primary/30 hover:bg-primary/90 md:bottom-6 md:right-6"
        aria-label="HR Assistant"
      >
        {open ? <X className="size-7" /> : <Bot className="size-8" />}
      </Button>
    </>
  );
}
