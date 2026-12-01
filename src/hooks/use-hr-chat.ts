import { useSyncExternalStore } from "react";
import { supabase } from "@/integrations/supabase/client";

export type HrChatMsg = { role: "user" | "assistant"; content: string };
type State = { messages: HrChatMsg[]; busy: boolean; error: string };

// One shared conversation for the floating HR Assistant and the HR Agent page.
let state: State = { messages: [], busy: false, error: "" };
const listeners = new Set<() => void>();
let ctrl: AbortController | null = null;
const set = (p: Partial<State>) => { state = { ...state, ...p }; listeners.forEach((l) => l()); };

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
      } catch { /* partial line */ }
    }
  }
}

async function run(history: HrChatMsg[]) {
  set({ error: "", busy: true, messages: history });
  const c = new AbortController();
  ctrl = c;
  try {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) throw new Error("Please sign in again.");
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ messages: history.slice(-40) }),
      signal: c.signal,
    });
    if (!res.ok || !res.body) {
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(j.error || "The assistant is unavailable right now.");
    }
    let text = "";
    for await (const chunk of readSse(res.body)) {
      text += chunk;
      set({ messages: [...history, { role: "assistant", content: text }] });
    }
    if (!text) throw new Error("The assistant returned an empty reply.");
  } catch (e) {
    if ((e as Error).name !== "AbortError") set({ error: (e as Error).message || "Something went wrong." });
  } finally {
    if (ctrl === c) { ctrl = null; set({ busy: false }); }
  }
}

const actions = {
  send: (text: string) => {
    const t = text.trim();
    if (!t || state.busy) return;
    void run([...state.messages, { role: "user", content: t }]);
  },
  retry: () => {
    const h = [...state.messages];
    while (h.length && h[h.length - 1]!.role === "assistant") h.pop();
    if (h.length) void run(h);
  },
  clear: () => { ctrl?.abort(); ctrl = null; set({ messages: [], error: "", busy: false }); },
};

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
const get = () => state;

export function useHrChat() {
  const s = useSyncExternalStore(subscribe, get, get);
  return { ...s, ...actions };
}
