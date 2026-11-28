/**
 * Site geocoding fallback order: Google first, OpenStreetMap Nominatim second,
 * Mapbox last. The server chain in src/lib/site-auto-assign.server.ts must
 * follow this list exactly, so Mapbox is only ever tried when both earlier
 * providers fail.
 */
export const GEOCODE_ORDER = ["google", "osm", "mapbox"] as const;
export type GeocodeProviderName = (typeof GEOCODE_ORDER)[number];
