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