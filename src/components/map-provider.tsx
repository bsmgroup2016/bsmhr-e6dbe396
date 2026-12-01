import { useEffect, useState } from "react";
import { getGeoapifyKey, getGoogleMapsKey } from "@/lib/maps-key.functions";
import { Button } from "@/components/ui/button";

export type MapProvider = "osm" | "google" | "geoapify";

/** Discard retired or unknown browser preferences. */
export function resolveMapProvider(value: string | null): MapProvider {
  return value === "google" || value === "geoapify" ? value : "osm";
}

/** Leaflet raster tile settings for the chosen non-Google provider. */
export function leafletTiles(_p: MapProvider): { url: string; options: Record<string, unknown> } {
  return { url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", options: { maxZoom: 19, attribution: "© OpenStreetMap contributors" } };
}
/** Keep the shared asynchronous tile loader used by both map views. */
export async function loadLeafletTiles(p: MapProvider) {
  if (p === "geoapify") {
    const { key } = await getGeoapifyKey();
    if (!key) throw new Error("Geoapify key is not configured.");
    {
      return {
        url: `https://maps.geoapify.com/v1/tile/osm-bright/{z}/{x}/{y}.png?apiKey=${encodeURIComponent(key)}`,
        options: { maxZoom: 20, attribution: "Powered by Geoapify | © OpenStreetMap contributors" },
      };
    }
  }
  return leafletTiles(p);
}
/** Automatic fallback order when a provider fails (quota, billing, bad key, tile errors). */
export const MAP_FALLBACK_ORDER: MapProvider[] = ["google", "geoapify", "osm"];

/** First provider at or after the chosen one that has not failed in this session. */
export function effectiveMapProvider(chosen: MapProvider, failed: ReadonlySet<MapProvider>): MapProvider {
  const start = MAP_FALLBACK_ORDER.indexOf(chosen);
  for (const p of MAP_FALLBACK_ORDER.slice(start)) if (p === "osm" || !failed.has(p)) return p;
  return "osm";
}

const failedProviders = new Set<MapProvider>();

/** Marks a provider as unavailable for this session so maps move to the next one. */
export function reportMapFailure(p: MapProvider) {
  if (p === "osm" || failedProviders.has(p) || typeof window === "undefined") return;
  failedProviders.add(p);
  window.dispatchEvent(new Event(EVENT));
}

/** Reports a tile provider as failed after repeated tile load errors. */
export function watchTileErrors(layer: { on: (ev: string, fn: () => void) => unknown }, p: MapProvider) {
  let errors = 0;
  layer.on("tileerror", () => { if (++errors === 3) reportMapFailure(p); });
}

const STORAGE = "map-provider";
const EVENT = "map-provider-change";

/** Shared map provider choice (OpenStreetMap, Google or Geoapify), remembered in this browser. */
export function useMapProvider(): [MapProvider, (p: MapProvider) => void, MapProvider | null] {
  const [chosen, setProvider] = useState<MapProvider>("osm");
  const [, bump] = useState(0);
  useEffect(() => {
    const read = () => {
      const saved = localStorage.getItem(STORAGE);
      const next = resolveMapProvider(saved);
      if (saved !== null && saved !== next) localStorage.setItem(STORAGE, next);
      setProvider(next);
      bump((n) => n + 1);
    };
    read();
    window.addEventListener(EVENT, read);
    return () => window.removeEventListener(EVENT, read);
  }, []);
  const set = (p: MapProvider) => {
    failedProviders.delete(p);
    localStorage.setItem(STORAGE, p);
    window.dispatchEvent(new Event(EVENT));
  };
  const provider = effectiveMapProvider(chosen, failedProviders);
  return [provider, set, provider !== chosen ? chosen : null];
}

export function MapProviderSwitch({ value, onChange }: { value: MapProvider; onChange: (p: MapProvider) => void }) {
  const btn = (p: MapProvider, label: string) => (
    <Button
      type="button"
      variant={value === p ? "default" : "ghost"}
      onClick={() => onChange(p)}
      aria-pressed={value === p}
      className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors ${
        value === p ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
      }`}
    >
      {label}
    </Button>
  );
  return (
    <div className="mb-1.5 flex justify-end">
      <div className="inline-flex gap-0.5 rounded-md border bg-card p-0.5" role="group" aria-label="Map provider">
        {btn("osm", "OpenStreetMap")}
        {btn("google", "Google Maps")}
        {btn("geoapify", "Geoapify")}
      </div>
    </div>
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type GoogleNS = any;
let loading: Promise<GoogleNS> | null = null;

/** Loads the Maps JavaScript API once (async + callback). */
export function loadGoogleMaps(): Promise<GoogleNS> {
  const w = window as unknown as Record<string, unknown> & { google?: { maps?: unknown } };
  if (w.google?.maps) return Promise.resolve(w.google);
  if (loading) return loading;
  loading = (async () => {
    const { key } = await getGoogleMapsKey();
    // Google calls this on key, billing or quota failures after the script loads.
    w["gm_authFailure"] = () => reportMapFailure("google");
    if (!key) throw new Error("Google Maps key is not configured.");
    await new Promise<void>((resolve, reject) => {
      w["__initGoogleMaps"] = () => resolve();
      const s = document.createElement("script");
      s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&loading=async&callback=__initGoogleMaps&region=SG&language=en`;
      s.async = true;
      s.onerror = () => reject(new Error("Google Maps failed to load."));
      document.head.appendChild(s);
    });
    return w.google;
  })().catch((e) => {
    loading = null;
    throw e;
  });
  return loading;
}
