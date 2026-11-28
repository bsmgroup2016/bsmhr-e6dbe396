import { describe, expect, test } from "bun:test";
import { leafletTiles } from "./map-provider";

describe("map tile settings per provider", () => {
  test("Mapbox uses Mapbox tiles with the public token and keeps the credit", () => {
    const t = leafletTiles("mapbox", "pk.test");
    expect(t.url).toContain("api.mapbox.com/styles/v1/mapbox/streets-v12/tiles/512/{z}/{x}/{y}@2x");
    expect(t.url).toContain("access_token=pk.test");
    expect(String(t.options.attribution)).toContain("Mapbox");
    expect(String(t.options.attribution)).toContain("OpenStreetMap");
  });
  test("Mapbox without a token falls back to OpenStreetMap tiles", () => {
    expect(leafletTiles("mapbox").url).toContain("tile.openstreetmap.org");
  });
  test("OpenStreetMap stays on free OpenStreetMap tiles with no key", () => {
    const t = leafletTiles("osm");
    expect(t.url).toContain("tile.openstreetmap.org");
    expect(t.url).not.toContain("access_token");
    expect(String(t.options.attribution)).toContain("OpenStreetMap contributors");
  });
});
