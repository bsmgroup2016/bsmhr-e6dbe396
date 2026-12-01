import { r2Client } from "@/lib/r2.server";
import { MAP_QUOTA_DEFAULTS, quotaPeriod, withinQuota, type QuotaProvider } from "@/core/map-quota";

function limitFor(p: QuotaProvider): number {
  const raw = Number(process.env[p === "google" ? "GOOGLE_MAPS_MONTHLY_LIMIT" : "GEOAPIFY_DAILY_LIMIT"]);
  return Number.isFinite(raw) && raw > 0 ? raw : MAP_QUOTA_DEFAULTS[p];
}

/** Counts one map load in R2 and says whether it is allowed. Counter errors never block maps. */
export async function takeMapLoad(p: QuotaProvider): Promise<boolean> {
  const key = `usage/map-quota/${p}/${quotaPeriod(p)}.json`;
  try {
    const { client, base } = r2Client(key);
    const res = await client.fetch(`${base}/${key}`);
    const used = res.ok ? Number(((await res.json()) as { count?: number }).count ?? 0) : 0;
    if (!withinQuota(used, limitFor(p))) return false;
    await client.fetch(`${base}/${key}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ count: used + 1, updatedAt: new Date().toISOString() }),
    });
    return true;
  } catch (e) {
    console.error("map quota counter failed", p, e instanceof Error ? e.message : e);
    return true;
  }
}
