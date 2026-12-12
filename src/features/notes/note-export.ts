/**
 * Download a note, all in the browser (nothing is uploaded anywhere):
 *
 *   PDF   opens the browser's print window with a clean page; choose
 *         "Save as PDF" as the printer. Works in every browser, no add-ons.
 *   Word  a .doc file Word, Google Docs and LibreOffice all open.
 *   Text  a plain .txt file (just the words; pictures become "[picture]").
 */
import { bodyHtml, htmlToText, noteName } from "./note-format";
import type { Note } from "./notes-store";

const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Title + the note's formatted text, as one HTML document body. */
export function noteHtml(note: Note): string {
  // No title? No heading: the note starts with its own words.
  const title = note.title.trim() && note.title !== "Untitled note" ? note.title.trim() : "";
  return `${title ? `<h1>${escape(title)}</h1>` : ""}
${bodyHtml(note.body)}`;
}

const STYLE = `body{font-family:Inter,Arial,sans-serif;color:#111;max-width:720px;margin:32px auto;line-height:1.55;font-size:13px}
h1{font-size:22px;margin:0 0 16px}h2{font-size:15px;margin:20px 0 6px}ul{margin:4px 0;padding-left:20px}
p{margin:4px 0}h3{font-size:14px}blockquote{border-left:3px solid #ccc;margin:8px 0;padding-left:12px;color:#555}
img{max-width:100%;border-radius:6px}mark{background:#fde68a}ul[data-type=taskList]{list-style:none;padding-left:4px}
ul[data-type=taskList] li[data-checked=true]::before{content:"☑ "}ul[data-type=taskList] li[data-checked=false]::before{content:"☐ "}
ul[data-type=taskList] li p,ul[data-type=taskList] li label{display:inline}ul[data-type=taskList] input{display:none}`;

const fileName = (note: Note, ext: string) =>
  `${
    noteName(note)
      .replace(/[\\/:*?"<>|]+/g, "")
      .trim() || "note"
  }.${ext}`;

function download(name: string, type: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadText(note: Note) {
  download(
    fileName(note, "txt"),
    "text/plain;charset=utf-8",
    `${note.title}\n\n${htmlToText(note.body)}`,
  );
}

export function downloadWord(note: Note) {
  const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>${escape(noteName(note))}</title><style>${STYLE}</style></head><body>${noteHtml(note)}</body></html>`;
  download(fileName(note, "doc"), "application/msword", "﻿" + html);
}

/** Print window with only the note; the trader picks "Save as PDF". */
export function downloadPdf(note: Note) {
  const frame = document.createElement("iframe");
  frame.style.cssText = "position:fixed;width:0;height:0;border:0;right:0;bottom:0";
  // No scripts in the print frame: the note's HTML is saved data, so even if
  // it ever held a <script> or an onerror="", it can't run on Jaguar's page.
  // Same origin so we can write into it; modals so it may print.
  frame.setAttribute("sandbox", "allow-same-origin allow-modals");
  document.body.appendChild(frame);
  const doc = frame.contentDocument!;
  doc.open();
  doc.write(
    `<!doctype html><html><head><meta charset="utf-8"><title>${escape(noteName(note))}</title><style>${STYLE}</style></head><body>${noteHtml(note)}</body></html>`,
  );
  doc.close();
  frame.contentWindow!.focus();
  frame.contentWindow!.print();
  setTimeout(() => frame.remove(), 60_000);
}
