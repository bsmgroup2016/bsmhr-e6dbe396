import { describe, expect, test } from "bun:test";
import { MAP_QUOTA_DEFAULTS, quotaPeriod, withinQuota } from "./map-quota";

describe("map free quota", () => {
  test("Google stops at 9,500 monthly loads, Geoapify at 250 daily views", () => {
    expect(withinQuota(9499, MAP_QUOTA_DEFAULTS.google)).toBe(true);
    expect(withinQuota(9500, MAP_QUOTA_DEFAULTS.google)).toBe(false);
    expect(withinQuota(250, MAP_QUOTA_DEFAULTS.geoapify)).toBe(false);
  });
  test("Google counts per month, Geoapify per Singapore day", () => {
    const t = new Date("2026-11-30T17:00:00Z"); // 1 Dec 01:00 in Singapore
    expect(quotaPeriod("google", t)).toBe("2026-12");
    expect(quotaPeriod("geoapify", t)).toBe("2026-12-01");
  });
});
