import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { AppShell } from "@/components/app-shell";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { ClaimDetails, Worker } from "@/features/claim-demo/types";
import { StepUpload } from "@/features/claim-demo/step-upload";
import { StepReview } from "@/features/claim-demo/step-review";
import { UnreadPages } from "@/features/claim-demo/unread-pages";
import { StepClaim } from "@/features/claim-demo/step-claim";
import { StepExport } from "@/features/claim-demo/step-export";
import { readCards, recoverCards } from "@/features/claim-demo/pipeline";
import { clearPendingTimeCardJobs, pendingTimeCardJobs } from "@/lib/ocr";
import { activeClaimTemplate, loadClaimTemplate, saveClaimTemplate } from "@/lib/claim-template";
import { assertReviewedHours } from "@/features/claim-demo/helpers";

export const Route = createFileRoute("/_authenticated/claim-generator")({
  head: () => ({
    meta: [
      { title: "Timecard to ClaimSheet — BSM HR" },
      { name: "description", content: "Turn scanned work record cards into a monthly claim sheet." },
      { property: "og:title", content: "Timecard to ClaimSheet — BSM HR" },
      { property: "og:description", content: "Turn scanned work record cards into a monthly claim sheet." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ClaimGeneratorPage,
});

const STEPS = ["Upload", "Review", "Claim sheet", "Export"];
const DEFAULT_TEMPLATE = "Claim_Sheet_Blank.xlsx";
const emptyDetails = (): ClaimDetails => ({ client: "", site: "", month: new Date().toISOString().slice(0, 7) });

function ClaimGeneratorPage() {
  const [step, setStep] = useState(0);
  const [reached, setReached] = useState(0);
  const [template, setTemplate] = useState(DEFAULT_TEMPLATE);
  const [details, setDetails] = useState<ClaimDetails>(emptyDetails);
  const [files, setFiles] = useState<File[]>([]);
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [failed, setFailed] = useState<string[]>([]);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const reading = useRef(false);
  const [savedPages, setSavedPages] = useState(0);
  const [y, m] = details.month.split("-").map(Number);

  useEffect(() => { activeClaimTemplate().then((t) => t && setTemplate(t.original_name)).catch(() => {}); }, []);

  useEffect(() => {
    let active = true;
    // Inspect local references only. Opening this page must never start OCR or polling.
    void pendingTimeCardJobs().then(jobs => { if (active) setSavedPages(jobs.length); }).catch(() => {});
    return () => { active = false; };
  }, []);

  const go = (n: number) => {
    if (n >= 2) {
      if (failed.length) { toast.error("Recover all unread pages before generating a claim sheet"); return; }
      try { assertReviewedHours(workers); } catch (error) { toast.error(error instanceof Error ? error.message : "Review the flagged dates"); return; }
    }
    setStep(n); setReached((r) => Math.max(r, n));
  };
  const edit = (wid: string, day: number, key: "g" | "ot", v: number | null) =>
    setWorkers((ws) => ws.map((w) => (w.id !== wid ? w : { ...w, days: w.days.map((d) => (d.day === day ? { ...d, [key]: v, reviewConfirmed: false } : d)) })));
  const confirm = (wid: string, day: number, checked: boolean) => setWorkers(ws => ws.map(w => w.id !== wid ? w : { ...w, days: w.days.map(d => d.day === day ? { ...d, reviewConfirmed: checked } : d) }));
  const editMonth = (month: string) => {
    setDetails(current => ({ ...current, month }));
    setWorkers(current => current.map(worker => ({ ...worker, month, monthIssue: undefined })));
  };

  async function read() {
    if (reading.current || !files.length) return;
    reading.current = true;
    setProgress({ done: 0, total: 0 }); setFailed([]);
    try {
      await clearPendingTimeCardJobs();
      setSavedPages(0);
      const r = await readCards(files, (done, total) => setProgress({ done, total }), details.month);
      setFailed(r.failed);
      if (!r.workers.length) { toast.error("No time cards could be read"); return; }
      workers.forEach((w) => URL.revokeObjectURL(w.preview));
      setWorkers(r.workers);
      setDetails((d) => ({ ...d, site: d.site || r.site, month: r.month || d.month }));
      if (r.failed.length) toast.error(`${r.failed.length} page(s) could not be read`);
      else toast.success(`${r.workers.length} Work Record Card(s) found`);
      go(1);
    } catch (e) { toast.error(e instanceof Error ? e.message : "Could not read the cards"); }
    finally { reading.current = false; setProgress(null); }
  }

  function restart() { if (reading.current) return; void clearPendingTimeCardJobs(); setSavedPages(0); workers.forEach((w) => URL.revokeObjectURL(w.preview)); setWorkers([]); setFiles([]); setFailed([]); setDetails(emptyDetails()); setStep(0); setReached(0); }

  async function retryMissing() {
    if (reading.current) return;
    reading.current = true;
    setProgress({ done: 0, total: 0 });
    try {
      const result = await recoverCards((done, total) => setProgress({ done, total }));
      setFailed(result.failed);
      setWorkers(existing => {
        const merged = new Map(existing.map(worker => [worker.id, worker]));
        for (const worker of result.workers) {
          if (merged.has(worker.id)) URL.revokeObjectURL(worker.preview);
          else merged.set(worker.id, worker);
        }
        return [...merged.values()];
      });
      if (result.workers.length && step === 0) {
        setDetails(d => ({ ...d, site: result.site || d.site, month: result.month || d.month }));
        setStep(1); setReached(1);
      }
      setSavedPages(result.workers.length ? 0 : result.failed.length);
      if (result.failed.length) toast.error(`${result.failed.length} page(s) still need attention`);
      else toast.success("All saved pages recovered");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Could not recover missing pages"); }
    finally { reading.current = false; setProgress(null); }
  }

  async function downloadTemplate() {
    try {
      const buf = await loadClaimTemplate();
      const url = URL.createObjectURL(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
      const a = document.createElement("a"); a.href = url; a.download = template; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch (e) { toast.error(e instanceof Error ? e.message : "Could not download the template"); }
  }

  return (
    <AppShell>
    <div className="claim-demo rounded-[10px] p-4 md:p-6">
      <div className="mb-2 flex justify-end">
        <div className="flex">
          <Button variant="outline" className="rounded-r-none" onClick={() => fileRef.current?.click()}>Change template</Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="outline" size="icon" className="rounded-l-none border-l-0" aria-label="Template options"><ChevronDown className="h-4 w-4" /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel className="font-normal"><div className="text-xs text-muted-foreground">Currently using</div><div className="text-sm">{template}</div></DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => void downloadTemplate()}>Download template</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <input ref={fileRef} type="file" accept=".xlsx" className="hidden" onChange={async (e) => {
            const f = e.target.files?.[0]; e.target.value = "";
            if (!f) return;
            try { const saved = await saveClaimTemplate(f); setTemplate(saved?.original_name ?? f.name); toast.success(`Template changed to ${f.name}`); }
            catch (err) { toast.error(err instanceof Error ? err.message : "Could not change the template"); }
          }} />
        </div>
      </div>
      <h1 className="text-2xl font-semibold">Timecard to ClaimSheet</h1>
      <p className="mb-4 text-sm text-muted-foreground">Upload scanned work record cards, check the hours, and get the monthly claim sheet.</p>

      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        {STEPS.map((s, i) => {
          const done = i < step, active = i === step, disabled = i > reached || progress !== null;
          return (
            <button key={s} type="button" disabled={disabled} onClick={() => go(i)}
              className={`flex items-center gap-3 rounded-[10px] border bg-card p-3 text-left disabled:opacity-50 ${active ? "border-2 border-primary" : ""}`}>
              <span className={`flex h-7 w-7 items-center justify-center rounded-full text-sm font-semibold ${done ? "bg-success text-success-foreground" : active ? "bg-primary text-primary-foreground" : "bg-muted"}`}>
                {done ? <Check className="h-4 w-4" /> : i + 1}
              </span>
              <span className="text-sm font-medium">{s}</span>
            </button>
          );
        })}
      </div>

      <div className="rounded-[10px] border bg-card p-4 md:p-5">
        {step === 0 && progress === null && savedPages > 0 && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b pb-4">
            <span className="text-sm text-muted-foreground">Previous scan · {savedPages} saved page(s)</span>
            <Button variant="outline" onClick={() => void retryMissing()}><RotateCcw className="mr-2 h-4 w-4" />Resume previous scan</Button>
          </div>
        )}
        {step > 0 && <UnreadPages failed={failed} readCount={workers.length} progress={progress} onRetry={() => void retryMissing()} />}
        {step === 0 && <StepUpload files={files} setFiles={setFiles} details={details} setDetails={setDetails} progress={progress} failed={failed} onRead={() => void read()} />}
        {step === 1 && <StepReview workers={workers} year={y} month={m} onEdit={edit} onConfirm={confirm} onBack={() => setStep(0)} onNext={() => go(2)} />}
        {step === 2 && <StepClaim workers={workers} details={details} year={y} month={m} onMonthChange={editMonth} onBack={() => setStep(1)} onNext={() => go(3)} />}
        {step === 3 && <StepExport workers={workers} details={details} onBack={() => setStep(2)} onRestart={restart} />}
      </div>
    </div>
    </AppShell>
  );
}
