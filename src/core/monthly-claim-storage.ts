export type MonthlyClaimKind = "time-cards" | "claim-sheets" | "summaries" | "salary-sheets";

export function claimMonth(value: string): string {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) throw new Error("Choose a valid claim month");
  return value;
}

export function singleCardMonth(months: string[]): string {
  const unique = [...new Set(months.map(claimMonth))];
  if (unique.length > 1) throw new Error("These cards cover different claim months. Review each month as a separate batch; the scanned files are already saved in their own month folders.");
  return unique[0] ?? "";
}

const MONTH_NAMES = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

/** A filename is supporting evidence only when it explicitly contains both month and year. */
export function claimMonthFromFileName(fileName: string): string | null {
  const named = new RegExp(`(?:^|[^A-Z0-9])((?:${MONTH_NAMES.join("|")})[A-Z]*)[\\s_.-]*(20\\d{2})(?=$|[^0-9])`, "i").exec(fileName);
  if (named) {
    const month = MONTH_NAMES.findIndex(name => named[1]?.toUpperCase().startsWith(name)) + 1;
    return `${named[2]}-${String(month).padStart(2, "0")}`;
  }
  const numeric = /(?:^|[^0-9])(20\d{2})[\s_.-](0[1-9]|1[0-2])(?=$|[^0-9])/.exec(fileName);
  return numeric ? `${numeric[1]}-${numeric[2]}` : null;
}

export interface ClaimYearCandidate {
  month?: string;
  fileName: string;
  monthIssue?: string;
  monthConfirmed?: boolean;
}

/**
 * Repair only an isolated wrong YEAR when the filename or at least two other
 * cards support the same calendar month/year. Real month differences remain
 * mixed-month errors. Every correction requires original-card confirmation.
 */
export function reconcileClaimYears<T extends ClaimYearCandidate>(workers: T[]): Array<T & Pick<ClaimYearCandidate, "monthIssue" | "monthConfirmed">> {
  const counts = new Map<string, number>();
  for (const worker of workers) if (worker.month) counts.set(worker.month, (counts.get(worker.month) ?? 0) + 1);
  for (const worker of workers) {
    const original = worker.month;
    if (!original) continue;
    const fileMonth = claimMonthFromFileName(worker.fileName);
    let correction: string | undefined;
    let evidence = "The filename";
    if (fileMonth && fileMonth.slice(5) === original.slice(5) && fileMonth !== original) {
      correction = fileMonth;
    } else {
      const supported = [...counts.entries()].filter(([month, count]) =>
        month !== original && month.slice(5) === original.slice(5) && count >= 2,
      );
      if (supported.length === 1) {
        correction = supported[0]?.[0];
        evidence = "The other cards in this batch";
      }
    }
    if (!correction) continue;
    worker.month = correction;
    worker.monthIssue = `OCR read ${original}; ${evidence.toLowerCase()} indicates ${correction}. Verify the year on the original card before generating the claim sheet.`;
    worker.monthConfirmed = false;
  }
  return workers as Array<T & Pick<ClaimYearCandidate, "monthIssue" | "monthConfirmed">>;
}

/** Scans keep their existing bucket prefix; all generated documents stay in main. */
export function monthlyClaimFolder(month: string, kind: MonthlyClaimKind): string {
  const valid = claimMonth(month);
  return kind === "time-cards" ? `time-cards/${valid}` : `claims/${valid}/${kind}`;
}

export function isMonthlyClaimFolder(folder: string): boolean {
  return /^(time-cards\/\d{4}-(0[1-9]|1[0-2])|claims\/\d{4}-(0[1-9]|1[0-2])\/(claim-sheets|summaries|salary-sheets))$/.test(folder);
}

export function uploadFolder(raw: string): string {
  if (isMonthlyClaimFolder(raw)) return raw;
  if (raw.includes("/") || raw.includes("\\") || raw.includes("..")) throw new Error("Invalid upload folder");
  const folder = raw.replace(/[^a-z0-9_-]/gi, "");
  if (!folder) throw new Error("Invalid upload folder");
  return folder;
}

export function storedObjectKey(ref: string): string {
  if (ref.includes("r2-file?")) return new URLSearchParams(ref.split("?")[1] ?? "").get("key") ?? "";
  return ref;
}

export function scanBelongsToMonth(ref: string, month: string): boolean {
  return storedObjectKey(ref).startsWith(`${monthlyClaimFolder(month, "time-cards")}/`);
}