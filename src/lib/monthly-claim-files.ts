import { claimMonth, monthlyClaimFolder, scanBelongsToMonth, type MonthlyClaimKind } from "@/core/monthly-claim-storage";
import { authedFetch } from "@/lib/api-client";
import { fetchR2Blob, uploadToR2 } from "@/lib/r2";

export const CLAIM_XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export async function saveMonthlyWorkbook(blob: Blob, month: string, kind: Exclude<MonthlyClaimKind, "time-cards">, name: string) {
  return uploadToR2(new File([blob], name, { type: CLAIM_XLSX_TYPE }), monthlyClaimFolder(month, kind));
}

/** Keep recovery/legacy references intact; copy only when OCR or human review changes the month. */
export async function ensureMonthlyScan(ref: string, name: string, month: string): Promise<string> {
  if (scanBelongsToMonth(ref, month)) return ref;
  const blob = await fetchR2Blob(ref);
  const saved = await uploadToR2(new File([blob], name, { type: blob.type }), monthlyClaimFolder(month, "time-cards"));
  return saved.url;
}

export interface MonthlyClaimFile {
  key: string;
  folder: string;
  original_name: string;
  size: number;
  created_at: string;
}

export async function monthlyClaimFiles(month: string): Promise<MonthlyClaimFile[]> {
  const response = await authedFetch(`/api/public/monthly-claim-files?month=${claimMonth(month)}`);
  if (!response.ok) throw new Error("Could not load this month's files. Please try again.");
  return (await response.json()) as MonthlyClaimFile[];
}