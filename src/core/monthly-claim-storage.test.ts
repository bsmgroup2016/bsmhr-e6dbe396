import { describe, expect, it } from "bun:test";
import { claimMonth, monthlyClaimFolder, scanBelongsToMonth, singleCardMonth, uploadFolder } from "./monthly-claim-storage";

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
});