import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { authHeaders, type HrThread } from "@/hooks/use-hr-chat";

type Owner = { userId: string; name: string; email: string | null; threads: HrThread[]; memory: { id: string; text: string; createdAt: number }[] };

/** Admin-only, read-only view of every staff member's HR Agent chats. */
export function AllChatsDialog({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [users, setUsers] = useState<Owner[] | null>(null);
  const [error, setError] = useState("");
  const [owner, setOwner] = useState<Owner | null>(null);
  const [thread, setThread] = useState<HrThread | null>(null);

  async function load() {
    setUsers(null); setError(""); setOwner(null); setThread(null);
    try {
      const res = await fetch("/api/chat-history?scope=all", { headers: await authHeaders() });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "Could not load chats.");
      setUsers(j.users);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not load chats."); }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o) void load(); }}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>All users' chats & memory</DialogTitle>
          <DialogDescription>Read-only. Only admins can see this; other users only ever see their own chats.</DialogDescription>
        </DialogHeader>
        <div className="max-h-[65vh] min-h-40 overflow-y-auto">
          {error && <p className="text-sm text-destructive">{error}</p>}
          {!error && !users && <p className="text-sm text-muted-foreground">Loading…</p>}
          {users && !owner && (users.length === 0
            ? <p className="text-sm text-muted-foreground">No saved chats yet.</p>
            : users.map((u) => (
              <button key={u.userId} onClick={() => setOwner(u)} className="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left hover:bg-muted">
                <span className="min-w-0"><span className="block truncate text-sm font-medium">{u.name}</span>{u.email && <span className="block truncate text-xs text-muted-foreground">{u.email}</span>}</span>
                <span className="shrink-0 text-xs text-muted-foreground">{u.threads.length} chats · {u.memory.length} memories</span>
              </button>
            )))}
          {owner && !thread && (
            <div>
              <button onClick={() => setOwner(null)} className="mb-2 flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"><ArrowLeft className="h-3 w-3" />All users</button>
              <p className="mb-2 text-sm font-medium">{owner.name}</p>
              <p className="px-3 pb-1 text-xs font-medium text-muted-foreground">Memory</p>
              {owner.memory.length === 0 ? <p className="px-3 pb-3 text-xs text-muted-foreground">Nothing remembered.</p> : (
                <ul className="mb-3 space-y-1 px-3">{owner.memory.map((m) => <li key={m.id} className="rounded-md bg-muted px-2 py-1 text-sm">{m.text}</li>)}</ul>
              )}
              <p className="px-3 pb-1 text-xs font-medium text-muted-foreground">Chats</p>
              {owner.threads.map((t) => (
                <button key={t.id} onClick={() => setThread(t)} className="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-1.5 text-left text-sm hover:bg-muted">
                  <span className="min-w-0 truncate">{t.title}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">{new Date(t.updatedAt).toLocaleString("en-SG")}</span>
                </button>
              ))}
            </div>
          )}
          {owner && thread && (
            <div className="space-y-3">
              <button onClick={() => setThread(null)} className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"><ArrowLeft className="h-3 w-3" />{owner.name}</button>
              <p className="text-sm font-medium">{thread.title}</p>
              {thread.messages.map((m, i) => (
                <div key={i} className={m.role === "user" ? "ml-auto max-w-[85%] rounded-2xl bg-muted px-3 py-2 text-sm" : "prose prose-sm max-w-none dark:prose-invert"}>
                  {m.role === "user" ? m.content : <ReactMarkdown remarkPlugins={[remarkGfm]}>{m.content}</ReactMarkdown>}
                  {m.files?.length ? <p className="mt-1 text-xs text-muted-foreground">Files: {m.files.join(", ")}</p> : null}
                </div>
              ))}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
