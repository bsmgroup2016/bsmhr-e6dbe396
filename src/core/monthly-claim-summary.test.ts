import { describe, expect, it } from "bun:test";
import { companyClaimSummaries } from "./company-claim-summary";
import type { ClaimSheet, Company } from "@/lib/types";

const companies: Company[] = [{ id: "bsm", name: "BSM", code: "BSM" } as Company];
function card(id: string, month: string, project: string, worker: string, g = 8): ClaimSheet {
  return { id, reference: id, companyId: "bsm", employeeId: worker, periodStart: `${month}-01`, periodEnd: `${month}-28`, totalDays: 1, totalNormalHours: g, totalOtHours: 2,
    snapshot: [{ date: `${month}-02`, projectId: project, projectName: project, employeeCode: worker, workerName: worker, normalHours: g, otHours: 2, status: "Present" }] };
}
describe("full-month claim summaries", () => {
  it("rolls up 200 saved time cards across 50 projects and excludes the next month", () => {
    const cards = Array.from({ length: 200 }, (_, i) => card(`card-${i}`, "2026-11", `project-${Math.floor(i / 4)}`, `B-${i}`));
    cards.push(card("next-month", "2026-12", "project-new", "B-NEW"));
    const summary = companyClaimSummaries(cards, [], companies, "2026-11")[0];
    expect(summary?.workers.length).toBe(200);
    expect(summary?.projects.length).toBe(50);
    expect(summary?.projects.reduce((n, p) => n + p.normalHours, 0)).toBe(1600);
    expect(summary?.projects.reduce((n, p) => n + p.otHours, 0)).toBe(400);
    expect(companyClaimSummaries(cards, [], companies, "2026-12")[0]?.workers.length).toBe(1);
  });
  it("retains different projects for the same worker across batches", () => {
    const summary = companyClaimSummaries([card("a", "2026-11", "p1", "B-1"), card("b", "2026-11", "p2", "B-1")], [], companies, "2026-11")[0];
    expect(summary?.workers.length).toBe(1);
    expect(summary?.workers[0]?.projects.length).toBe(2);
    expect(summary?.sheets.length).toBe(2);
  });
  it("does not double count the same saved worker/project/date", () => {
    const summary = companyClaimSummaries([card("a", "2026-11", "p1", "B-1"), card("b", "2026-11", "p1", "B-1")], [], companies, "2026-11")[0];
    expect(summary?.projects[0]?.normalHours).toBe(8);
    expect(summary?.sheets.length).toBe(1);
  });
  it("blocks conflicting repeated claims instead of silently changing monthly hours", () => {
    expect(() => companyClaimSummaries([card("a", "2026-11", "p1", "B-1"), card("b", "2026-11", "p1", "B-1", 6)], [], companies, "2026-11")).toThrow("Conflicting saved claims");
  });
});