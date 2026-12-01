import { describe, expect, test } from "bun:test";
import { leafletTiles, loadLeafletTiles, resolveMapProvider } from "./map-provider";

describe("map tile settings per provider", () => {
  test("retired browser preference resolves to OpenStreetMap", () => {
    expect(resolveMapProvider("mapbox")).toBe("osm");
  });
  test("existing Google and OSM preferences remain supported", () => {
    expect(resolveMapProvider("google")).toBe("google");
    expect(resolveMapProvider("osm")).toBe("osm");
    expect(resolveMapProvider(null)).toBe("osm");
  });
  test("shared asynchronous tile loader uses OSM without a token", async () => {
    expect(await loadLeafletTiles("osm")).toEqual(leafletTiles("osm"));
  });
  test("OpenStreetMap stays on free OpenStreetMap tiles with no key", () => {
    const t = leafletTiles("osm");
    expect(t.url).toContain("tile.openstreetmap.org");
    expect(t.url).not.toContain("access_token");
    expect(String(t.options.attribution)).toContain("OpenStreetMap contributors");
  });
});

import { effectiveMapProvider as eff } from "./map-provider";
describe("map fallback order", () => {
  test("Google over quota falls back to Geoapify, then OpenStreetMap", () => {
    expect(eff("google", new Set())).toBe("google");
    expect(eff("google", new Set(["google"]))).toBe("geoapify");
    expect(eff("google", new Set(["google", "geoapify"]))).toBe("osm");
    expect(eff("geoapify", new Set(["geoapify"]))).toBe("osm");
  });
});
