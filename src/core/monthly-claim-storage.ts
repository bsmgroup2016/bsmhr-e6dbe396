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

export interface ClaimMonthCandidate {
  month?: string;
  fileName: string;
  monthIssue?: string;
}

/** Keep the OCR reading intact; supporting disagreements only flag manual month editing. */
export function flagUncertainClaimMonths<T extends ClaimMonthCandidate>(workers: T[]): Array<T & Pick<ClaimMonthCandidate, "monthIssue">> {
  const counts = new Map<string, number>();
  for (const worker of workers) if (worker.month) counts.set(worker.month, (counts.get(worker.month) ?? 0) + 1);
  for (const worker of workers) {
    const original = worker.month;
    if (!original) continue;
    const fileMonth = claimMonthFromFileName(worker.fileName);
    let indicated: string | undefined;
    let evidence = "the filename";
    if (fileMonth && fileMonth.slice(5) === original.slice(5) && fileMonth !== original) {
      indicated = fileMonth;
    } else {
      const supported = [...counts.entries()].filter(([month, count]) =>
        month !== original && month.slice(5) === original.slice(5) && count >= 2,
      );
      if (supported.length === 1) {
        indicated = supported[0]?.[0];
        evidence = "the other cards in this batch";
      }
    }
    if (!indicated) continue;
    worker.monthIssue = `OCR read ${original}; ${evidence} indicates ${indicated}. Check the original and edit Claim Month on the claim sheet if needed.`;
  }
  return workers as Array<T & Pick<ClaimMonthCandidate, "monthIssue">>;
}

/** Preserve the first OCR reading for a same-calendar-month batch; true mixed months stay separate. */
export function claimBatchMonth(months: string[]): string {
  months.forEach(claimMonth);
  if (new Set(months.map(month => month.slice(5))).size > 1) return singleCardMonth(months);
  return months[0] ?? "";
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