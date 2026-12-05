import { expect, test } from "bun:test";
import { rowMatches, problemCount, pendingDateReviews, assertClaimMonthResolved, assertReviewedHours } from "./helpers";
import type { DayEntry, Worker } from "./types";

const day: DayEntry = { day: 16, status: "work", inTime: "07:00", outTime: "20:00", g: 8, ot: 4 };
test("nine-hour duty includes lunch and 07:00–20:00 is 8 normal plus 4 OT", () => {
  expect(rowMatches(day)).toBe(true);
  expect(rowMatches({ ...day, g: 9, ot: 3 })).toBe(false);
});
test("missing or invalid worked times never show a successful match", () => {
  for (const changed of [{ inTime: null }, { outTime: "24:00" }, { outTime: "06:00" }, { g: null }]) expect(rowMatches({ ...day, ...changed })).toBe(false);
});
test("short shifts use the same duty rule without an invented lunch deduction", () => {
  expect(rowMatches({ ...day, outTime: "11:00", g: 4, ot: 0 })).toBe(true);
});
test("OCR evidence remains a problem even if arithmetic happens to match", () => {
  const worker: Worker = { id: "fixture", name: "Fixture", code: "B-999", category: "", address: "", flags: [], days: [{ ...day, ocrIssue: "Uncertain OCR: out_time" }], site: "", preview: "", isPdf: false, fileName: "fixture.pdf" };
  expect(problemCount(worker)).toBe(1);
  expect(problemCount({ ...worker, days: [day] })).toBe(0);
  expect(() => assertReviewedHours([worker])).toThrow("Verify each flagged date");
  expect(() => assertReviewedHours([{ ...worker, days: [{ ...worker.days[0], ...day, ocrIssue: "Uncertain OCR: out_time", reviewConfirmed: true }] }])).not.toThrow();
  expect(() => assertReviewedHours([{ ...worker, days: [{ ...day, g: -1, reviewConfirmed: true }] }])).toThrow("valid normal and OT hours");
  expect(() => assertReviewedHours([{ ...worker, days: [{ ...day, g: 0, ot: 0, reviewConfirmed: true }] }])).toThrow("cannot have zero hours");
});
test("month confusion stays editable for preview and blocks generation until manually edited", () => {
  const worker: Worker = { id: "fixture", name: "Fixture", code: "PC-121", category: "", address: "", flags: [], days: [day], site: "", preview: "", isPdf: false, fileName: "CARDS_NOV_2026-page-1.pdf", month: "2011-11", monthIssue: "OCR read 2011-11; filename indicates 2026-11" };
  expect(problemCount(worker)).toBe(1);
  expect(() => assertReviewedHours([worker])).not.toThrow();
  expect(() => assertClaimMonthResolved([worker])).toThrow("Edit the red Claim Month field");
  const edited = { ...worker, month: "2026-11", monthIssue: undefined };
  expect(problemCount(edited)).toBe(0);
  expect(() => assertClaimMonthResolved([edited])).not.toThrow();
});
test("confirming one card never blocks that date again or silently approves other cards", () => {
  const first: Worker = { id: "kawser", name: "Kawser", code: "V-584", category: "", address: "", flags: [], days: [{ ...day, day: 21, ocrIssue: "Uncertain OCR", reviewConfirmed: true }], site: "", preview: "", isPdf: false, fileName: "one.pdf" };
  const second: Worker = { ...first, id: "apon", name: "Apon", days: [{ ...day, day: 18, ocrIssue: "Uncertain OCR" }, { ...day, day: 5, ocrIssue: "Uncertain OCR" }] };
  expect(pendingDateReviews([first, second])).toEqual([{ workerId: "apon", name: "Apon", days: [5, 18] }]);
  expect(() => assertReviewedHours([first])).not.toThrow();
  expect(() => assertReviewedHours([first, second])).toThrow("Apon — dates 5, 18");
  const verified = { ...second, days: second.days.map(d => ({ ...d, reviewConfirmed: true })) };
  expect(pendingDateReviews([first, verified])).toEqual([]);
  expect(() => assertReviewedHours([first, verified])).not.toThrow();
  const edited = { ...first, days: first.days.map(d => ({ ...d, ot: 7, reviewConfirmed: false })) };
  expect(pendingDateReviews([edited])).toEqual([{ workerId: "kawser", name: "Kawser", days: [21] }]);
});