/**
 * CSV: opens in Excel, Google Sheets, Numbers and any notebook tool.
 *
 * SECURITY (CSV injection, OWASP): a cell starting with = + - @ or a tab is
 * read by spreadsheet apps as a formula, so text like a trade note
 * "=HYPERLINK(...)" could run when the file is opened. Such text cells get a
 * leading apostrophe, which spreadsheets show as plain text. Real numbers
 * (including negative results) are written as numbers, untouched.
 */
import { cellText, type Cell, type Table } from "./table";

const FORMULA_START = /^[=+\-@\t\r]/;

export function csvCell(c: Cell): string {
  let s = cellText(c);
  if (typeof c === "string" && FORMULA_START.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** One table as CSV, with a byte-order mark so Excel reads accents and symbols right. */
export function toCsv(t: Table): string {
  const lines = [t.header, ...t.rows].map((r) => r.map(csvCell).join(","));
  return "﻿" + lines.join("\r\n") + "\r\n";
}
