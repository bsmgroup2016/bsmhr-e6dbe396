import type { ReactNode } from "react";
import { Link, linkOptions } from "@tanstack/react-router";
import {
  ArrowUpRight, Building2, Clock, ShieldAlert, BadgeCheck, Wallet, FileCheck2, BookUser, HardHat,
} from "lucide-react";
import { R2Image } from "@/components/r2-image";
import { companyOverview, orderedCompanies } from "@/core/company-overview";
import { getCompanies, getEmployees, getCertifications, getPayroll, getAssignments, getAttendance, getLeaveRequests } from "@/lib/store";
import { dailyContext } from "@/lib/availability";
import { activeAssignedEmployeeIds, workforceBands } from "@/lib/availability";
import type { Company } from "@/lib/types";
import { companySlug } from "@/lib/company-slug";

type OverviewEntity = Pick<Company, "id" | "name" | "code" | "legalName"> & { logoUrl?: string };

export function CompanyOverviewCards({
  includeGroup = true,
  actions,
}: {
  includeGroup?: boolean;
  actions?: (company: OverviewEntity) => ReactNode;
}) {
  const companies = orderedCompanies(getCompanies());
  const assignedIds = activeAssignedEmployeeIds(getAssignments());
  const entities: OverviewEntity[] = [
    ...(includeGroup ? [{ id: "group", name: "BSM Group", code: "BSM", legalName: "BSM Group" } satisfies OverviewEntity] : []),
    ...companies,
  ];
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {entities.map((company) => (
        <CompanyOverviewCard
          key={company.id}
          company={company}
          companyCount={companies.length}
          assignedIds={assignedIds}
          actions={actions}
        />
      ))}
    </div>
  );
}

function CompanyOverviewCard({
  company,
  companyCount,
  assignedIds,
  actions,
}: {
  company: OverviewEntity;
  companyCount: number;
  assignedIds: Set<string>;
  actions?: (company: OverviewEntity) => ReactNode;
}) {
  const group = company.id === "group";
  const brand = ({
    BSM: "company-card-bsm",
    VRL: "company-card-vrl",
    PLUTO: "company-card-pluto",
    PLT: "company-card-pluto",
  } as Record<string, string>)[company.code.toUpperCase()];
  const colored = group || Boolean(brand);
  const data = companyOverview(getEmployees(), getCertifications(), getPayroll(), group ? undefined : company.id);
  const bands = workforceBands(data.workers, assignedIds, dailyContext(getAttendance(), getLeaveRequests()));
  // Every row links to the page that lists it. The group card carries no company, so its
  // targets show all companies; a company card carries its own id.
  const cid = group ? undefined : company.id;

  const cardClass = `group relative min-w-0 overflow-hidden rounded-lg border p-5 shadow-card transition-shadow hover:shadow-elegant focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
    group ? "border-primary bg-gradient-primary text-primary-foreground" : brand || "border-border bg-card text-card-foreground"
  }`;

  const header = (
    <div className="flex items-start justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        <div className={`flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-md text-xs font-bold ${
          company.logoUrl ? "bg-card" : colored ? "bg-white/15" : "bg-primary/10 text-primary"
        }`}>
          <R2Image
            src={company.logoUrl}
            alt={`${company.name} logo`}
            className="h-full w-full object-contain"
            fallback={group ? <Building2 className="size-4" /> : <span>{company.code}</span>}
          />
        </div>
        <div className="min-w-0">
          <p className="line-clamp-2 text-sm font-semibold">{company.legalName || company.name}</p>
          <p className={`truncate text-[11px] ${colored ? "opacity-75" : "text-muted-foreground"}`}>
            {group ? `All ${companyCount} companies` : `P-File prefix ${company.code}`}
          </p>
        </div>
      </div>
      <ArrowUpRight className="size-4 shrink-0 opacity-40 transition-opacity group-hover:opacity-80" />
    </div>
  );

  const rowLink = "rounded px-2 py-1 underline-offset-4 transition hover:brightness-95 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

  const body = (
    <>
      <div className="mt-4 space-y-1 text-[11px] font-bold uppercase tracking-wide">
        <Link
          to="/workforce"
          search={{ company: cid }}
          className={`flex items-center justify-between worker-band-live ${rowLink}`}
        >
          <span>No of Live Worker</span>
          <span className="text-sm tabular-nums">{bands.live}</span>
        </Link>
        <Link
          to="/workforce"
          search={{ deployed: true, company: cid }}
          className={`flex items-center justify-between worker-band-working ${rowLink}`}
        >
          <span>No of Worker Working</span>
          <span className="text-sm tabular-nums">{bands.working}</span>
        </Link>
        <Link
          to="/workforce"
          search={{ available: true, company: cid }}
          className={`flex items-center justify-between worker-band-available ${rowLink}`}
        >
          <span>Available Worker</span>
          <span className="text-sm tabular-nums">{bands.available}</span>
        </Link>
      </div>

      <div className={`mt-4 space-y-3 border-t pt-4 text-xs ${colored ? "border-current/20" : "border-border"}`}>
        <Link to="/onboarding" search={{ company: cid ?? "all" }} className={`flex items-center gap-2 ${rowLink}`}>
          <FileCheck2 className={`size-4 shrink-0 ${colored ? "opacity-75" : "text-success"}`} />
          <span className="flex-1">New approved IPA</span>
          <span className="text-base font-bold tabular-nums">{data.newIpa.length}</span>
        </Link>
        <Link to="/onboarding" search={{ company: cid ?? "all" }} className={`flex items-center gap-2 ${rowLink}`}>
          <Clock className={`size-4 shrink-0 ${colored ? "opacity-75" : "text-warning-text"}`} />
          <span className="flex-1">Waiting for issuance</span>
          <span className="text-base font-bold tabular-nums">{data.waiting.length}</span>
        </Link>
        <Link
          to="/compliance"
          search={{ company: cid ?? "all", category: "Work Pass" }}
          className={`flex items-center gap-2 ${rowLink}`}
        >
          <ShieldAlert className={`size-4 shrink-0 ${colored ? "opacity-75" : "text-destructive"}`} />
          <span className="flex-1">Work Permit expiring</span>
          <span className="text-base font-bold tabular-nums">{data.permits.length}</span>
        </Link>
        <Link
          to="/compliance"
          search={{ company: cid ?? "all", category: "Safety" }}
          className={`flex items-center gap-2 ${rowLink}`}
        >
          <BadgeCheck className={`size-4 shrink-0 ${colored ? "opacity-75" : "text-info"}`} />
          <span className="flex-1">CSOC expiring</span>
          <span className="text-base font-bold tabular-nums">{data.csoc.length}</span>
        </Link>
        <Link
          to="/compliance"
          search={{ company: cid ?? "all", category: "Passport" }}
          className={`flex items-center gap-2 ${rowLink}`}
        >
          <BookUser className={`size-4 shrink-0 ${colored ? "opacity-75" : "text-warning-text"}`} />
          <span className="flex-1">Passport expiring</span>
          <span className="text-base font-bold tabular-nums">{data.passports.length}</span>
        </Link>
        <Link to="/training" search={{ company: cid ?? "all" }} className={`flex items-center gap-2 ${rowLink}`}>
          <HardHat className={`size-4 shrink-0 ${colored ? "opacity-75" : "text-info"}`} />
          <span className="flex-1">CoreTrade expiring</span>
          <span className="text-base font-bold tabular-nums">{data.coretrade.length}</span>
        </Link>
        <Link
          to="/payroll"
          search={{ company: cid ?? "all" }}
          className={`flex items-center gap-2 border-t pt-3 ${rowLink} ${colored ? "border-current/20" : "border-border"}`}
        >
          <Wallet className="size-4 shrink-0 opacity-75" />
          <span className="flex-1">Annual wages</span>
          <span className="break-all text-base font-bold tabular-nums">${Math.round(data.annualWages).toLocaleString("en-SG")}</span>
        </Link>
      </div>

      <p className={`mt-3 break-words text-[11px] ${colored ? "opacity-70" : "text-muted-foreground"}`}>
        Expiries: next 60 days · Wages: {data.year} YTD
      </p>
    </>
  );

  return (
    <div className={cardClass}>
      <Link
        to="/companies/$id"
        params={{ id: group ? company.id : companySlug(company) }}
        aria-label={`Open ${company.legalName || company.name} dashboard`}
        className="block rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {header}
      </Link>
      {body}
      {actions && (
        <div className={`mt-4 flex flex-wrap gap-2 border-t pt-4 ${colored ? "border-current/20" : "border-border"}`}>
          {actions(company)}
        </div>
      )}
    </div>
  );
}
