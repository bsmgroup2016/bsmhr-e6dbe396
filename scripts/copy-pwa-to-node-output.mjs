// Node builds serve .output/public, but vite-plugin-pwa runs before Nitro moves the client
// files there, so it cannot see them. Generate the same worker directly in .output/public.
import { existsSync, readFileSync, rmSync } from "node:fs";
import { generateSW } from "workbox-build";
import { pwaWorkboxOptions } from "./pwa-workbox-options.mjs";

const dir = ".output/public";
if (!existsSync(`${dir}/offline.html`)) {
  console.error(`[pwa] ${dir}/offline.html missing; run the Node build first.`);
  process.exit(1);
}
rmSync("dist/client/sw.js", { force: true }); // stale copy with an empty file list
const { count, warnings } = await generateSW({ ...pwaWorkboxOptions(dir), mode: "production", sourcemap: false });
warnings.forEach((w) => console.warn(`[pwa] ${w}`));
if (!count || !readFileSync(`${dir}/sw.js`, "utf8").includes("offline.html")) {
  console.error("[pwa] generated worker has no precached offline page.");
  process.exit(1);
}
console.log(`[pwa] wrote ${dir}/sw.js with ${count} precached files`);
