import { useState } from "react";
import { Check, Copy, Download, GraduationCap, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { supabase } from "@/integrations/supabase/client";
import { exportAnswer } from "@/lib/chat-export";

type Props = { content: string; question?: string; canTeach: boolean; onRegenerate?: () => void; getHtml?: () => string | undefined };

export function ChatMessageActions({ content, question, canTeach, onRegenerate, getHtml }: Props) {
  const [copied, setCopied] = useState(false);
  const [taught, setTaught] = useState(false);

  const copy = async () => {
    await navigator.clipboard.writeText(content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const teach = async () => {
    const { data } = await supabase.auth.getSession();
    const res = await fetch("/api/public/ai-training", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token ?? ""}` },
      body: JSON.stringify({ action: "add", kind: "note", title: (question || "Approved answer").slice(0, 120), content: `Q: ${question ?? ""}\nApproved answer: ${content}`.slice(0, 4000) }),
    });
    if (res.ok) { setTaught(true); toast.success("Saved to Chatbot Training"); }
    else toast.error("Could not save to Chatbot Training");
  };

  const btn = "h-7 w-7 text-muted-foreground hover:text-foreground";
  return (
    <div className="mt-1 flex items-center gap-0.5">
      <Button size="icon" variant="ghost" className={btn} onClick={() => void copy()} title="Copy" aria-label="Copy">
        {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
      </Button>
      {onRegenerate && (
        <Button size="icon" variant="ghost" className={btn} onClick={onRegenerate} title="Regenerate" aria-label="Regenerate"><RotateCcw className="h-3.5 w-3.5" /></Button>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button size="icon" variant="ghost" className={btn} title="Download" aria-label="Download"><Download className="h-3.5 w-3.5" /></Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuItem onClick={() => void exportAnswer(content, "word", getHtml?.())}>Word (.doc)</DropdownMenuItem>
          <DropdownMenuItem onClick={() => void exportAnswer(content, "excel")}>Excel (.xlsx)</DropdownMenuItem>
          <DropdownMenuItem onClick={() => void exportAnswer(content, "pdf")}>PDF</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {canTeach && (
        <Button size="icon" variant="ghost" className={btn} onClick={() => void teach()} disabled={taught} title="Save this answer to Chatbot Training" aria-label="Save to training">
          {taught ? <Check className="h-3.5 w-3.5" /> : <GraduationCap className="h-3.5 w-3.5" />}
        </Button>
      )}
    </div>
  );
}
