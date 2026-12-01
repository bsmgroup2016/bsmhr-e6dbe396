import { useEffect, useSyncExternalStore } from "react";
import { supabase } from "@/integrations/supabase/client";

export type HrChatMsg = { role: "user" | "assistant"; content: string };
export type HrThread = { id: string; title: string; updatedAt: number; messages: HrChatMsg[] };
type State = {
  threads: HrThread[];
  activeId: string | null;
  busy: boolean;
  error: string;
  loaded: boolean;
  owner: string | null;
};

// Shared by the floating HR Assistant and the HR Agent page; history is saved per user.
let state: State = { threads: [], activeId: null, busy: false, error: "", loaded: false, owner: null };
const listeners = new Set<() => void>();
let ctrl: AbortController | null = null;
const set = (p: Partial<State>) => { state = { ...state, ...p }; listeners.forEach((l) => l()); };
const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

async function authHeaders(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("Please sign in again.");
  return { Authorization: `Bearer ${token}` };
}

async function loadHistory(owner: string) {
  if (state.owner === owner && state.loaded) return;
  set({ owner, loaded: false, threads: [], activeId: null, error: "" });
  try {
    const res = await fetch("/api/chat-history", { headers: await authHeaders() });
    if (!res.ok) throw new Error();
    const j = (await res.json()) as { threads: HrThread[] };
    if (state.owner !== owner) return;
    set({ threads: j.threads, loaded: true });
  } catch {
    if (state.owner === owner) set({ loaded: true, error: "Could not load chat history." });
  }
}

async function persist(t: HrThread) {
  try {
    const res = await fetch("/api/chat-history", {
      method: "PUT",
      headers: { "Content-Type": "application/json", ...(await authHeaders()) },
      body: JSON.stringify({ ...t, messages: t.messages.slice(-200) }),
    });
    if (!res.ok) throw new Error();
  } catch {
    set({ error: "This conversation could not be saved." });
  }
}

const active = () => state.threads.find((t) => t.id === state.activeId) ?? null;
const putThread = (t: HrThread) =>
  set({ threads: [t, ...state.threads.filter((x) => x.id !== t.id)] });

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

async function run(thread: HrThread) {
  const history = thread.messages;
  putThread(thread);
  set({ error: "", busy: true, activeId: thread.id });
  const c = new AbortController();
  ctrl = c;
  let text = "";
  try {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(await authHeaders()) },
      body: JSON.stringify({ messages: history.slice(-40) }),
      signal: c.signal,
    });
    if (!res.ok || !res.body) {
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(j.error || "The assistant is unavailable right now.");
    }
    for await (const chunk of readSse(res.body)) {
      if (ctrl !== c) return;
      text += chunk;
      putThread({ ...thread, messages: [...history, { role: "assistant", content: text }] });
    }
    if (!text) throw new Error("The assistant returned an empty reply.");
  } catch (e) {
    if ((e as Error).name !== "AbortError") set({ error: (e as Error).message || "Something went wrong." });
  } finally {
    if (ctrl === c) {
      ctrl = null;
      set({ busy: false });
      const done = state.threads.find((t) => t.id === thread.id);
      if (done) void persist(done);
    }
  }
}

const actions = {
  send: (text: string) => {
    const t = text.trim();
    if (!t || state.busy) return;
    const cur = active();
    const thread: HrThread = cur
      ? { ...cur, updatedAt: Date.now(), messages: [...cur.messages, { role: "user", content: t }] }
      : { id: newId(), title: t.slice(0, 60), updatedAt: Date.now(), messages: [{ role: "user", content: t }] };
    void run(thread);
  },
  retry: () => {
    const cur = active();
    if (!cur || state.busy) return;
    const h = [...cur.messages];
    while (h.length && h[h.length - 1]!.role === "assistant") h.pop();
    if (h.length) void run({ ...cur, messages: h, updatedAt: Date.now() });
  },
  newChat: () => { if (state.busy) { ctrl?.abort(); ctrl = null; } set({ activeId: null, error: "", busy: false }); },
  select: (id: string) => { if (state.busy) return; set({ activeId: id, error: "" }); },
  remove: async (id: string) => {
    if (state.busy && state.activeId === id) return;
    const prev = state.threads;
    set({ threads: prev.filter((t) => t.id !== id), activeId: state.activeId === id ? null : state.activeId });
    try {
      const res = await fetch(`/api/chat-history?id=${encodeURIComponent(id)}`, { method: "DELETE", headers: await authHeaders() });
      if (!res.ok) throw new Error();
    } catch {
      set({ threads: prev, error: "Could not delete the conversation." });
    }
  },
};

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
const get = () => state;

export function useHrChat(userId?: string | null) {
  const s = useSyncExternalStore(subscribe, get, get);
  useEffect(() => { if (userId) void loadHistory(userId); }, [userId]);
  const cur = s.threads.find((t) => t.id === s.activeId) ?? null;
  return { ...s, messages: cur?.messages ?? [], clear: actions.newChat, ...actions };
}
