/**
 * A real Word document (.docx): a title, an optional line under it, and each
 * table with its heading. Written by our own code: a .docx is a ZIP (zip.ts)
 * of a few XML files. Opens in Word, Google Docs, Pages and LibreOffice.
 * All text is escaped XML: nothing in it can become markup.
 */
import { zip } from "./zip";
import { cellText, xmlText, type ExportDoc, type Table } from "./table";

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';

const run = (text: string, opts: { bold?: boolean; size?: number } = {}) =>
  `<w:r><w:rPr>${opts.bold ? "<w:b/>" : ""}${opts.size ? `<w:sz w:val="${opts.size}"/>` : ""}</w:rPr><w:t xml:space="preserve">${xmlText(text)}</w:t></w:r>`;
const para = (text: string, opts: { bold?: boolean; size?: number } = {}) =>
  `<w:p>${run(text, opts)}</w:p>`;

function tableXml(t: Table): string {
  const border =
    '<w:top w:val="single" w:sz="4" w:color="CCCCCC"/><w:left w:val="single" w:sz="4" w:color="CCCCCC"/><w:bottom w:val="single" w:sz="4" w:color="CCCCCC"/><w:right w:val="single" w:sz="4" w:color="CCCCCC"/><w:insideH w:val="single" w:sz="4" w:color="CCCCCC"/><w:insideV w:val="single" w:sz="4" w:color="CCCCCC"/>';
  const cell = (text: string, bold: boolean) =>
    `<w:tc><w:p>${run(text, { bold, size: 18 })}</w:p></w:tc>`;
  return `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>${border}</w:tblBorders></w:tblPr><w:tr>${t.header
    .map((h) => cell(h, true))
    .join("")}</w:tr>${t.rows
    .map((r) => `<w:tr>${r.map((c) => cell(cellText(c), false)).join("")}</w:tr>`)
    .join("")}</w:tbl>`;
}

export function toDocx(doc: ExportDoc): Uint8Array<ArrayBuffer> {
  const body = [
    para(doc.title, { bold: true, size: 36 }),
    doc.subtitle ? para(doc.subtitle, { size: 20 }) : "",
    ...doc.tables.flatMap((t) => [para(""), para(t.title, { bold: true, size: 26 }), tableXml(t)]),
    // Landscape A4, so wide trade tables fit.
    '<w:sectPr><w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/><w:pgMar w:top="720" w:right="720" w:bottom="720" w:left="720"/></w:sectPr>',
  ].join("");
  return zip([
    {
      name: "[Content_Types].xml",
      text: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`,
    },
    {
      name: "_rels/.rels",
      text: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
    },
    {
      name: "word/document.xml",
      text: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${W}><w:body>${body}</w:body></w:document>`,
    },
  ]);
}
