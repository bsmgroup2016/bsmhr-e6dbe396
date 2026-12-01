import { createServerFn } from "@tanstack/react-start";

/** Returns the website-restricted Google Maps browser key, or "" once the free monthly quota is used. */
export const getGoogleMapsKey = createServerFn({ method: "GET" }).handler(async () => {
  const key = process.env["GOOGLE_MAPS_API_KEY"] ?? "";
  if (!key) return { key: "" };
  const { takeMapLoad } = await import("./map-quota.server");
  return { key: (await takeMapLoad("google")) ? key : "" };
});

/** Returns the domain-restricted Geoapify browser key, or "" once the free daily quota is used. */
export const getGeoapifyKey = createServerFn({ method: "GET" }).handler(async () => {
  const key = process.env["GEOAPIFY_API_KEY"] ?? "";
  if (!key) return { key: "" };
  const { takeMapLoad } = await import("./map-quota.server");
  return { key: (await takeMapLoad("geoapify")) ? key : "" };
});
