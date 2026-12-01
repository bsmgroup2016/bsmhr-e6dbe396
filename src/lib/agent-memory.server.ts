import { r2Client } from "./r2.server";

// Per-user long-term memory for the HR Agent (like Claude/ChatGPT memory), one private JSON file in main R2.
export type MemoryItem = { id: string; text: string; createdAt: number };
const MAX_ITEMS = 200;
const keyFor = (uid: string) => `agent-memory/${uid.replace(/[^a-zA-Z0-9-]/g, "")}.json`;

export async function loadMemory(uid: string): Promise<MemoryItem[]> {
  const key = keyFor(uid);
  const { client, base } = r2Client(key);
  const res = await client.fetch(`${base}/${key}`);
  if (res.status === 404) return [];
  if (!res.ok) throw new Error(`R2 read ${res.status}`);
  const data = (await res.json().catch(() => [])) as unknown;
  return Array.isArray(data) ? (data as MemoryItem[]).filter((m) => m && typeof m.text === "string") : [];
}

export async function saveMemory(uid: string, items: MemoryItem[]) {
  const key = keyFor(uid);
  const { client, base } = r2Client(key);
  const res = await client.fetch(`${base}/${key}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(items.slice(-MAX_ITEMS)),
  });
  if (!res.ok) throw new Error(`R2 write ${res.status}`);
}

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();

export async function rememberFact(uid: string, text: string) {
  const t = text.trim().slice(0, 500);
  if (!t) return { error: "empty memory" };
  const list = await loadMemory(uid);
  if (list.some((m) => norm(m.text) === norm(t))) return { ok: true, note: "already remembered" };
  list.push({ id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, text: t, createdAt: Date.now() });
  await saveMemory(uid, list);
  return { ok: true };
}

export async function forgetFact(uid: string, match: string) {
  const q = norm(match);
  if (!q) return { error: "nothing to forget" };
  const list = await loadMemory(uid);
  const keep = list.filter((m) => !norm(m.text).includes(q) && m.id !== match);
  await saveMemory(uid, keep);
  return { ok: true, removed: list.length - keep.length };
}

export async function memoryPrompt(uid?: string) {
  if (!uid) return "";
  const list = await loadMemory(uid).catch(() => []);
  if (!list.length) return "";
  return `\n\nMEMORY (facts this user asked you to remember or that you learned from earlier chats; use them naturally, they may be outdated vs live data):\n${list.map((m) => `- ${m.text}`).join("\n")}`;
}
