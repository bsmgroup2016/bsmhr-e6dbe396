import { useEffect, useSyncExternalStore } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { ChatAttachment } from "@/lib/chat-attachments";

export type HrChatMsg = { role: "user" | "assistant"; content: string; files?: string[] };
export type HrModel = { id: string; name: string; model: string };
export type HrThread = { id: string; title: string; updatedAt: number; messages: HrChatMsg[] };
type State = {
  threads: HrThread[];
  activeId: string | null;
  busy: boolean;
  error: string;
  loaded: boolean;
  owner: string | null;
  model: string;
  models: HrModel[];
};

// Shared by the floating HR Assistant and the HR Agent page; history is saved per user.
let state: State = { threads: [], activeId: null, busy: false, error: "", loaded: false, owner: null, model: "auto", models: [] };
const listeners = new Set<() => void>();
let ctrl: AbortController | null = null;
const set = (p: Partial<State>) => { state = { ...state, ...p }; listeners.forEach((l) => l()); };
const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export async function authHeaders(): Promise<Record<string, string>> {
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
    const m = await fetch("/api/chat", { headers: await authHeaders() }).then((r) => (r.ok ? r.json() : { models: [] })).catch(() => ({ models: [] }));
    if (state.owner === owner) set({ models: (m as { models: HrModel[] }).models ?? [] });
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

type Part = { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } };

function toPayload(history: HrChatMsg[], attach: ChatAttachment[]) {
  return history.slice(-40).map((m, i, arr) => {
    if (i !== arr.length - 1 || !attach.length) return { role: m.role, content: m.content || "(attachment)" };
    const docs = attach.filter((a) => a.kind === "file").map((a) => `\n\n--- Attached file: ${a.name} ---\n${a.text ?? ""}`).join("");
    const parts: Part[] = [{ type: "text", text: (m.content || "Please review the attachment.") + docs }];
    for (const a of attach) if (a.kind === "image" && a.dataUrl) parts.push({ type: "image_url", image_url: { url: a.dataUrl } });
    return { role: m.role, content: parts };
  });
}

async function run(thread: HrThread, attach: ChatAttachment[] = []) {
  const history = thread.messages;
  putThread(thread);
  set({ error: "", busy: true, activeId: thread.id });
  const c = new AbortController();
  ctrl = c;
  try {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(await authHeaders()) },
      body: JSON.stringify({ messages: toPayload(history, attach), model: state.model }),
      signal: c.signal,
    });
    const j = (await res.json().catch(() => ({}))) as { reply?: string; error?: string };
    if (!res.ok) throw new Error(j.error || "The assistant is unavailable right now.");
    if (!j.reply?.trim()) throw new Error("The assistant returned an empty reply.");
    if (ctrl !== c) return;
    putThread({ ...thread, messages: [...history, { role: "assistant", content: j.reply }] });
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
  send: (text: string, attach: ChatAttachment[] = []) => {
    const t = text.trim();
    if ((!t && !attach.length) || state.busy) return;
    const files = attach.length ? attach.map((a) => a.name) : undefined;
    const cur = active();
    const thread: HrThread = cur
      ? { ...cur, updatedAt: Date.now(), messages: [...cur.messages, { role: "user", content: t, files }] }
      : { id: newId(), title: (t || files![0]!).slice(0, 60), updatedAt: Date.now(), messages: [{ role: "user", content: t, files }] };
    void run(thread, attach);
  },
  retry: () => {
    const cur = active();
    if (!cur || state.busy) return;
    const h = [...cur.messages];
    while (h.length && h[h.length - 1]!.role === "assistant") h.pop();
    if (h.length) void run({ ...cur, messages: h, updatedAt: Date.now() });
  },
  setModel: (model: string) => set({ model }),
  stop: () => { if (state.busy) { ctrl?.abort(); ctrl = null; set({ busy: false }); } },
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
