import { describe, expect, it } from "bun:test";
import { claimBatchMonth, claimMonth, claimMonthFromFileName, flagUncertainClaimMonths, monthlyClaimFolder, scanBelongsToMonth, singleCardMonth, uploadFolder } from "./monthly-claim-storage";

describe("monthly claim storage", () => {
  it("keeps scans in the scans prefix and every generated workbook under its claim month", () => {
    expect(monthlyClaimFolder("2026-11", "time-cards")).toBe("time-cards/2026-11");
    expect(monthlyClaimFolder("2026-11", "claim-sheets")).toBe("claims/2026-11/claim-sheets");
    expect(monthlyClaimFolder("2026-11", "summaries")).toBe("claims/2026-11/summaries");
    expect(monthlyClaimFolder("2026-11", "salary-sheets")).toBe("claims/2026-11/salary-sheets");
  });
  it("isolates the next month's files and reads encoded source references", () => {
    expect(monthlyClaimFolder("2026-12", "claim-sheets")).toBe("claims/2026-12/claim-sheets");
    expect(scanBelongsToMonth("/api/public/r2-file?key=time-cards%2F2026-11%2Fcard.pdf", "2026-11")).toBe(true);
    expect(scanBelongsToMonth("time-cards/2026-11/card.pdf", "2026-12")).toBe(false);
  });
  it("rejects invalid months and nested arbitrary upload paths", () => {
    for (const value of ["2026-00", "2026-13", "2026-1", "../2026-11"]) expect(() => claimMonth(value)).toThrow();
    for (const value of ["claims/2026-11/../salary-sheets", "documents/private", "claims/2026-13/summaries"]) expect(() => uploadFolder(value)).toThrow();
    expect(uploadFolder("claims/2026-11/summaries")).toBe("claims/2026-11/summaries");
    expect(uploadFolder("documents")).toBe("documents");
  });
  it("does not relabel next-month time cards as the current batch month", () => {
    expect(singleCardMonth(["2026-11", "2026-11"])).toBe("2026-11");
    expect(() => singleCardMonth(["2026-11", "2026-12"])).toThrow("different claim months");
  });
  it("reads November 2026 from split-page filenames without guessing a month", () => {
    expect(claimMonthFromFileName("ADF_WATERPROOF_-_TIME_CARDS_NOV_2026-page-1.pdf")).toBe("2026-11");
    expect(claimMonthFromFileName("time-cards-2026-11-page-1.pdf")).toBe("2026-11");
    expect(claimMonthFromFileName("page-1.pdf")).toBeNull();
  });
  it("flags the PC-121 year outlier without changing its OCR reading", () => {
    const workers = [
      { fileName: "CARDS_NOV_2026-page-1.pdf", month: "2020-11" },
      { fileName: "CARDS_NOV_2026-page-2.pdf", month: "2026-11" },
      { fileName: "CARDS_NOV_2026-page-3.pdf", month: "2026-11" },
      { fileName: "CARDS_NOV_2026-page-4.pdf", month: "2026-11" },
      { fileName: "CARDS_NOV_2026-page-5.pdf", month: "2026-11" },
    ];
    const flagged = flagUncertainClaimMonths(workers);
    expect(flagged[0]?.month).toBe("2020-11");
    expect(flagged[0]?.monthIssue).toContain("edit Claim Month");
    expect(flagged.slice(1).every(worker => !worker.monthIssue)).toBe(true);
  });
  it("keeps November written in the year box and its provisional year for manual editing", () => {
    const flagged = flagUncertainClaimMonths([
      { fileName: "CARDS_NOV_2026-page-1.pdf", month: "2011-11" },
      { fileName: "CARDS_NOV_2026-page-2.pdf", month: "2026-11" },
    ]);
    expect(flagged[0]?.month).toBe("2011-11");
    expect(flagged[0]?.monthIssue).toContain("OCR read 2011-11");
  });
  it("uses two other cards only as warning evidence and never changes the calendar month", () => {
    const flagged = flagUncertainClaimMonths([
      { fileName: "one.pdf", month: "2020-11" },
      { fileName: "two.pdf", month: "2026-11" },
      { fileName: "three.pdf", month: "2026-11" },
    ]);
    expect(flagged[0]?.month).toBe("2020-11");
    expect(flagged[0]?.monthIssue).toContain("other cards");
    const mixed = flagUncertainClaimMonths([
      { fileName: "one.pdf", month: "2026-12" },
      { fileName: "two.pdf", month: "2026-11" },
      { fileName: "three.pdf", month: "2026-11" },
    ]);
    expect(mixed[0]?.month).toBe("2026-12");
    expect(mixed[0]?.monthIssue).toBeUndefined();
    expect(() => singleCardMonth(mixed.map(worker => worker.month ?? ""))).toThrow("different claim months");
  });
  it("uses the first OCR year for review without silently correcting it, but rejects true mixed months", () => {
    expect(claimBatchMonth(["2020-11", "2026-11", "2026-11"])).toBe("2020-11");
    expect(() => claimBatchMonth(["2026-11", "2026-12"])).toThrow("different claim months");
  });
  it("does not flag a single historical card without supporting evidence", () => {
    const [historical] = flagUncertainClaimMonths([{ fileName: "old-card.pdf", month: "2020-11" }]);
    expect(historical?.month).toBe("2020-11");
    expect(historical?.monthIssue).toBeUndefined();
  });
});
