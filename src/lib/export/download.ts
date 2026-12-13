/**
 * Turn an ExportDoc into a file and save it, all in the browser: nothing is
 * uploaded anywhere. PDF uses the browser's print window ("Save as PDF"),
 * which works everywhere without a PDF library; the print frame runs no
 * scripts (sandboxed), and every value is escaped.
 */
import { toCsv } from "./csv";
import { toDocx } from "./docx";
import { toXlsx } from "./xlsx";
import { cellText, type ExportDoc } from "./table";

export type ExportFormat = "xlsx" | "csv" | "docx" | "pdf";

export const EXPORT_FORMATS: { id: ExportFormat; label: string; hint: string }[] = [
  { id: "xlsx", label: "Excel (.xlsx)", hint: "Sort, filter and chart in Excel or Google Sheets" },
  { id: "csv", label: "CSV", hint: "Plain table for any spreadsheet or notebook tool" },
  { id: "docx", label: "Word (.docx)", hint: "A document to read, print or share" },
  { id: "pdf", label: "PDF", hint: "Opens the print window: choose Save as PDF" },
];

/** A safe file name: no path characters, never empty. */
export const safeFileName = (s: string) =>
  s.replace(/[\\/:*?"<>|]+/g, "").trim() || "jaguar-export";

/** Hand a file to the browser to download. */
export function saveFile(name: string, type: string, data: BlobPart) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** The print page for PDF: the title, then each table. */
export function printHtml(doc: ExportDoc): string {
  const tables = doc.tables
    .map(
      (t) =>
        `<h2>${esc(t.title)}</h2><table><thead><tr>${t.header.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${t.rows
          .map((r) => `<tr>${r.map((c) => `<td>${esc(cellText(c))}</td>`).join("")}</tr>`)
          .join("")}</tbody></table>`,
    )
    .join("");
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(doc.title)}</title><style>
@page{size:A4 landscape;margin:12mm}body{font-family:Inter,Arial,sans-serif;color:#111;font-size:10px}
h1{font-size:18px;margin:0 0 4px}p{margin:0 0 12px;color:#555}h2{font-size:13px;margin:16px 0 6px}
table{border-collapse:collapse;width:100%}th,td{border:1px solid #ddd;padding:3px 5px;text-align:left}
th{background:#f4f4f4}tr{page-break-inside:avoid}</style></head><body><h1>${esc(doc.title)}</h1>${
    doc.subtitle ? `<p>${esc(doc.subtitle)}</p>` : ""
  }${tables}</body></html>`;
}

export function exportDoc(doc: ExportDoc, format: ExportFormat, fileBase: string) {
  const base = safeFileName(fileBase);
  if (format === "xlsx")
    saveFile(
      `${base}.xlsx`,
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      toXlsx(doc),
    );
  else if (format === "docx")
    saveFile(
      `${base}.docx`,
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      toDocx(doc),
    );
  else if (format === "csv")
    saveFile(
      `${base}.csv`,
      "text/csv;charset=utf-8",
      toCsv(doc.tables[0] ?? { title: "", header: [], rows: [] }),
    );
  else {
    const frame = document.createElement("iframe");
    frame.style.cssText = "position:fixed;width:0;height:0;border:0;right:0;bottom:0";
    frame.setAttribute("sandbox", "allow-same-origin allow-modals");
    document.body.appendChild(frame);
    const d = frame.contentDocument!;
    d.open();
    d.write(printHtml(doc));
    d.close();
    frame.contentWindow!.focus();
    frame.contentWindow!.print();
    setTimeout(() => frame.remove(), 60_000);
  }
}
