import { useEffect, useState, type ReactNode } from "react";
import { Brain, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { authHeaders } from "@/hooks/use-hr-chat";

type Item = { id: string; text: string; createdAt: number };

export function AgentMemoryDialog({ children }: { children?: ReactNode } = {}) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(false);
  const [text, setText] = useState("");

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/agent-memory", { headers: await authHeaders() });
      const j = (await res.json()) as { items?: Item[]; error?: string };
      if (!res.ok) throw new Error(j.error || "Memory is unavailable.");
      setItems((j.items ?? []).slice().reverse());
    } catch (e) { toast.error(e instanceof Error ? e.message : "Memory is unavailable."); }
    finally { setLoading(false); }
  };
  useEffect(() => { if (open) void load(); }, [open]);

  const add = async () => {
    if (!text.trim()) return;
    const res = await fetch("/api/agent-memory", { method: "POST", headers: { "Content-Type": "application/json", ...(await authHeaders()) }, body: JSON.stringify({ text }) });
    if (!res.ok) { toast.error("Could not save memory."); return; }
    setText(""); void load();
  };
  const del = async (id: string) => {
    const res = await fetch(`/api/agent-memory?id=${encodeURIComponent(id)}`, { method: "DELETE", headers: await authHeaders() });
    if (!res.ok) { toast.error("Could not delete memory."); return; }
    void load();
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {children ?? <Button size="sm" variant="outline" className="gap-1.5"><Brain className="h-4 w-4" />Memory</Button>}
      </DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Agent memory</DialogTitle>
          <DialogDescription>Things the HR Agent remembers about you across chats. It learns these on its own, or you can add them here.</DialogDescription>
        </DialogHeader>
        <div className="flex gap-2">
          <Input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") void add(); }} placeholder="e.g. Always show amounts in SGD with GST separately" />
          <Button onClick={() => void add()} size="icon" aria-label="Add memory"><Plus className="h-4 w-4" /></Button>
        </div>
        <div className="max-h-80 space-y-1 overflow-y-auto">
          {loading && <p className="text-sm text-muted-foreground">Loading…</p>}
          {!loading && items.length === 0 && <p className="text-sm text-muted-foreground">Nothing remembered yet. Tell the agent “remember …” in a chat.</p>}
          {items.map((m) => (
            <div key={m.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2 rounded-md border px-3 py-2 text-sm">
              <span className="min-w-0 break-words">{m.text}</span>
              <button onClick={() => void del(m.id)} className="shrink-0 text-muted-foreground hover:text-destructive" aria-label="Delete memory"><Trash2 className="h-3.5 w-3.5" /></button>
            </div>
          ))}
        </div>
        {items.length > 0 && <Button variant="ghost" size="sm" className="justify-self-start text-destructive" onClick={() => void del("all")}>Clear all memory</Button>}
      </DialogContent>
    </Dialog>
  );
}
