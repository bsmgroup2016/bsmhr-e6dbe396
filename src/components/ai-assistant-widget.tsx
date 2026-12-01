import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Bot, RotateCcw, Send, Sparkles, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { hasAssignedRole } from "@/core/access";

type Msg = { role: "user" | "assistant"; content: string };

const STARTERS = [
  "Leave policy help",
  "Attendance summary help",
  "Draft HR notice",
  "Work permit renewal steps",
];

async function* readSse(body: ReadableStream<Uint8Array>) {
  const reader = body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i: number;
    while ((i = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (!line.startsWith("data:")) continue;
      const data = line.slice(5).trim();
      if (data === "[DONE]") return;
      try {
        const j = JSON.parse(data) as { choices?: { delta?: { content?: string } }[] };
        const t = j.choices?.[0]?.delta?.content;
        if (t) yield t;
      } catch { /* partial or non-JSON line */ }
    }
  }
}

export function AiAssistantWidget() {
  const { user, roles } = useAuth();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const abortRef = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => { endRef.current?.scrollIntoView({ block: "end" }); }, [messages, busy]);

  if (!user || !hasAssignedRole(roles)) return null;

  async function run(history: Msg[]) {
    setError("");
    setBusy(true);
    setMessages(history);
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) throw new Error("Please sign in again.");
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ messages: history.slice(-40) }),
        signal: ctrl.signal,
      });
      if (!res.ok || !res.body) {
        const j = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(j.error || "The assistant is unavailable right now.");
      }
      let text = "";
      for await (const chunk of readSse(res.body)) {
        text += chunk;
        setMessages([...history, { role: "assistant", content: text }]);
      }
      if (!text) throw new Error("The assistant returned an empty reply.");
    } catch (e) {
      if ((e as Error).name !== "AbortError") setError((e as Error).message || "Something went wrong.");
    } finally {
      setBusy(false);
      abortRef.current = null;
    }
  }

  const send = (text = input) => {
    const t = text.trim();
    if (!t || busy) return;
    setInput("");
    void run([...messages, { role: "user", content: t }]);
  };

  const retry = () => {
    const h = [...messages];
    while (h.length && h[h.length - 1]!.role === "assistant") h.pop();
    if (h.length) void run(h);
  };

  const clear = () => { abortRef.current?.abort(); setMessages([]); setError(""); };

  return (
    <>
      {open && (
        <div className="fixed bottom-44 right-4 z-50 flex h-[min(600px,70vh)] w-[min(420px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border bg-card shadow-2xl md:bottom-28 md:right-6">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-b bg-primary px-4 py-3 text-primary-foreground">
            <div className="min-w-0">
              <div className="flex items-center gap-2 font-semibold"><Sparkles className="h-4 w-4 shrink-0" /><span className="truncate">HR Assistant</span></div>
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
