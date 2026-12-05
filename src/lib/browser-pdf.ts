/** Browser-only PDF.js initialization, including compressed scan image decoders. */
import { loadClientModule } from "@/core/module-load";

export async function loadBrowserPdf(data: ArrayBuffer | Uint8Array) {
  const origin = window.location.origin;
  const pdfjs = await loadClientModule(() => import("pdfjs-dist"), url => import(/* @vite-ignore */ url) as Promise<typeof import("pdfjs-dist")>, origin);
  pdfjs.GlobalWorkerOptions.workerSrc = (await loadClientModule(() => import("pdfjs-dist/build/pdf.worker.min.mjs?url"), url => import(/* @vite-ignore */ url) as Promise<{ default: string }>, origin)).default;
  const assets = import.meta.glob<string>("/node_modules/pdfjs-dist/wasm/*.wasm", { eager: true, query: "?url", import: "default" });
  class ScanBinaryDataFactory {
    async fetch({ kind, filename }: { kind: string; filename: string }) {
      const url = kind === "wasmUrl" ? assets[`/node_modules/pdfjs-dist/wasm/${filename}`] : undefined;
      if (!url) throw new Error(`PDF decoder unavailable: ${filename}`);
      const response = await fetch(url);
      if (!response.ok) throw new Error(`Could not load PDF decoder: ${filename}`);
      return new Uint8Array(await response.arrayBuffer());
    }
  }
  return pdfjs.getDocument({ data, BinaryDataFactory: ScanBinaryDataFactory, useWorkerFetch: false, stopAtErrors: true });
}