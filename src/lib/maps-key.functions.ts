import { createServerFn } from "@tanstack/react-start";

/** Returns the website-restricted Google Maps browser key (safe to expose to the browser). */
export const getGoogleMapsKey = createServerFn({ method: "GET" }).handler(async () => {
  return { key: process.env["GOOGLE_MAPS_API_KEY"] ?? "" };
});


/** Returns the domain-restricted Geoapify browser key (safe to expose to the browser). */
export const getGeoapifyKey = createServerFn({ method: "GET" }).handler(async () => {
  return { key: process.env["GEOAPIFY_API_KEY"] ?? "" };
});
