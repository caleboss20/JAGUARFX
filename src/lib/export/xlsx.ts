/**
 * A real Excel workbook (.xlsx), one sheet per table, written by our own
 * code: an .xlsx is a ZIP (zip.ts) of a few XML files.
 *
 * Text is stored as inline strings, never as formulas, so nothing in a cell
 * can run when the file opens (no spreadsheet injection). The header row is
 * bold and frozen; numbers stay numbers so Excel can sum and chart them.
 */
import { zip } from "./zip";
import { xmlText, type ExportDoc, type Table } from "./table";

/** Excel's own limit on sheet names; some characters aren't allowed in them. */
const MAX_SHEET_NAME = 31;

function columnName(i: number): string {
  let s = "";
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26))
    s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

function sheetXml(t: Table): string {
  const row = (cells: Table["rows"][number], r: number, bold: boolean) =>
    `<row r="${r}">${cells
      .map((c, i) => {
        const ref = `${columnName(i)}${r}`;
        const style = bold ? ' s="1"' : "";
        if (typeof c === "number" && Number.isFinite(c))
          return `<c r="${ref}"${style}><v>${c}</v></c>`;
        if (c === null || c === "" || typeof c === "number") return "";
        return `<c r="${ref}" t="inlineStr"${style}><is><t xml:space="preserve">${xmlText(c)}</t></is></c>`;
      })
      .join("")}</row>`;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="${Math.max(1, t.header.length)}" width="16" customWidth="1"/></cols><sheetData>${row(t.header, 1, true)}${t.rows
    .map((r, i) => row(r, i + 2, false))
    .join("")}</sheetData></worksheet>`;
}

function sheetNames(tables: Table[]): string[] {
  const used = new Set<string>();
  return tables.map((t, i) => {
    const base =
      t.title
        .replace(/[\\/?*[\]:]/g, " ")
        .trim()
        .slice(0, MAX_SHEET_NAME) || `Sheet${i + 1}`;
    let name = base;
    for (let n = 2; used.has(name.toLowerCase()); n++)
      name = `${base.slice(0, MAX_SHEET_NAME - 3)} ${n}`;
    used.add(name.toLowerCase());
    return name;
  });
}

export function toXlsx(doc: ExportDoc): Uint8Array<ArrayBuffer> {
  const tables = doc.tables.length ? doc.tables : [{ title: "Sheet1", header: [], rows: [] }];
  const names = sheetNames(tables);
  const ns = 'xmlns="http://schemas.openxmlformats.org/package/2006/relationships"';
  return zip([
    {
      name: "[Content_Types].xml",
      text: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${tables
        .map(
          (_, i) =>
            `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
        )
        .join("")}</Types>`,
    },
    {
      name: "_rels/.rels",
      text: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships ${ns}><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    },
    {
      name: "xl/workbook.xml",
      text: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${names
        .map((n, i) => `<sheet name="${xmlText(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
        .join("")}</sheets></workbook>`,
    },
    {
      name: "xl/_rels/workbook.xml.rels",
      text: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships ${ns}>${tables
        .map(
          (_, i) =>
            `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`,
        )
        .join(
          "",
        )}<Relationship Id="rId${tables.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    },
    {
      name: "xl/styles.xml",
      // Two cell styles: 0 normal, 1 bold (the header row).
      text: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf fontId="0"/><xf fontId="1" applyFont="1"/></cellXfs></styleSheet>`,
    },
    ...tables.map((t, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, text: sheetXml(t) })),
  ]);
}
