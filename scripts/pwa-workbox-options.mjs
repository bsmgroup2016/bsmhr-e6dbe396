// Shared Workbox settings for the offline worker, used by vite.config.ts (Lovable/Cloudflare build)
// and by copy-pwa-to-node-output.mjs (Node/VPS build), so both targets ship the same worker.
export function pwaWorkboxOptions(dir) {
  return {
    globDirectory: dir,
    swDest: `${dir}/sw.js`,
    globPatterns: ["**/*.{js,css,woff,woff2,png,svg,ico}", "offline.html"],
    globIgnores: ["sw.js", "workbox-*.js"],
    navigateFallback: null,
    // One self-contained sw.js (no workbox-*.js), so a Node server needs only one fallback route.
    inlineWorkboxRuntime: true,
    cleanupOutdatedCaches: true,
    clientsClaim: true,
    skipWaiting: false,
    runtimeCaching: [
      {
        // Never cache navigation responses. Only the static offline page is a fallback.
        urlPattern: ({ request, url, sameOrigin }) => sameOrigin && request.mode === "navigate" &&
          !/^\/(?:api(?:\/|$)|_serverFn(?:\/|$)|~oauth(?:\/|$))/.test(url.pathname),
        handler: "NetworkOnly",
        options: {
          precacheFallback: { fallbackURL: "/offline.html" },
        },
      },
    ],
  };
}
