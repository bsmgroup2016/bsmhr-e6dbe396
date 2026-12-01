// Download an assistant answer as Word, Excel or PDF (browser only).
function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
const stamp = () => new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");

/** Markdown tables → rows (header + body), for Excel. */
function markdownTables(md: string): string[][][] {
  const tables: string[][][] = [];
  let cur: string[][] | null = null;
  for (const line of md.split("\n")) {
    const t = line.trim();
    if (t.startsWith("|") && t.endsWith("|")) {
      const cells = t.slice(1, -1).split("|").map((c) => c.trim().replace(/\*\*/g, ""));
      if (cells.every((c) => /^:?-{2,}:?$/.test(c))) continue;
      (cur ??= []).push(cells);
    } else if (cur) { tables.push(cur); cur = null; }
  }
  if (cur) tables.push(cur);
  return tables;
}

export async function exportAnswer(md: string, kind: "word" | "excel" | "pdf", html?: string) {
  const name = `HR-Agent-${stamp()}`;
  if (kind === "word") {
    const body = html ?? `<pre>${md.replace(/[<&]/g, (c) => (c === "<" ? "&lt;" : "&amp;"))}</pre>`;
    const doc = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><style>body{font-family:Calibri,Arial;font-size:11pt}table{border-collapse:collapse}td,th{border:1px solid #999;padding:4px 8px}</style></head><body>${body}</body></html>`;
    save(new Blob(["\ufeff", doc], { type: "application/msword" }), `${name}.doc`);
  } else if (kind === "excel") {
    const XLSX = await import("xlsx");
    const wb = XLSX.utils.book_new();
    const tables = markdownTables(md);
    if (tables.length) tables.forEach((t, i) => XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(t), `Table ${i + 1}`));
    else XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(md.split("\n").map((l) => [l])), "Answer");
    XLSX.writeFile(wb, `${name}.xlsx`);
  } else {
    const { jsPDF } = await import("jspdf");
    const pdf = new jsPDF({ unit: "pt", format: "a4" });
    const text = md.replace(/\*\*/g, "").replace(/^#+\s*/gm, "");
    const lines = pdf.splitTextToSize(text, 515) as string[];
    let y = 50;
    pdf.setFontSize(10);
    for (const l of lines) { if (y > 800) { pdf.addPage(); y = 50; } pdf.text(l, 40, y); y += 14; }
    pdf.save(`${name}.pdf`);
  }
}
