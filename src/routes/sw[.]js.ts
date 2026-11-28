import { createFileRoute } from "@tanstack/react-router";

// Node/VPS fallback: Nitro's static asset list is fixed before the PWA script writes
// .output/public/sw.js, so serve it from disk here. Cloudflare serves the static file first.
export const Route = createFileRoute("/sw.js")({
  server: {
    handlers: {
      GET: async () => {
        try {
          const { readFile } = await import("node:fs/promises");
          const { join } = await import("node:path");
          const body = await readFile(join(process.cwd(), ".output/public/sw.js"), "utf8");
          return new Response(body, {
            headers: {
              "Content-Type": "application/javascript; charset=utf-8",
              "Cache-Control": "no-cache",
              "Service-Worker-Allowed": "/",
            },
          });
        } catch {
          return new Response("Not found", { status: 404 });
        }
      },
    },
  },
});
