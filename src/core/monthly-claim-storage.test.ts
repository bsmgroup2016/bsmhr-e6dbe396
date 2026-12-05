import { describe, expect, it } from "bun:test";
import { claimMonth, claimMonthFromFileName, monthlyClaimFolder, reconcileClaimYears, scanBelongsToMonth, singleCardMonth, uploadFolder } from "./monthly-claim-storage";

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
  it("corrects the PC-121 2020 outlier to November 2026 but requires confirmation", () => {
    const workers = [
      { fileName: "CARDS_NOV_2026-page-1.pdf", month: "2020-11" },
      { fileName: "CARDS_NOV_2026-page-2.pdf", month: "2026-11" },
      { fileName: "CARDS_NOV_2026-page-3.pdf", month: "2026-11" },
      { fileName: "CARDS_NOV_2026-page-4.pdf", month: "2026-11" },
      { fileName: "CARDS_NOV_2026-page-5.pdf", month: "2026-11" },
    ];
    const corrected = reconcileClaimYears(workers);
    expect(corrected.map(worker => worker.month)).toEqual(Array(5).fill("2026-11"));
    expect(corrected[0]?.monthIssue).toBeTruthy();
    expect(corrected[0]?.monthConfirmed).toBe(false);
    expect(corrected.slice(1).every(worker => !worker.monthIssue)).toBe(true);
    expect(() => singleCardMonth(corrected.map(worker => worker.month ?? ""))).not.toThrow();
  });
  it("recovers November written in the year box without silently accepting its provisional year", () => {
    const corrected = reconcileClaimYears([
      { fileName: "CARDS_NOV_2026-page-1.pdf", month: "2011-11" },
      { fileName: "CARDS_NOV_2026-page-2.pdf", month: "2026-11" },
    ]);
    expect(corrected[0]?.month).toBe("2026-11");
    expect(corrected[0]?.monthIssue).toContain("OCR read 2011-11");
    expect(corrected[0]?.monthConfirmed).toBe(false);
  });
  it("uses two other cards for a year-only outlier but never changes the calendar month", () => {
    const corrected = reconcileClaimYears([
      { fileName: "one.pdf", month: "2020-11" },
      { fileName: "two.pdf", month: "2026-11" },
      { fileName: "three.pdf", month: "2026-11" },
    ]);
    expect(corrected[0]?.month).toBe("2026-11");
    const mixed = reconcileClaimYears([
      { fileName: "one.pdf", month: "2026-12" },
      { fileName: "two.pdf", month: "2026-11" },
      { fileName: "three.pdf", month: "2026-11" },
    ]);
    expect(mixed[0]?.month).toBe("2026-12");
    expect(mixed[0]?.monthIssue).toBeUndefined();
    expect(() => singleCardMonth(mixed.map(worker => worker.month ?? ""))).toThrow("different claim months");
  });
  it("does not rewrite a single historical card without supporting evidence", () => {
    const [historical] = reconcileClaimYears([{ fileName: "old-card.pdf", month: "2020-11" }]);
    expect(historical?.month).toBe("2020-11");
    expect(historical?.monthIssue).toBeUndefined();
  });
});