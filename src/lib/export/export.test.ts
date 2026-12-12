import { describe, expect, it } from "vitest";
import { crc32, zip } from "./zip";
import { csvCell, toCsv } from "./csv";
import { toXlsx } from "./xlsx";
import { toDocx } from "./docx";
import { printHtml } from "./download";
import type { ExportDoc } from "./table";

/** Read back the files of a stored ZIP (what Excel and Word do first). */
function unzip(bytes: Uint8Array): Record<string, string> {
  const view = new DataView(bytes.buffer, bytes.byteOffset);
  const out: Record<string, string> = {};
  let at = 0;
  while (view.getUint32(at, true) === 0x04034b50) {
    const size = view.getUint32(at + 18, true);
    const nameLen = view.getUint16(at + 26, true);
    const name = new TextDecoder().decode(bytes.slice(at + 30, at + 30 + nameLen));
    const data = bytes.slice(at + 30 + nameLen, at + 30 + nameLen + size);
    expect(crc32(data)).toBe(view.getUint32(at + 14, true));
    out[name] = new TextDecoder().decode(data);
    at += 30 + nameLen + size;
  }
  return out;
}

const doc: ExportDoc = {
  title: "Trades <test>",
  tables: [
    {
      title: "Trades",
      header: ["Market", "Result"],
      rows: [
        ["BTC/USD", -12.5],
        ['=HYPERLINK("x")', 30],
      ],
    },
    { title: "Summary", header: ["Win rate"], rows: [["50%"]] },
  ],
};

describe("exports", () => {
  it("computes the standard CRC-32", () => {
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
  });

  it("writes a ZIP whose files read back intact", () => {
    const files = unzip(
      zip([
        { name: "a.txt", text: "hello" },
        { name: "b/ü.xml", text: "<x/>" },
      ]),
    );
    expect(files).toEqual({ "a.txt": "hello", "b/ü.xml": "<x/>" });
  });

  it("guards CSV against formulas but keeps real numbers", () => {
    expect(csvCell("=1+1")).toBe("'=1+1");
    expect(csvCell("@cmd")).toBe("'@cmd");
    expect(csvCell(-12.5)).toBe("-12.5");
    expect(csvCell('say "hi", ok')).toBe('"say ""hi"", ok"');
    expect(toCsv(doc.tables[0]).startsWith("﻿Market,Result\r\n")).toBe(true);
  });

  it("writes an Excel workbook with a sheet per table, text never as a formula", () => {
    const files = unzip(toXlsx(doc));
    expect(Object.keys(files)).toContain("xl/worksheets/sheet2.xml");
    const sheet = files["xl/worksheets/sheet1.xml"];
    expect(sheet).toContain("<v>-12.5</v>");
    expect(sheet).toContain('t="inlineStr"');
    expect(sheet).not.toContain("<f>");
    expect(sheet).toContain("=HYPERLINK(&quot;x&quot;)");
    expect(files["xl/workbook.xml"]).toContain('name="Summary"');
  });

  it("writes a Word document with escaped text", () => {
    const files = unzip(toDocx(doc));
    expect(files["word/document.xml"]).toContain("Trades &lt;test&gt;");
    expect(files["word/document.xml"]).toContain("<w:tbl>");
  });

  it("escapes everything on the PDF page", () => {
    const html = printHtml({ title: "<script>x</script>", tables: [] });
    expect(html).not.toContain("<script>x");
  });
});
