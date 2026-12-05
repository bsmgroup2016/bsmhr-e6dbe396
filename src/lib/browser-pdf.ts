/** Browser-only PDF.js initialization, including compressed scan image decoders. */
export async function loadBrowserPdf(data: ArrayBuffer | Uint8Array) {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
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