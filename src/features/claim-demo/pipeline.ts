import { createClaimWorkbook, claimWorkbookBlob, downloadClaimBlob } from "@/lib/combined-claim-export";
import { groupTimeCardRows, splitTimeCardFile } from "@/core/time-card-batch";
import { countedCardHours } from "@/core/time-card-settlement";
import { matchCardWorker, uniqueCardMatch } from "@/core/time-card-matching";
import { uploadToR2, fetchR2Blob } from "@/lib/r2";
import { storedObjectKey, claimMonth, singleCardMonth, claimBatchMonth, flagUncertainClaimMonths } from "@/core/monthly-claim-storage";
import { ensureMonthlyScan, saveMonthlyWorkbook } from "@/lib/monthly-claim-files";
import { checkClaimWorkbook } from "@/lib/claim-sheet-check";
import { extractTimeCardData, pendingTimeCardJobs, type TimeCardExtractRow } from "@/lib/ocr";
import { buildClaimSheetFromCard, deleteClaimSheet, getClaimSheets, getClients, getCompanies, getCurrentCompany, getEmployees, getProjects, getSites, saveGeneratedClaims, upsertAttendance } from "@/lib/store";
import type { TimeCard, TimeCardEntry } from "@/lib/types";
import type { DayEntry, FieldFlag, Worker } from "./types";
import { assertClaimMonthResolved, assertReviewedHours } from "./helpers";
import { loadBrowserPdf } from "@/lib/browser-pdf";
import { isModuleLoadError } from "@/core/module-load";

const tidyCode = (code: string) => { const m = /^\s*([A-Za-z](?:[\s.]*[A-Za-z])?)[\s.\-]*(\d+)\s*$/.exec(code); return m ? `${m[1].replace(/[\s.]/g, "").toUpperCase()}-${m[2]}` : code.trim(); };
const split = (gw: number, ot: number) => (ot === 0 && gw > 8 ? { g: 8, ot: gw - 8 } : { g: gw, ot });
export const daysInMonth = (ym: string) => { const [y, m] = ym.split("-").map(Number); return new Date(Date.UTC(y, m, 0)).getUTCDate(); };

function toDays(month: string, entries: TimeCardEntry[]): DayEntry[] {
  return Array.from({ length: daysInMonth(month) }, (_, i) => {
    const day = i + 1;
    const e = entries.find((x) => Number(x.date.slice(8, 10)) === day);
    if (!e) return { day, status: "none", inTime: null, outTime: null, g: null, ot: null };
    if (/\bOFF\b/i.test(e.remarks ?? "") && !e.normalHours && !e.otHours) return { day, status: "off", inTime: null, outTime: null, g: null, ot: null };
    const c = countedCardHours(e);
    const h = split(c.normalHours, c.otHours);
    const uncertain = (e.confidence ?? 1) < 0.8 || /Uncertain OCR/i.test(e.remarks ?? "");
    return { day, status: "work", inTime: e.checkIn ?? null, outTime: e.checkOut ?? null, g: h.g, ot: h.ot,
      ...(uncertain ? { ocrIssue: e.remarks || "Uncertain OCR — verify this date against the original card" } : {}) };
  });
}

/** PDFs are drawn to an image so the preview never depends on the browser's PDF viewer. */
export async function previewUrl(page: File): Promise<string> {
  if (page.type !== "application/pdf") return URL.createObjectURL(page);
  try {
    const task = await loadBrowserPdf(await page.arrayBuffer());
    try {
      const pdf = await task.promise;
      const p = await pdf.getPage(1);
      const vp = p.getViewport({ scale: 3 });
      const c = document.createElement("canvas");
      c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
      const context = c.getContext("2d");
      if (!context) throw new Error("Card display unavailable");
      await p.render({ canvasContext: context, viewport: vp, canvas: c }).promise;
      const b = await new Promise<Blob>((resolve, reject) => c.toBlob(blob => blob ? resolve(blob) : reject(new Error("Could not display card")), "image/png"));
      c.width = 0; c.height = 0;
      return URL.createObjectURL(b);
    } finally { await task.destroy(); }
  } catch (error) { if (isModuleLoadError(error)) throw error; throw new Error("Could not display all layers of the original card. Resume the saved scan to retry its preview."); }
}

const READ_CONCURRENCY = 3;

export type ReadResult = { workers: Worker[]; failed: string[]; month: string; site: string };

function workersFromRows(rows: TimeCardExtractRow[], preview: string, fileName: string): Worker[] {
  const groups = groupTimeCardRows(rows);
  if (!groups.length) throw new Error("no dates could be read");
  return groups.map(g => {
    const entries = [...g.entries].sort((a, b) => a.date.localeCompare(b.date)) as TimeCardEntry[];
    const first = entries[0];
    if (!first) throw new Error("no dates could be read");
    const flags: FieldFlag[] = [];
    const name = (g.identity.workerName ?? "").replace(/\s*\(\s*[0-9A-Z]{1,4}\s*\)\s*$/i, "").trim();
    if (!name) flags.push({ field: "name", reason: "could not read" });
    if (!g.identity.employeeCode) flags.push({ field: "code", reason: "could not read" });
    const low = entries.filter(e => (e.confidence ?? 1) < 0.6).length;
    if (low) flags.push({ field: "name", reason: `${low} day(s) read with low confidence` });
    const month = singleCardMonth(entries.map(entry => entry.date.slice(0, 7)));
    return { id: crypto.randomUUID(), name, code: tidyCode(g.identity.employeeCode ?? ""), category: (g.entries.find(e => (e as { occupation?: string }).occupation) as { occupation?: string } | undefined)?.occupation ?? "", address: "", flags, days: toDays(month, entries), site: g.identity.siteName ?? "", preview, isPdf: false, fileName, month };
  });
}
async function attachMonthlySources(workers: Worker[], ref: string, fileName: string) {
  const refs = new Map<string, string>();
  for (const worker of workers) {
    if (!worker.month) throw new Error("Could not identify this card's claim month");
    let source = refs.get(worker.month);
    if (!source) { source = await ensureMonthlyScan(ref, fileName, worker.month); refs.set(worker.month, source); }
    worker.sourceRef = source;
    // Reloading a recovered source must update the same claims, not create another batch.
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${storedObjectKey(ref)}|${worker.code}|${worker.name}|${worker.month}`)));
    const hex = Array.from(digest.slice(0, 16), byte => byte.toString(16).padStart(2, "0")).join("");
    worker.id = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
  }
  return workers;
}
function finishRead(workers: Worker[], failed: string[]): ReadResult {
  const months = workers.map(w => (w as Worker & { month?: string }).month).filter((v): v is string => !!v);
  const month = workers.find(worker => worker.monthIssue)?.month ?? claimBatchMonth(months);
  const sites = workers.map(w => w.site.trim()).filter(Boolean);
  const most = (xs: string[]) => [...xs].sort((a, b) => xs.filter(x => x === b).length - xs.filter(x => x === a).length)[0] ?? "";
  const site = most(sites);
  for (const w of workers) if (!w.site.trim()) w.site = site;
  return { workers: workers.sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true })), failed, month, site };
}

type PendingWorker = { worker: Worker; ref: string; fileName: string };

/** Flag supporting month/year disagreements before choosing monthly folders and stable card ids. */
async function completeRead(pending: PendingWorker[], failed: string[]): Promise<ReadResult> {
  const workers = flagUncertainClaimMonths(pending.map(item => item.worker));
  const groups = new Map<string, PendingWorker[]>();
  for (const item of pending) {
    const key = `${item.ref}\n${item.fileName}`;
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  for (const group of groups.values()) {
    const first = group[0];
    if (first) await attachMonthlySources(group.map(item => item.worker), first.ref, first.fileName);
  }
  return finishRead(workers, failed);
}

/** Reopening the same tab reads existing owner-scoped jobs, never reuploads or reruns AI. */
export async function recoverCards(onProgress: (done: number, total: number) => void): Promise<ReadResult> {
  const jobs = await pendingTimeCardJobs(), pending: PendingWorker[] = [], failed: string[] = [];
  if (jobs.length) onProgress(0, jobs.length);
  let done = 0;
  for (let offset = 0; offset < jobs.length; offset += READ_CONCURRENCY) {
    await Promise.all(jobs.slice(offset, offset + READ_CONCURRENCY).map(async job => {
      try {
        let ocr = await extractTimeCardData(job.ref, job.fileName);
        // Same retry as fresh uploads, so reopening the page never drops a busy card.
        if (!ocr.ok) { await new Promise(r => setTimeout(r, 3000)); ocr = await extractTimeCardData(job.ref, job.fileName); }
        if (!ocr.ok) throw new Error(ocr.reason);
        const blob = await fetchR2Blob(job.ref);
        const preview = await previewUrl(new File([blob], job.fileName, { type: blob.type }));
        for (const worker of workersFromRows(ocr.data, preview, job.fileName)) pending.push({ worker, ref: job.ref, fileName: job.fileName });
      } catch (error) { failed.push(`${job.fileName}: ${error instanceof Error ? error.message : "could not recover"}`); }
      onProgress(++done, jobs.length);
    }));
  }
  return completeRead(pending, failed);
}

/** Splits PDFs per page, stores each page, reads it with OCR and returns one Worker per card. */
export async function readCards(files: File[], onProgress: (done: number, total: number) => void, selectedMonth: string): Promise<ReadResult> {
  claimMonth(selectedMonth);
  const pages: File[] = [];
  const failed: string[] = [];
  for (const f of files) { try { pages.push(...(await splitTimeCardFile(f))); } catch (e) { failed.push(`${f.name}: ${e instanceof Error ? e.message : "could not open"}`); } }
  onProgress(0, pages.length);
  const pending: PendingWorker[] = [];
  let i = 0;
  const retryLater: { page: File; preview: Promise<string>; url?: string; error: string }[] = [];
  // Pages are independent; verification order within each card remains unchanged.
  // A busy reader or network blip must not lose a card in large batches: each page gets
  // a short retry now and one more calm, one-at-a-time pass after the whole batch.
  const attempt = async (page: File, preview: Promise<string>, url?: string) => {
    // The source stays available for recovery; the monthly copy uses the card's actual OCR month.
    const ref = url ?? (await uploadToR2(page, "time-cards")).url;
    try {
      const ocr = await extractTimeCardData(ref, page.name);
      if (!ocr.ok) throw new Error(ocr.reason);
      for (const worker of workersFromRows(ocr.data, await preview, page.name)) pending.push({ worker, ref, fileName: page.name });
    } catch (e) { throw Object.assign(e instanceof Error ? e : new Error("could not be read"), { ref }); }
  };
  const readPage = async (page: File) => {
    const preview = previewUrl(page);
    // Rendering may fail before OCR finishes; retain that error for the named page
    // failure without an unhandled promise or a misleading incomplete image.
    void preview.catch(() => {});
    let url: string | undefined;
    for (let tries = 0; tries < 2; tries++) {
      try { await attempt(page, preview, url); onProgress(++i, pages.length); return; }
      catch (e) {
        url = (e as { ref?: string }).ref ?? url;
        if (tries === 1) retryLater.push({ page, preview, url, error: e instanceof Error ? e.message : "could not be read" });
        else await new Promise(r => setTimeout(r, 3000));
      }
    }
  };
  const queue = [...pages];
  await Promise.all(Array.from({ length: Math.min(READ_CONCURRENCY, queue.length) }, async () => {
    for (let page = queue.shift(); page; page = queue.shift()) await readPage(page);
  }));
  for (const item of retryLater) {
    try { await attempt(item.page, item.preview, item.url); }
    catch (e) { failed.push(`${item.page.name}: ${e instanceof Error ? e.message : item.error}`); }
    onProgress(++i, pages.length);
  }
  return completeRead(pending, failed);
}

function toTimeCard(w: Worker, month: string, site: string): TimeCard {
  const employees = getEmployees();
  const siteId = uniqueCardMatch(getSites(), site, (s) => [s.name, s.code]) || undefined;
  const entries: TimeCardEntry[] = w.days.filter((d) => d.status === "work" && ((d.g ?? 0) + (d.ot ?? 0)) > 0).map((d) => ({
    date: `${month}-${String(d.day).padStart(2, "0")}`, workerName: w.name, employeeCode: w.code, siteName: site, siteId,
    checkIn: d.inTime ?? undefined, checkOut: d.outTime ?? undefined, normalHours: d.g ?? 0, otHours: d.ot ?? 0, resolution: "Accepted", reviewApproved: true,
    ...(d.ocrIssue ? { remarks: `${d.ocrIssue} · Manually verified against source` } : {}),
  }));
  return { id: w.id, employeeId: matchCardWorker(employees, { workerName: w.name, employeeCode: w.code }), periodStart: `${month}-01`, periodEnd: `${month}-${daysInMonth(month)}`, fileName: w.fileName, status: "Draft", entries };
}

function drafts(workers: Worker[], month: string, site: string, allowMonthIssue = false) {
  assertReviewedHours(workers);
  if (!allowMonthIssue) assertClaimMonthResolved(workers);
  const employees = getEmployees();
  const companyId = getCurrentCompany();
  return workers.map((w) => toTimeCard(w, month, site)).map((card) => {
    const snapshot = buildClaimSheetFromCard(card);
    const emp = employees.find((e) => e.id === card.employeeId);
    return { id: card.id, employeeId: card.employeeId || undefined, companyId: emp?.companyId ?? (companyId || undefined), periodStart: card.periodStart, periodEnd: card.periodEnd, totalDays: snapshot.length, totalNormalHours: snapshot.reduce((n, r) => n + r.normalHours, 0), totalOtHours: snapshot.reduce((n, r) => n + r.otHours, 0), snapshot };
  }).filter((d) => d.snapshot.length);
}

/** Fills the user's saved blank template (Template manager) only; never builds its own layout. */
export async function buildWorkbook(workers: Worker[], month: string, site: string, client = "", allowMonthIssue = false) {
  const list = drafts(workers, month, site, allowMonthIssue);
  if (!list.length) throw new Error("No worked hours to claim");
  return createClaimWorkbook(list as never, getEmployees(), getCompanies(), month, { projects: getProjects(), sites: getSites(), clients: getClients(), clientName: client });
}

export async function downloadExcel(workers: Worker[], month: string, site: string, client = "") {
  const workbook = await buildWorkbook(workers, month, site, client);
  await saveToRecords(workers, month, site, client, workbook);
  await downloadWorkbook(workbook, month);
}

export async function downloadWorkbook(workbook: Awaited<ReturnType<typeof buildWorkbook>>, month: string) {
  downloadClaimBlob(await claimWorkbookBlob(workbook), `claim_sheet_${month}.xlsx`);
}

/** Builds the exact workbook that would be downloaded and checks it cell by cell against the reviewed hours. */
export async function checkClaimExcel(workers: Worker[], month: string, site: string, client = "") {
  const workbook = await buildWorkbook(workers, month, site, client);
  const result = checkClaimWorkbook(workbook, {
    sheets: drafts(workers, month, site) as never,
    employees: getEmployees(),
    month,
    site,
    knownSites: getSites().flatMap((s) => [s.name, s.code]).filter(Boolean),
  });
  return { workbook, result };
}

/** Saves claims to HR records, safely replacing earlier claims and syncing confirmed entries to Attendance. */
export async function saveToRecords(workers: Worker[], month: string, site: string, client = "", workbook?: Awaited<ReturnType<typeof buildWorkbook>>) {
  claimMonth(month);
  const list = drafts(workers, month, site);
  if (!list.length) throw new Error("No worked hours to claim");
  const scans = new Map<string, string>();
  for (const worker of workers) {
    if (worker.sourceRef) {
      const ref = await ensureMonthlyScan(worker.sourceRef, worker.fileName, month);
      worker.sourceRef = ref;
      scans.set(worker.id, storedObjectKey(ref));
    }
  }
  const file = await saveMonthlyWorkbook(await claimWorkbookBlob(workbook ?? await buildWorkbook(workers, month, site, client)), month, "claim-sheets", `CLAIM SHEET - ${month} - ${site || "PROJECT"}.xlsx`);

  // 1. Save new generated claims first (await save so we don't delete on failure)
  const saved = await saveGeneratedClaims(list.map(({ id, ...c }) => ({ ...c, sourceCardId: id, snapshot: c.snapshot.map(row => ({ ...row, claimFileKey: file.key, ...(scans.has(id) ? { scanFileKey: scans.get(id) } : {}) })) })));

  // 2. A re-scan replaces the same worker's earlier claim for the same month and project/site.
  // Other projects for this worker must remain available to the month roll-up.
  const codeOf = (snap: { employeeCode?: string; workerName?: string }[]) =>
    (snap.find((r) => r.employeeCode)?.employeeCode || snap.find((r) => r.workerName)?.workerName || "").trim().toUpperCase();
  const placeOf = (snap: { projectId?: string; siteId?: string; site?: string; projectName?: string }[]) => {
    const r = snap.find((x) => x.projectId || x.siteId || x.site || x.projectName);
    return (r?.projectId || r?.siteId || r?.site || r?.projectName || "").trim().toUpperCase();
  };
  const keys = new Set(list.map((d) => `${codeOf(d.snapshot)}|${placeOf(d.snapshot)}`).filter((k) => !k.startsWith("|")));
  const savedIds = new Set(saved.map((c) => c.id));
  for (const old of getClaimSheets()) {
    const code = codeOf(old.snapshot);
    // A blank code must never match: it would delete unrelated claims.
    if (code && old.periodStart.startsWith(month) && !savedIds.has(old.id) && keys.has(`${code}|${placeOf(old.snapshot)}`)) deleteClaimSheet(old.id);
  }

  // 3. Sync confirmed daily hours into Attendance table
  const cards = workers.map((w) => toTimeCard(w, month, site));
  for (const card of cards) {
    if (!card.employeeId) continue;
    for (const entry of card.entries) {
      if ((entry.normalHours || 0) + (entry.otHours || 0) > 0) {
        upsertAttendance({
          employeeId: card.employeeId,
          date: entry.date,
          siteId: entry.siteId,
          status: "Present",
          checkIn: entry.checkIn,
          checkOut: entry.checkOut,
          hoursWorked: entry.normalHours ?? 0,
          overtimeHours: entry.otHours ?? 0,
          notes: `TimeCard Claim (${entry.siteName || site})`,
        });
      }
    }
  }

  return list.length;
}
