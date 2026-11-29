/**
 * Site geocoding fallback order: Google first, OpenStreetMap Nominatim second.
 * The server chain in src/lib/site-auto-assign.server.ts follows this list.
 */
export const GEOCODE_ORDER = ["google", "osm"] as const;
export type GeocodeProviderName = (typeof GEOCODE_ORDER)[number];
