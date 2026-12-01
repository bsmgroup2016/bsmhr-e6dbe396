import { forwardRef, useRef, useState, type ReactNode } from "react";
import { FileText, Image as ImageIcon, Loader2, Paperclip, Plus, ArrowUp, SendHorizontal, Square, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ATTACH_ACCEPT, readAttachment, type ChatAttachment } from "@/lib/chat-attachments";
import { cn } from "@/lib/utils";

type Props = { busy: boolean; placeholder: string; onSend: (text: string, attach: ChatAttachment[]) => void; className?: string; onStop?: () => void; stacked?: boolean; toolbar?: ReactNode };

export const ChatComposer = forwardRef<HTMLTextAreaElement, Props>(function ChatComposer({ busy, placeholder, onSend, className, onStop, stacked, toolbar }, ref) {
  const [input, setInput] = useState("");
  const [attach, setAttach] = useState<ChatAttachment[]>([]);
  const [reading, setReading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const pick = async (files: FileList | null) => {
    if (!files?.length) return;
    setReading(true);
    const next: ChatAttachment[] = [];
    for (const f of Array.from(files).slice(0, 6)) {
      try { next.push(await readAttachment(f)); } catch (e) { toast.error((e as Error).message); }
    }
    setAttach((a) => [...a, ...next].slice(0, 6));
    setReading(false);
    if (fileRef.current) fileRef.current.value = "";
  };

  const submit = () => {
    if (busy || reading || (!input.trim() && !attach.length)) return;
    onSend(input, attach);
    setInput("");
    setAttach([]);
  };

  return (
    <div className={cn("rounded-3xl border bg-background p-2 shadow-sm transition-shadow focus-within:shadow-md", className)}>
      {attach.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-2">
          {attach.map((a, i) => (
            <span key={i} className="flex max-w-[200px] items-center gap-1 rounded-md border bg-muted px-2 py-1 text-xs">
              {a.kind === "image" ? <ImageIcon className="h-3.5 w-3.5 shrink-0" /> : <FileText className="h-3.5 w-3.5 shrink-0" />}
              <span className="truncate">{a.name}</span>
              <button type="button" onClick={() => setAttach((l) => l.filter((_, j) => j !== i))} aria-label={`Remove ${a.name}`}><X className="h-3 w-3" /></button>
            </span>
          ))}
        </div>
      )}
      <input ref={fileRef} type="file" multiple accept={ATTACH_ACCEPT} className="hidden" onChange={(e) => void pick(e.target.files)} />
      {(() => {
        const attachBtn = (
          <Button type="button" size="icon" variant={stacked ? "outline" : "ghost"} className={cn("shrink-0", stacked && "h-8 w-8 rounded-lg")} onClick={() => fileRef.current?.click()} disabled={reading} aria-label="Attach image or file" title="Attach image or file (images, PDF, Word, Excel, CSV, text)">
            {reading ? <Loader2 className="h-4 w-4 animate-spin" /> : stacked ? <Plus className="h-4 w-4" /> : <Paperclip className="h-4 w-4" />}
          </Button>
        );
        const area = (
          <Textarea
            ref={ref}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onPaste={(e) => { if (e.clipboardData.files.length) { e.preventDefault(); void pick(e.clipboardData.files); } }}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); } }}
            placeholder={placeholder}
            rows={stacked ? 2 : 1}
            className={cn("resize-none border-0 bg-transparent shadow-none focus-visible:ring-0", stacked ? "max-h-60 min-h-14 px-2 text-[15px]" : "max-h-40 min-h-10")}
          />
        );
        const sendBtn = busy && onStop ? (
          <Button type="button" size="icon" className={cn("shrink-0", stacked ? "h-8 w-8 rounded-lg" : "rounded-full")} onClick={onStop} aria-label="Stop" title="Stop generating"><Square className="h-3.5 w-3.5 fill-current" /></Button>
        ) : (
          <Button type="button" size="icon" className={cn("shrink-0", stacked ? "h-8 w-8 rounded-lg" : "rounded-full")} onClick={submit} disabled={busy || reading || (!input.trim() && !attach.length)} aria-label="Send">
            {stacked ? <ArrowUp className="h-4 w-4" /> : <SendHorizontal className="h-4 w-4" />}
          </Button>
        );
        return stacked ? (
          <>
            {area}
            <div className="mt-1 flex items-center gap-2 px-1">
              {attachBtn}
              <div className="min-w-0 flex-1">{toolbar}</div>
              {sendBtn}
            </div>
          </>
        ) : (
          <div className="flex items-end gap-1">{attachBtn}{area}{sendBtn}</div>
        );
      })()}
    </div>
  );
});

export function FileChips({ files }: { files?: string[] }) {
  if (!files?.length) return null;
  return (
    <div className="mt-1 flex flex-wrap gap-1">
      {files.map((f, i) => <span key={i} className="flex items-center gap-1 rounded bg-primary-foreground/15 px-1.5 py-0.5 text-[11px]"><Paperclip className="h-3 w-3" />{f}</span>)}
    </div>
  );
}
