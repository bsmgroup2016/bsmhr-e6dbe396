/** Free-tier guard limits. Google Maps JS: 10,000 free map loads per month; we stop at 9,500.
 * Geoapify free plan: 3,000 credits per day; a map view uses roughly 10 credits of tiles, so we stop at 250 views. */
export const MAP_QUOTA_DEFAULTS = { google: 9500, geoapify: 250 } as const;
export type QuotaProvider = keyof typeof MAP_QUOTA_DEFAULTS;

/** Google counts per calendar month, Geoapify per day (Singapore time). */
export function quotaPeriod(p: QuotaProvider, now = new Date()): string {
  const sg = new Date(now.getTime() + 8 * 3600_000).toISOString();
  return p === "google" ? sg.slice(0, 7) : sg.slice(0, 10);
}

/** True while another map load still fits inside the limit. */
export function withinQuota(used: number, limit: number): boolean {
  return used < limit;
}
