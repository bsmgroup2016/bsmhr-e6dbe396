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
    if (key) {
      return {
        url: `https://maps.geoapify.com/v1/tile/osm-bright/{z}/{x}/{y}.png?apiKey=${encodeURIComponent(key)}`,
        options: { maxZoom: 20, attribution: "Powered by Geoapify | © OpenStreetMap contributors" },
      };
    }
  }
  return leafletTiles(p);
}
const STORAGE = "map-provider";
const EVENT = "map-provider-change";

/** Shared map provider choice (OpenStreetMap, Google or Geoapify), remembered in this browser. */
export function useMapProvider(): [MapProvider, (p: MapProvider) => void] {
  const [provider, setProvider] = useState<MapProvider>("osm");
  useEffect(() => {
    const read = () => {
      const saved = localStorage.getItem(STORAGE);
      const next = resolveMapProvider(saved);
      if (saved !== null && saved !== next) localStorage.setItem(STORAGE, next);
      setProvider(next);
    };
    read();
    window.addEventListener(EVENT, read);
    return () => window.removeEventListener(EVENT, read);
  }, []);
  const set = (p: MapProvider) => {
    localStorage.setItem(STORAGE, p);
    window.dispatchEvent(new Event(EVENT));
  };
  return [provider, set];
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
