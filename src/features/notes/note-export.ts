/**
 * Download a note, all in the browser (nothing is uploaded anywhere):
 *
 *   PDF   opens the browser's print window with a clean page; choose
 *         "Save as PDF" as the printer. Works in every browser, no add-ons.
 *   Word  a .doc file Word, Google Docs and LibreOffice all open.
 *   Text  a plain .txt file (the note exactly as written).
 */
import type { Note } from "./notes-store";

const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** The note as simple HTML: "## " headings, "- " bullets, "[ ]" / "[x]" boxes. */
export function noteHtml(note: Note): string {
  const out: string[] = [];
  let list = false;
  const close = () => {
    if (list) out.push("</ul>");
    list = false;
  };
  for (const line of note.body.split("\n")) {
    const box = /^\[( |x)\] (.*)$/i.exec(line);
    if (line.startsWith("## ")) {
      close();
      out.push(`<h2>${escape(line.slice(3))}</h2>`);
    } else if (line.startsWith("- ") || box) {
      if (!list) out.push("<ul>");
      list = true;
      out.push(
        box
          ? `<li class="box">${box[1].toLowerCase() === "x" ? "☑" : "☐"} ${escape(box[2])}</li>`
          : `<li>${escape(line.slice(2))}</li>`,
      );
    } else {
      close();
      out.push(line.trim() ? `<p>${escape(line)}</p>` : "");
    }
  }
  close();
  return `<h1>${escape(note.title || "Untitled note")}</h1>\n${out.join("\n")}`;
}

const STYLE = `body{font-family:Inter,Arial,sans-serif;color:#111;max-width:720px;margin:32px auto;line-height:1.55;font-size:13px}
h1{font-size:22px;margin:0 0 16px}h2{font-size:15px;margin:20px 0 6px}ul{margin:4px 0;padding-left:20px}
li.box{list-style:none;margin-left:-18px}p{margin:4px 0}`;

const fileName = (note: Note, ext: string) =>
  `${(note.title || "note").replace(/[\\/:*?"<>|]+/g, "").trim() || "note"}.${ext}`;

function download(name: string, type: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadText(note: Note) {
  download(fileName(note, "txt"), "text/plain;charset=utf-8", `${note.title}\n\n${note.body}`);
}

export function downloadWord(note: Note) {
  const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>${escape(note.title)}</title><style>${STYLE}</style></head><body>${noteHtml(note)}</body></html>`;
  download(fileName(note, "doc"), "application/msword", "﻿" + html);
}

/** Print window with only the note; the trader picks "Save as PDF". */
export function downloadPdf(note: Note) {
  const frame = document.createElement("iframe");
  frame.style.cssText = "position:fixed;width:0;height:0;border:0;right:0;bottom:0";
  document.body.appendChild(frame);
  const doc = frame.contentDocument!;
  doc.open();
  doc.write(
    `<!doctype html><html><head><meta charset="utf-8"><title>${escape(note.title)}</title><style>${STYLE}</style></head><body>${noteHtml(note)}</body></html>`,
  );
  doc.close();
  frame.contentWindow!.focus();
  frame.contentWindow!.print();
  setTimeout(() => frame.remove(), 60_000);
}
