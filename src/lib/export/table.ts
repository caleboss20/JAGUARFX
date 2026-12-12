/**
 * The one shape every export takes: a titled table. Journal, reports and any
 * later feature build a Table; csv.ts, xlsx.ts, docx.ts and print.ts turn it
 * into a file. Cells are text or numbers (dates already written as text).
 */
export type Cell = string | number | null;

export type Table = {
  /** The sheet or section name ("Trades", "Summary"). */
  title: string;
  header: string[];
  rows: Cell[][];
};

/** A whole export: a document title and one or more tables. */
export type ExportDoc = { title: string; subtitle?: string; tables: Table[] };

/** XML text: the five characters XML reserves, and control characters it forbids. */
export function xmlText(s: string): string {
  return s
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/** A finite number stays a number; anything else becomes text. */
export const cellText = (c: Cell): string =>
  c === null ? "" : typeof c === "number" ? (Number.isFinite(c) ? String(c) : "") : c;
