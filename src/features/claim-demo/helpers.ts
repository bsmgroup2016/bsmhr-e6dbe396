import type { DayEntry, Worker } from "./types";
import { normalizeTime } from "@/core/time-card-consensus";
import { splitDutyHours } from "@/core/work-hours";

export const BREAK_HOURS = 1;
const toH = (t: string) => { const c = t.replace(/[^0-9]/g, "").padStart(4, "0"); return Number(c.slice(0, -2)) + Number(c.slice(-2)) / 60; };

/** True when Out − In − break equals G + OT (non-work rows always pass). */
export function rowMatches(d: DayEntry): boolean {
  if (d.status !== "work") return true;
  if (!d.inTime || !d.outTime || !normalizeTime(d.inTime) || !normalizeTime(d.outTime) || d.g === null || d.ot === null) return false;
  const span = toH(d.outTime) - toH(d.inTime);
  if (!Number.isFinite(span) || span <= 0) return false;
  const expected = splitDutyHours(span);
  return d.g === expected.normalHours && d.ot === expected.otHours;
}
export const mismatchCount = (w: Worker) => w.days.filter((d) => !rowMatches(d)).length;
export const needsDayReview = (d: DayEntry) => d.status === "work" && (!rowMatches(d) || !!d.ocrIssue) && !d.reviewConfirmed;
export const pendingDateReviews = (workers: Worker[]) => workers.flatMap(worker => {
  const days = worker.days.filter(needsDayReview).map(day => day.day).sort((a, b) => a - b);
  return days.length ? [{ workerId: worker.id, name: worker.name || worker.code || worker.fileName, days }] : [];
});
export const problemCount = (w: Worker) => w.days.filter(needsDayReview).length + w.flags.length + (w.monthIssue ? 1 : 0);
export function assertClaimMonthResolved(workers: Worker[]) {
  if (workers.some(w => w.monthIssue)) throw new Error("Edit the red Claim Month field on the claim sheet before generating, saving or downloading");
}
export function assertReviewedHours(workers: Worker[]) {
  const pending = pendingDateReviews(workers);
  if (pending.length) throw new Error(`Verify each flagged date against the original card before generating the claim sheet: ${pending.map(item => `${item.name} — dates ${item.days.join(", ")}`).join("; ")}`);
  if (workers.some(w => w.days.some(d => d.status === "work" && [d.g, d.ot].some(h => h === null || !Number.isFinite(h) || h < 0 || h > 24)))) throw new Error("Enter valid normal and OT hours for every worked date");
  if (workers.some(w => w.days.some(d => d.status === "work" && (d.g ?? 0) + (d.ot ?? 0) <= 0))) throw new Error("A worked date cannot have zero hours; verify the original before generating");
}

export function workerTotals(w: Worker) {
  const work = w.days.filter((d) => d.status === "work");
  const g = work.reduce((s, d) => s + (d.g ?? 0), 0);
  const ot = work.reduce((s, d) => s + (d.ot ?? 0), 0);
  return { days: work.filter((d) => d.g != null && d.g > 0).length, g, ot, total: g + ot };
}
export function batchTotals(ws: Worker[]) {
  return ws.reduce((a, w) => { const t = workerTotals(w); return { staff: a.staff + 1, g: a.g + t.g, ot: a.ot + t.ot, total: a.total + t.total }; }, { staff: 0, g: 0, ot: 0, total: 0 });
}
export const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const weekday = (y: number, m: number, d: number) => WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
export const isSunday = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d)).getUTCDay() === 0;
export const surname = (name: string) => name.split(" ").slice(-1)[0];
export const monthLabel = (ym: string) => { const [y, m] = ym.split("-").map(Number); return new Date(Date.UTC(y, m - 1, 1)).toLocaleString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }); };
export const monthShort = (ym: string) => { const [y, m] = ym.split("-").map(Number); return `${new Date(Date.UTC(y, m - 1, 1)).toLocaleString("en-GB", { month: "short", timeZone: "UTC" }).toUpperCase()} ${y}`; };

