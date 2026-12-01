import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { AlertTriangle, ArrowRight, Building2, CheckCircle2, Download, FileSpreadsheet, Layers, Loader2, Search, Sparkles, Wallet, X } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/app-shell";
import { ClaimSalaryAiReview } from "@/components/claim-salary-ai-review";
import { MonthlyClaimFilesDialog } from "@/components/monthly-claim-files-dialog";
import { saveMonthlyWorkbook } from "@/lib/monthly-claim-files";
import { claimSalaryReviewSnapshot } from "@/core/claim-salary-review";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { EmptyState } from "@/components/ui/empty-state";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { companyClaimSummaries, NO_COMPANY, type CompanyClaimSummary } from "@/core/company-claim-summary";
import { createAllCompanyClaimWorkbook, createCompanyClaimWorkbook } from "@/lib/company-claim-export";
import { claimWorkbookBlob, downloadClaimBlob } from "@/lib/combined-claim-export";
import { claimCompanyCards, claimSalaryRows, eligibleClaimSummaries } from "@/core/claim-workflow";
import {
  ALL,
  claimFilterCompanyOptions,
  claimSalaryStatuses,
  emptyClaimFilter,
  filterClaimSummaries,
  filterSalaryRows,
  isClaimFilterActive,
  type ClaimFilter,
} from "@/core/claim-filters";
import { spreadsheetBlob } from "@/lib/xlsx";
import { buildExcelAiWorkbook } from "@/lib/excel-ai-workbook";
import { fetchExcelAiPlan } from "@/lib/excel-ai";
import { ensureStoreCollections, invalidateStoreTable, getClaimSheets, getClients, getCompanies, getEmployees, getPayroll, getProjects, getSites, subscribe } from "@/lib/store";

export const Route = createFileRoute("/_authenticated/claim-workflow")({
  head: () => ({
    meta: [
      { title: "Salary sheet generator — BSM HR" },
      { name: "description", content: "Company claim summaries, all-company combined claim workbook and monthly salary sheet." },
      { property: "og:title", content: "Claim & salary workflow — BSM HR" },
      { property: "og:description", content: "Company summaries, combined claims and salary sheets for each claim month." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ClaimWorkflowPage,
});

const lastMonth = () => { const d = new Date(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - 1); return d.toISOString().slice(0, 7); };
const hours = (n: number) => n.toLocaleString("en-SG", { maximumFractionDigits: 2 });

function ClaimWorkflowPage() {
  const [month, setMonth] = useState(lastMonth);
  const [busy, setBusy] = useState<string | null>(null);
  const [step, setStep] = useState(0);
  const [revision, setRevision] = useState(0);
  const [filter, setFilter] = useState<ClaimFilter>(emptyClaimFilter);
  useEffect(() => subscribe(() => setRevision(n => n + 1)), []);

  const { summaries, error } = useMemo(() => {
    try {
      return { summaries: companyClaimSummaries(getClaimSheets(), getEmployees(), getCompanies(), month, { projects: getProjects(), sites: getSites(), clients: getClients() }), error: null };
    } catch (e) {
      return { summaries: [] as CompanyClaimSummary[], error: e instanceof Error ? e.message : "Could not read the claims" };
    }
  }, [month, revision]);

  const companies = getCompanies();
  const companyOptions = claimFilterCompanyOptions(summaries, companies);
  const filterCompanyLabel = filter.company === ALL ? null : companyOptions.find(o => o.value === filter.company)?.label ?? null;
  const hasFilters = isClaimFilterActive(filter);
  const clearFilters = () => setFilter(emptyClaimFilter());

  // Every table and every Excel download reads these filtered sets, so the file matches the screen.
  const visibleSummaries = filterClaimSummaries(summaries, filter);
  const companyCards = filterClaimSummaries(claimCompanyCards(summaries, companies), filter);
  const eligible = eligibleClaimSummaries(visibleSummaries);
  const allSalaryRows = claimSalaryRows(summaries, getEmployees(), getPayroll(), month);
  const salaryRows = filterSalaryRows(allSalaryRows, filter, filterCompanyLabel);
  const statusOptions = claimSalaryStatuses(allSalaryRows);
  const scopeName = filterCompanyLabel ? filterCompanyLabel.toUpperCase() : "ALL COMPANIES";
  const incompleteSalary = salaryRows.filter(row => row["Net pay (SGD)"] === null);
  const totalNormal = eligible.reduce((n, s) => n + s.projects.reduce((v, p) => v + p.normalHours, 0), 0);
  const totalOt = eligible.reduce((n, s) => n + s.projects.reduce((v, p) => v + p.otHours, 0), 0);

  async function generateMonth(kind: "summary" | "salary") {
    setBusy(`monthly-${kind}`);
    const selectedMonth = month;
    try {
      for (const table of ["claim_sheets", "employees", "companies", "payroll_entries", "projects", "sites", "clients"]) invalidateStoreTable(table);
      await ensureStoreCollections(["claimSheets", "employees", "companies", "payroll", "projects", "sites", "clients"]);
      const lookups = { projects: getProjects(), sites: getSites(), clients: getClients() };
      const fullMonth = companyClaimSummaries(getClaimSheets(), getEmployees(), getCompanies(), selectedMonth, lookups);
      if (!fullMonth.length) throw new Error("No saved claims for this month. Generate and save claim sheets first.");
      if (fullMonth.some(summary => summary.companyId === NO_COMPANY)) throw new Error("Assign a company to every saved claim before generating the full-month summary.");
      const rows = claimSalaryRows(fullMonth, getEmployees(), getPayroll(), selectedMonth);
      if (kind === "salary" && (!rows.length || rows.some(row => row["Net pay (SGD)"] === null))) throw new Error("Prepare one payroll entry for every claimed worker before generating the monthly salary sheet.");
      const summaryWorkbook = await createAllCompanyClaimWorkbook(fullMonth, getEmployees(), getCompanies(), selectedMonth, lookups);
      const summaryBlob = await claimWorkbookBlob(summaryWorkbook);
      const summaryName = `MONTHLY CLAIM SUMMARY - ${selectedMonth}.xlsx`;
      await saveMonthlyWorkbook(summaryBlob, selectedMonth, "summaries", summaryName);
      if (kind === "salary") {
        const name = `MONTHLY SALARY SHEET - ${selectedMonth}.xlsx`;
        const blob = await spreadsheetBlob([{ name: "SALARY SHEET", rows }]);
        await saveMonthlyWorkbook(blob, selectedMonth, "salary-sheets", name);
        downloadClaimBlob(blob, name);
      } else downloadClaimBlob(summaryBlob, summaryName);
      toast.success(`${kind === "salary" ? "Monthly salary sheet" : "Full-month claim summary"} saved for ${selectedMonth}`);
    } catch (reason) { toast.error(reason instanceof Error ? reason.message : "Could not generate the monthly file"); }
    finally { setBusy(null); }
  }

  async function downloadAll() {
    setBusy("combined");
    try {
      const workbook = await createAllCompanyClaimWorkbook(eligible, getEmployees(), getCompanies(), month, { projects: getProjects(), sites: getSites(), clients: getClients() });
      const blob = await claimWorkbookBlob(workbook);
      const name = `${scopeName} COMBINED CLAIM${hasFilters ? " - FILTERED" : ""} - ${month}.xlsx`;
      await saveMonthlyWorkbook(blob, month, "summaries", name);
      downloadClaimBlob(blob, name);
      toast.success("Combined claim sheet downloaded");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not build the combined claim sheet");
    } finally { setBusy(null); }
  }

  async function downloadSalary() {
    setBusy("salary");
    try {
      const name = `SALARY SHEET - ${month}${filterCompanyLabel ? ` - ${filterCompanyLabel}` : ""}${hasFilters ? " - FILTERED" : ""}.xlsx`;
      const blob = await spreadsheetBlob([{ name: "SALARY SHEET", rows: salaryRows }]);
      await saveMonthlyWorkbook(blob, month, "salary-sheets", name);
      downloadClaimBlob(blob, name);
      toast.success("Salary sheet downloaded");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not build the salary sheet");
    } finally { setBusy(null); }
  }

  async function downloadAiAnalysis() {
    setBusy("ai-excel");
    try {
      const { plan, source } = await fetchExcelAiPlan(month, salaryRows.map(r => ({ Company: r.Company, "P-File": r["P-File number"], Name: r.Name, G: r["G hours"], OT: r["OT hours"], Net: r["Net pay (SGD)"], Status: r.Status })));
      const workbook = await buildExcelAiWorkbook(eligible, salaryRows, plan, month);
      downloadClaimBlob(new Blob([await workbook.xlsx.writeBuffer()], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), `${scopeName} AI ANALYSIS - ${month}.xlsx`);
      toast.success(source ? `AI analysis Excel downloaded · planned by ${source}` : "Analysis Excel downloaded with the standard layout (Excel AI not available)");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not build the analysis Excel");
    } finally { setBusy(null); }
  }

  async function download(summary: CompanyClaimSummary) {
    setBusy(summary.companyId);
    try {
      const workbook = await createCompanyClaimWorkbook(summary, getEmployees(), getCompanies(), month, { projects: getProjects(), sites: getSites(), clients: getClients() });
      const blob = await claimWorkbookBlob(workbook);
      const name = `${summary.companyCode || summary.companyName} CLAIM SUMMARY${hasFilters ? " - FILTERED" : ""} - ${month}.xlsx`;
      await saveMonthlyWorkbook(blob, month, "summaries", name);
      downloadClaimBlob(blob, name);
      toast.success(`${summary.companyName}: Excel downloaded`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not build the Excel");
    } finally {
      setBusy(null);
    }
  }

  const noClaims = summaries.length === 0;
  const noMatches = hasFilters && (step === 2 ? salaryRows.length === 0 : eligible.length === 0);
  const totalWorkers = eligible.reduce((n, s) => n + s.workers.length, 0);
  const salaryReady = allSalaryRows.filter(r => r["Net pay (SGD)"] !== null).length;
  const stepMeta = [
    { icon: FileSpreadsheet, title: "Claim summary", hint: "From saved claim sheets", stat: noClaims ? "No claims yet" : `${eligible.length} companies · ${totalWorkers} workers` },
    { icon: Layers, title: "Combined claim", hint: "All companies in one file", stat: noClaims ? "Waiting for claims" : `${hours(totalNormal)} G · ${hours(totalOt)} OT hrs` },
    { icon: Wallet, title: "Salary sheet", hint: "From the claim summary", stat: allSalaryRows.length ? `${salaryReady} of ${allSalaryRows.length} ready` : "Waiting for summary" },
  ];

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl space-y-5 p-4 md:p-6">
        <header className="grid gap-3 sm:flex sm:items-end sm:justify-between">
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold">Salary sheet generator</h1>
            <p className="text-sm text-muted-foreground">Claim sheets → Claim summary → Salary sheet, one month at a time.</p>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <div className="space-y-1">
              <Label htmlFor="claim-month" className="text-xs text-muted-foreground">Claim month</Label>
              <Input id="claim-month" type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} className="h-10 w-44 font-medium" />
            </div>
            <MonthlyClaimFilesDialog key={month} month={month} />
          </div>
        </header>

        <section className="rounded-xl border border-primary/25 bg-primary/5 p-4">
          <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
            <div className="min-w-0">
              <h2 className="flex items-center gap-2 font-semibold"><Sparkles className="h-4 w-4 text-primary" /> Quick generate for {month}</h2>
              <p className="text-sm text-muted-foreground">One click builds the full month from every saved claim sheet and saves the file in this month's folder.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button disabled={busy !== null} onClick={() => void generateMonth("summary")}>{busy === "monthly-summary" ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileSpreadsheet className="h-4 w-4" />}1. Generate claim summary</Button>
              <Button variant="outline" disabled={busy !== null} onClick={() => void generateMonth("salary")}>{busy === "monthly-salary" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wallet className="h-4 w-4" />}2. Generate salary sheet</Button>
            </div>
          </div>
        </section>

        <ol className="grid gap-2 sm:grid-cols-3" aria-label="Steps">
          {stepMeta.map((m, i) => {
            const Icon = m.icon;
            const active = step === i;
            return (
              <li key={m.title}>
                <button type="button" onClick={() => setStep(i)} aria-current={active ? "step" : undefined}
                  className={`grid w-full grid-cols-[auto_minmax(0,1fr)] items-center gap-3 rounded-xl border p-3 text-left transition-colors ${active ? "border-primary bg-primary/10 ring-1 ring-primary" : "bg-card hover:bg-muted/50"}`}>
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${active ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>{i < step ? <CheckCircle2 className="h-4 w-4" /> : i + 1}</span>
                  <span className="min-w-0">
                    <span className="flex items-center gap-1.5 font-medium"><Icon className="h-4 w-4 shrink-0 text-muted-foreground" /><span className="truncate">{m.title}</span></span>
                    <span className="block truncate text-xs text-muted-foreground">{m.hint}</span>
                    <span className="block truncate text-xs font-medium">{m.stat}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>

        <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-card p-2">
          <div className="relative min-w-[200px] flex-1">
            <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input id="claim-search" type="search" aria-label="Search" placeholder="Search worker, P-File, project, site or client…" value={filter.search} onChange={(e) => setFilter(f => ({ ...f, search: e.target.value }))} className="border-0 pl-9 shadow-none" />
          </div>
          <Select value={filter.company} onValueChange={(v) => setFilter(f => ({ ...f, company: v }))}>
            <SelectTrigger id="claim-company" aria-label="Filter by company" className="w-48">
              <Building2 className="mr-1 h-4 w-4 shrink-0 text-muted-foreground" />
              <SelectValue placeholder="Company" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All companies</SelectItem>
              {companyOptions.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
            </SelectContent>
          </Select>
          {step === 2 && (
            <Select value={filter.status} onValueChange={(v) => setFilter(f => ({ ...f, status: v }))}>
              <SelectTrigger id="claim-status" aria-label="Filter by payroll status" className="w-44"><SelectValue placeholder="Status" /></SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>All status</SelectItem>
                {statusOptions.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
              </SelectContent>
            </Select>
          )}
          {hasFilters && <Button variant="ghost" size="sm" onClick={clearFilters}><X className="mr-1 h-4 w-4" /> Clear</Button>}
        </div>
        {hasFilters && <p className="-mt-3 text-xs text-muted-foreground">{eligible.length} of {summaries.length} companies match{step === 2 ? ` · ${salaryRows.length} of ${allSalaryRows.length} salary rows` : ""}. Downloads contain only what you see.</p>}

        {error && <div className="rounded-xl border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">{error}</div>}

        {!error && noClaims && (
          <EmptyState title={`No saved claims for ${month}`} description="Scan time cards and save claim sheets in Timecard to ClaimSheet, or pick another month above." />
        )}

        {!error && !noClaims && noMatches && (
          <EmptyState title="Nothing matches these filters" description="Try another name, P-File, project or client, or clear the filters." action={{ label: "Clear filters", onClick: clearFilters }} />
        )}

        {step === 0 && !error && !noClaims && !noMatches && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
              <Stat label="Companies" value={String(companyCards.filter(s => s.companyId !== NO_COMPANY).length)} />
              <Stat label="Workers" value={String(totalWorkers)} />
              <Stat label="G hours" value={hours(totalNormal)} />
              <Stat label="OT hours" value={hours(totalOt)} />
            </div>
            {companyCards.map((s) => {
              const normal = s.projects.reduce((n, p) => n + p.normalHours, 0);
              const ot = s.projects.reduce((n, p) => n + p.otHours, 0);
              const unassigned = s.projects.filter((p) => p.key.startsWith("UNASSIGNED|"));
              return (
                <section key={s.companyId} className="space-y-3 rounded-xl border bg-card p-4">
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                    <div className="min-w-0">
                      <h2 className="truncate text-base font-semibold">{s.companyName}</h2>
                      <p className="text-sm text-muted-foreground">{s.projects.length} project / site · {s.workers.length} workers · {hours(normal)} G · {hours(ot)} OT hrs</p>
                    </div>
                    <Button size="sm" variant="outline" onClick={() => void download(s)} disabled={busy !== null || s.companyId === NO_COMPANY || s.sheets.length === 0}>
                      {busy === s.companyId ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Excel
                    </Button>
                  </div>
                  {s.companyId === NO_COMPANY && <Warning text="These claims have no company. Set the company on the worker (or the claim) so they go into the right company's file." />}
                  {unassigned.length > 0 && <Warning text={`${unassigned.length} group(s) have no project linked. Link the site to a project in Projects & Sites so it is tracked by project.`} />}
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader><TableRow><TableHead>Project / site</TableHead><TableHead>Client</TableHead><TableHead className="text-right">Workers</TableHead><TableHead className="text-right">G hrs</TableHead><TableHead className="text-right">OT hrs</TableHead></TableRow></TableHeader>
                      <TableBody>
                        {s.projects.length === 0 && <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground">{hasFilters ? "No rows match the filters" : `No saved claims for ${month}`}</TableCell></TableRow>}
                        {s.projects.map((p) => (
                          <TableRow key={p.key}><TableCell>{p.label}</TableCell><TableCell>{p.clientName || "—"}</TableCell><TableCell className="text-right">{p.workers}</TableCell><TableCell className="text-right">{hours(p.normalHours)}</TableCell><TableCell className="text-right">{hours(p.otHours)}</TableCell></TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </section>
              );
            })}
          </div>
        )}

        {step === 1 && !error && !noMatches && eligible.length > 0 && (
          <section className="space-y-4 rounded-xl border bg-card p-4">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
              <div className="min-w-0"><h2 className="text-base font-semibold">All companies combined{hasFilters ? " (filtered)" : ""}</h2><p className="text-sm text-muted-foreground">{eligible.length} companies · {hours(totalNormal)} G · {hours(totalOt)} OT hrs</p></div>
              <Button onClick={() => void downloadAll()} disabled={busy !== null}>{busy === "combined" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Download combined Excel</Button>
            </div>
            {summaries.some(s => s.companyId === NO_COMPANY) && <Warning text="Claims without a company are excluded. Assign their company in step 1." />}
            <div className="overflow-x-auto">
              <Table><TableHeader><TableRow><TableHead>Company</TableHead><TableHead className="text-right">Workers</TableHead><TableHead className="text-right">Projects / sites</TableHead><TableHead className="text-right">G hrs</TableHead><TableHead className="text-right">OT hrs</TableHead></TableRow></TableHeader>
                <TableBody>{eligible.map(s => <TableRow key={s.companyId}><TableCell className="font-medium">{s.companyName}</TableCell><TableCell className="text-right">{s.workers.length}</TableCell><TableCell className="text-right">{s.projects.length}</TableCell><TableCell className="text-right">{hours(s.projects.reduce((n, p) => n + p.normalHours, 0))}</TableCell><TableCell className="text-right">{hours(s.projects.reduce((n, p) => n + p.otHours, 0))}</TableCell></TableRow>)}</TableBody>
              </Table>
            </div>
          </section>
        )}

        {step === 2 && !error && !noMatches && salaryRows.length > 0 && (
          <section className="space-y-4 rounded-xl border bg-card p-4">
            <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-start">
              <div className="min-w-0"><h2 className="text-base font-semibold">Salary sheet{hasFilters ? " (filtered)" : ""}</h2><p className="text-sm text-muted-foreground">{salaryRows.length} workers · hours from the claim summary · pay from saved payroll</p></div>
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => void downloadSalary()} disabled={busy !== null || incompleteSalary.length > 0}>{busy === "salary" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Download salary Excel</Button>
                <Button variant="outline" onClick={() => void downloadAiAnalysis()} disabled={busy !== null}>{busy === "ai-excel" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />} AI analysis</Button>
              </div>
            </div>
            {incompleteSalary.length > 0 && <Warning text={`${incompleteSalary.length} worker(s) need a linked worker record and one payroll entry for ${month} before salary download.`} />}
            <div className="overflow-x-auto">
              <Table><TableHeader><TableRow><TableHead>Company</TableHead><TableHead>P-File</TableHead><TableHead>Worker</TableHead><TableHead className="text-right">G hrs</TableHead><TableHead className="text-right">OT hrs</TableHead><TableHead className="text-right">Net pay (SGD)</TableHead><TableHead>Status</TableHead></TableRow></TableHeader>
                <TableBody>{salaryRows.map((row, i) => <TableRow key={`${row.Company}-${row["P-File number"]}-${i}`} className={row["Net pay (SGD)"] === null ? "bg-warning/5" : undefined}><TableCell>{row.Company}</TableCell><TableCell>{row["P-File number"] || "—"}</TableCell><TableCell className="font-medium">{row.Name}</TableCell><TableCell className="text-right">{hours(row["G hours"])}</TableCell><TableCell className="text-right">{hours(row["OT hours"])}</TableCell><TableCell className="text-right">{row["Net pay (SGD)"] === null ? "—" : row["Net pay (SGD)"].toLocaleString("en-SG", { minimumFractionDigits: 2 })}</TableCell><TableCell>{row.Status}</TableCell></TableRow>)}</TableBody>
              </Table>
            </div>
          </section>
        )}

        {summaries.length > 0 && (
          <div className="flex items-center justify-between border-t pt-4">
            <Button variant="ghost" disabled={step === 0} onClick={() => setStep(n => n - 1)}>Back</Button>
            {step < 2 && <Button onClick={() => setStep(n => n + 1)}>Next: {stepMeta[step + 1].title} <ArrowRight className="h-4 w-4" /></Button>}
          </div>
        )}
        {!error && <ClaimSalaryAiReview snapshot={claimSalaryReviewSnapshot(month, visibleSummaries, salaryRows, step === 2 ? "salary" : "claim")} />}
      </div>
    </AppShell>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border bg-card p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-xl font-semibold tabular-nums">{value}</p>
    </div>
  );
}

function Warning({ text }: { text: string }) {
  return (
    <div className="flex items-start gap-2 rounded-[10px] border border-warning/40 bg-warning/5 p-3 text-sm">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" /> {text}
    </div>
  );
}
