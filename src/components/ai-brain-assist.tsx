import { useEffect, useState } from "react";
import { Brain, Copy, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { callHrBrain, type HrBrainResponse } from "@/lib/hrBrain";

const STYLE = "You are a professional HR and accounts reviewer for BSM GROUP (Singapore manpower supply). Write in clear, polite, professional English. Use short headings and bullet points. Never invent facts beyond the data given. Amounts are SGD. Dates as DD MMM YYYY. Give your own independent assessment.";

type OpinionResult = {
  text: string;
  provider: "AI Brain" | "Chat Brain";
  secondText: string;
  primaryError?: string;
  helperError?: string;
};

const emptyResult: OpinionResult = { text: "", provider: "AI Brain", secondText: "" };

function opinionResult(res: HrBrainResponse): OpinionResult {
  return {
    text: res.choices?.[0]?.message?.content?.trim() || "The provider returned an empty answer.",
    provider: res.provider ?? "AI Brain",
    secondText: res.secondOpinion ? res.secondOpinion.choices?.[0]?.message?.content?.trim() || "Chat Brain returned an empty second opinion; verify manually." : "",
    ...(res.primaryError ? { primaryError: res.primaryError } : {}),
    ...(res.helperError ? { helperError: res.helperError } : {}),
  };
}

/** Reusable AI Brain helper: shows independent AI Brain and Chat Brain drafts for review. */
export function AiBrainAssist({ label, title, task, data, size = "sm" }: { label: string; title: string; task: string; data: () => unknown; size?: "sm" | "default" }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<OpinionResult>(emptyResult);
  async function run() {
    setOpen(true); setBusy(true); setResult(emptyResult);
    try {
      const res = await callHrBrain({ systemPrompt: STYLE, messages: [{ role: "user", content: `${task}\n\nData:\n${JSON.stringify(data(), null, 2)}` }], stream: false });
      setResult(opinionResult(res));
    } catch (e) {
      setResult(emptyResult); toast.error(e instanceof Error ? e.message : "AI Brain request failed"); setOpen(false);
    } finally { setBusy(false); }
  }
  const copy = (text: string) => void navigator.clipboard.writeText(text).then(() => toast.success("Copied"));
  return <>
    <Button type="button" variant="outline" size={size} onClick={() => void run()} disabled={busy}><Brain className="mr-2 h-4 w-4" />{label}</Button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription>Independent AI Brain and Chat Brain drafts — review both before using.</DialogDescription></DialogHeader>
        {busy ? <p role="status" className="flex items-center gap-2 text-sm"><Loader2 className="h-4 w-4 animate-spin" />AI Brain and Chat Brain are working independently…</p>
          : <div className="space-y-4">
            {result.primaryError && <p role="status" className="text-sm text-destructive">{result.primaryError}</p>}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold">{result.provider}</p>
                <Button type="button" variant="ghost" size="sm" disabled={!result.text} onClick={() => copy(result.text)}><Copy className="mr-1 h-4 w-4" />Copy</Button>
              </div>
              <Textarea aria-label={`${result.provider} draft`} value={result.text} onChange={e => setResult(current => ({ ...current, text: e.target.value }))} rows={12} />
            </div>
            {result.helperError && <p role="status" className="text-sm text-destructive">{result.helperError}</p>}
            {result.secondText && <div className="space-y-2 border-t pt-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold">Chat Brain — second opinion</p>
                <Button type="button" variant="ghost" size="sm" onClick={() => copy(result.secondText)}><Copy className="mr-1 h-4 w-4" />Copy</Button>
              </div>
              <Textarea aria-label="Chat Brain second opinion" value={result.secondText} onChange={e => setResult(current => ({ ...current, secondText: e.target.value }))} rows={12} />
            </div>}
          </div>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" disabled={busy} onClick={() => void run()}>Regenerate both</Button>
        </div>
      </DialogContent>
    </Dialog>
  </>;
}

const autoCache = new Map<string, OpinionResult>();

/** Runs both reviewers automatically when shown and caches the pair per input. */
export function AiBrainAuto({ title, task, data }: { title: string; task: string; data: unknown }) {
  const key = task + JSON.stringify(data);
  const [result, setResult] = useState<OpinionResult>(() => autoCache.get(key) ?? emptyResult);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run(force = false) {
    const cached = autoCache.get(key);
    if (!force && cached) { setResult(cached); return; }
    setBusy(true); setError("");
    try {
      const res = await callHrBrain({ systemPrompt: STYLE, messages: [{ role: "user", content: `${task}\n\nData:\n${JSON.stringify(data, null, 2)}` }], stream: false });
      const next = opinionResult(res);
      autoCache.set(key, next); setResult(next);
    } catch (e) { setError(e instanceof Error ? e.message : "AI Brain request failed"); }
    finally { setBusy(false); }
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void run(); }, [key]);
  return <div className="space-y-3 rounded-lg border p-3 text-sm">
    <div className="flex items-center justify-between gap-2">
      <p className="flex items-center gap-2 font-semibold"><Brain className="h-4 w-4" />{title}</p>
      <div className="flex gap-1">
        <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => void run(true)}>Refresh both</Button>
        <Button type="button" variant="ghost" size="sm" disabled={busy || !result.text} onClick={() => void navigator.clipboard.writeText(result.text).then(() => toast.success("Copied"))}><Copy className="h-4 w-4" /></Button>
      </div>
    </div>
    {busy ? <p role="status" className="flex items-center gap-2 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />AI Brain and Chat Brain are checking independently…</p>
      : error ? <p className="text-destructive">{error}</p>
      : <div className="space-y-3">
        {result.primaryError && <p role="status" className="text-xs text-destructive">{result.primaryError}</p>}
        <div className="space-y-1">
          <p className="text-xs font-semibold text-muted-foreground">{result.provider}</p>
          <pre className="max-h-72 overflow-y-auto whitespace-pre-wrap font-sans text-xs">{result.text}</pre>
        </div>
        {result.helperError && <p role="status" className="text-xs text-destructive">{result.helperError}</p>}
        {result.secondText && <div className="space-y-1 border-t pt-3">
          <p className="text-xs font-semibold text-muted-foreground">Chat Brain — second opinion</p>
          <pre className="max-h-72 overflow-y-auto whitespace-pre-wrap font-sans text-xs">{result.secondText}</pre>
        </div>}
      </div>}
  </div>;
}
