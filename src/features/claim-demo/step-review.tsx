import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { Worker, FieldFlag } from "./types";
import { isSunday, needsDayReview, pendingDateReviews, rowMatches, surname, weekday, workerTotals } from "./helpers";
import { DevNote } from "./shared";
import { CardPreview } from "./card-preview";

const FIELDS: { key: FieldFlag["field"]; label: string; prop: keyof Worker }[] = [
  { key: "name", label: "Staff Name", prop: "name" },
  { key: "code", label: "Staff Code (ID Card No)", prop: "code" },
  { key: "category", label: "Category (Occupation)", prop: "category" },
  { key: "address", label: "Address", prop: "address" },
];


export function StepReview({ workers, year, month, onEdit, onConfirm, onBack, onNext }: {
  workers: Worker[]; year: number; month: number;
  onEdit: (wid: string, day: number, key: "g" | "ot", v: number | null) => void;
  onConfirm: (wid: string, day: number, checked: boolean) => void;
  onBack: () => void; onNext: () => void;
}) {
  const [selected, setSelected] = useState(workers[0]?.id ?? "");
  const pending = pendingDateReviews(workers);
  const pendingCount = pending.reduce((total, item) => total + item.days.length, 0);
  function openPending(workerId: string) {
    setSelected(workerId);
    requestAnimationFrame(() => document.getElementById("claim-review-pending")?.scrollIntoView({ block: "start", behavior: "instant" }));
  }
  return (
    <div>
      <div id="claim-review-pending" className="mb-4 border-b pb-3" role="status">
        {pendingCount ? <><p className="text-sm font-medium text-warning">{pendingCount} date(s) still need verification across {pending.length} card(s)</p><div className="mt-2 flex flex-wrap gap-2">{pending.map(item => <Button key={item.workerId} variant="outline" size="sm" className="h-auto min-h-8 whitespace-normal text-left" onClick={() => openPending(item.workerId)}>{item.name} · Dates {item.days.join(", ")}</Button>)}</div></> : <p className="text-sm font-medium text-success">All flagged dates verified. Ready for the claim sheet.</p>}
      </div>
      <Tabs value={workers.some(worker => worker.id === selected) ? selected : workers[0]?.id ?? ""} onValueChange={setSelected}>
        <TabsList className="h-auto flex-wrap">
          {workers.map((w) => {
            const p = w.days.filter(needsDayReview).length;
            return (
              <TabsTrigger key={w.id} value={w.id} className="gap-2">
                {surname(w.name) || w.code || "Card"}
                <span className={`rounded-full px-1.5 text-xs ${p ? "bg-warning/20 text-warning" : "bg-success/15 text-success"}`}>{p ? `${p} dates` : "✓"}</span>
                {w.monthIssue && <span className="text-xs text-destructive">Month</span>}
              </TabsTrigger>
            );
          })}
        </TabsList>
        {workers.map((w) => {
          const t = workerTotals(w);
          return (
            <TabsContent key={w.id} value={w.id}>
              {w.monthIssue && (
                <div className="mb-4 rounded-[10px] border border-destructive bg-destructive/10 p-3 text-sm text-destructive" role="alert">
                  <span className="font-medium">Month needs review: </span>{w.monthIssue}
                </div>
              )}
              <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
                <CardPreview url={w.preview} name={w.name || w.code} isPdf={w.isPdf} />
                <div className="min-w-0 space-y-3">
                  <div className="flex flex-wrap gap-2 text-xs">
                    {["Qty → In", "Site No. → Out", "Amount '8+3' → G-Hrs + OT"].map((p) => (
                      <span key={p} className="rounded-full bg-[var(--claim-pill)] px-2 py-0.5 text-[var(--claim-pill-ink)]">{p}</span>
                    ))}
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {FIELDS.map((f) => {
                      const flag = w.flags.find((x) => x.field === f.key);
                      return (
                        <div key={f.key} className="space-y-1">
                          <div className="text-xs text-muted-foreground">{f.label}{flag && <span className="ml-1 text-warning">check: {flag.reason}</span>}</div>
                          <Input readOnly value={String(w[f.prop])} className={flag ? "border-warning ring-1 ring-warning" : ""} />
                        </div>
                      );
                    })}
                  </div>
                  {w.days.some(d => d.status === "work" && (d.ocrIssue || !rowMatches(d))) && <ul className="space-y-2 text-xs" aria-label="OCR date warnings">{w.days.filter(d => d.status === "work" && (d.ocrIssue || !rowMatches(d))).map(d => <li key={d.day} className={`space-y-1 ${d.reviewConfirmed ? "text-success" : "text-warning"}`}><span>Day {d.day}: {d.reviewConfirmed ? "Verified against original" : d.ocrIssue || "Hours do not match / incomplete times"}</span>{d.reviewConfirmed && <span className="block text-muted-foreground">Original reading concern: {d.ocrIssue || "Hours do not match / incomplete times"}</span>}<label className="flex items-center gap-2"><Checkbox checked={!!d.reviewConfirmed} onCheckedChange={v => onConfirm(w.id, d.day, v === true)} aria-label={`Verified original day ${d.day}`} />Verified against original</label></li>)}</ul>}
                  <div className="max-h-[380px] overflow-auto rounded-[10px] border">
                    <table className="w-full text-sm">
                      <thead className="sticky top-0 z-10 bg-muted">
                        <tr>{["Date", "Day", "In", "Out", "G-Hrs", "OT", "Check"].map((h) => <th key={h} className="px-2 py-1.5 text-left font-medium">{h}</th>)}</tr>
                      </thead>
                      <tbody className="font-mono">
                        {w.days.map((d) => {
                          const sun = isSunday(year, month, d.day);
                          const ok = rowMatches(d);
                          const bg = d.status !== "work" ? "bg-muted text-muted-foreground" : needsDayReview(d) ? "bg-[var(--claim-bad)]" : sun ? "bg-[var(--claim-sun)]" : "";
                          return (
                            <tr key={d.day} className={`border-t ${bg}`}>
                              <td className="px-2 py-1">{d.day}</td>
                              <td className="px-2 py-1 font-sans">{weekday(year, month, d.day)}</td>
                              {d.status === "work" ? (
                                <>
                                  <td className="px-2 py-1">{d.inTime}</td>
                                  <td className="px-2 py-1">{d.outTime}</td>
                                  {(["g", "ot"] as const).map((k) => (
                                    <td key={k} className="px-1 py-0.5">
                                      <Input type="number" step="0.5" value={d[k] ?? ""} aria-label={`${k} day ${d.day}`}
                                        onChange={(e) => onEdit(w.id, d.day, k, e.target.value === "" ? null : Number(e.target.value))}
                                        className="h-7 w-16 px-1 font-mono" />
                                    </td>
                                  ))}
                                  <td className="px-2 py-1 font-sans">
                                    {d.reviewConfirmed ? <span className="text-xs text-success">✓ Verified</span> : d.ocrIssue ? <span className="block min-w-32 max-w-60 text-xs text-warning">{d.ocrIssue}</span> : ok ? <span className="text-success">✓</span> : <span className="text-xs text-warning">Hours do not match / incomplete times</span>}
                                  </td>
                                </>
                              ) : (
                                <td colSpan={5} className="px-2 py-1 font-sans italic">{d.status === "off" ? "OFF" : d.status === "crossed" ? "Crossed out (not on site)" : "Not worked"}</td>
                              )}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1"><i className="h-3 w-3 rounded-sm bg-[var(--claim-sun)]" /> Sunday</span>
                    <span className="flex items-center gap-1"><i className="h-3 w-3 rounded-sm bg-muted border" /> OFF or crossed</span>
                    <span className="flex items-center gap-1"><i className="h-3 w-3 rounded-sm bg-[var(--claim-bad)]" /> mismatch</span>
                  </div>
                  <div className="font-mono text-sm font-medium">{w.name}: {t.days} days · G-Hrs {t.g} · OT {t.ot} · total {t.total} hrs</div>
                </div>
              </div>
            </TabsContent>
          );
        })}
      </Tabs>
      <div className="mt-4 flex flex-wrap justify-between gap-2"><Button variant="outline" onClick={onBack}>Back</Button><Button onClick={() => { const first = pending[0]; if (first) openPending(first.workerId); else onNext(); }}>{pendingCount ? `Review remaining dates (${pendingCount}) →` : "Looks good, show claim sheet →"}</Button></div>
      <DevNote>
        <p>Each row is checked with <code>rowMatches()</code>: Out − In − 1h break must equal G + OT.</p>
        <p>Edits update the worker in page state; tab chips and totals re-derive from it.</p>
      </DevNote>
    </div>
  );
}
