// Browser-side reading of chat attachments: images become data URLs, documents become text.
export type ChatAttachment = { name: string; kind: "image" | "file"; dataUrl?: string; text?: string };

export const ATTACH_ACCEPT = "image/png,image/jpeg,image/webp,image/gif,.pdf,.docx,.xlsx,.xls,.csv,.txt,.md,.json";
const MAX_IMAGE = 5 * 1024 * 1024;
const MAX_FILE = 10 * 1024 * 1024;
const MAX_TEXT = 40000;

const readAs = (f: File, how: "url" | "text" | "buf") =>
  new Promise<string | ArrayBuffer>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result as string | ArrayBuffer);
    r.onerror = () => rej(new Error(`Could not read ${f.name}`));
    if (how === "url") r.readAsDataURL(f); else if (how === "text") r.readAsText(f); else r.readAsArrayBuffer(f);
  });

export async function readAttachment(f: File): Promise<ChatAttachment> {
  const lower = f.name.toLowerCase();
  if (f.type.startsWith("image/")) {
    if (f.size > MAX_IMAGE) throw new Error(`${f.name} is larger than 5 MB.`);
    return { name: f.name, kind: "image", dataUrl: (await readAs(f, "url")) as string };
  }
  if (f.size > MAX_FILE) throw new Error(`${f.name} is larger than 10 MB.`);
  let text = "";
  if (/\.(xlsx|xls)$/.test(lower)) {
    const XLSX = await import("xlsx");
    const wb = XLSX.read(await readAs(f, "buf"), { type: "array" });
    text = wb.SheetNames.map((n) => `Sheet: ${n}\n${XLSX.utils.sheet_to_csv(wb.Sheets[n]!)}`).join("\n\n");
  } else if (lower.endsWith(".docx")) {
    const mammoth = await import("mammoth");
    text = (await mammoth.extractRawText({ arrayBuffer: (await readAs(f, "buf")) as ArrayBuffer })).value;
  } else if (lower.endsWith(".doc")) {
    throw new Error(`${f.name}: old .doc files are not supported. Save it as .docx or PDF.`);
  } else if (lower.endsWith(".pdf")) {
    const pdfjs = await import("pdfjs-dist");
    const worker = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
    const doc = await pdfjs.getDocument({ data: new Uint8Array((await readAs(f, "buf")) as ArrayBuffer) }).promise;
    const pages: string[] = [];
    for (let i = 1; i <= Math.min(doc.numPages, 30); i++) {
      const c = await (await doc.getPage(i)).getTextContent();
      pages.push(c.items.map((it) => ("str" in it ? it.str : "")).join(" "));
    }
    text = pages.join("\n\n");
    if (!text.trim()) throw new Error(`${f.name} has no readable text. Attach it as an image instead.`);
  } else {
    text = (await readAs(f, "text")) as string;
  }
  return { name: f.name, kind: "file", text: text.slice(0, MAX_TEXT) };
}
