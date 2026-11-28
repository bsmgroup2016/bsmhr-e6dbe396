import { createServerFn } from "@tanstack/react-start";

/** Returns the website-restricted Google Maps browser key (safe to expose to the browser). */
export const getGoogleMapsKey = createServerFn({ method: "GET" }).handler(async () => {
  return { key: process.env["GOOGLE_MAPS_API_KEY"] ?? "" };
});

/** Returns the Mapbox public (pk.) token from the MAPBOX_TOKEN secret, kept out of source control. */
export const getMapboxToken = createServerFn({ method: "GET" }).handler(async () => {
  return { key: process.env["MAPBOX_TOKEN"] ?? "" };
});
