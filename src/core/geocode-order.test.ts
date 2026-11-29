import { describe, expect, test } from "bun:test";
import { GEOCODE_ORDER } from "./geocode-order";

describe("site geocoding fallback order", () => {
  test("only Google then OpenStreetMap are used", () => {
    expect(GEOCODE_ORDER).toEqual(["google", "osm"]);
  });
});
