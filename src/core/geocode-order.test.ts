import { describe, expect, test } from "bun:test";
import { GEOCODE_ORDER } from "./geocode-order";

describe("site geocoding fallback order", () => {
  test("Google first, OpenStreetMap second, Mapbox last", () => {
    expect(GEOCODE_ORDER).toEqual(["google", "osm", "mapbox"]);
  });
  test("Mapbox is only tried after both other providers", () => {
    expect(GEOCODE_ORDER[GEOCODE_ORDER.length - 1]).toBe("mapbox");
    expect(GEOCODE_ORDER.indexOf("mapbox")).toBe(2);
    expect(GEOCODE_ORDER[0]).toBe("google");
  });
});
