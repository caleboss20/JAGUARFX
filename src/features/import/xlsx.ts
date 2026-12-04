/**
 * Read the first sheet of an Excel (.xlsx) file into rows of text, in the
 * browser, with no library: an .xlsx is a zip of XML files. Enough for
 * MetaTrader's "Open XML (MS Office Excel 2007)" report and similar exports.
 *
 *   zip      central directory -> each file's place, size and method
 *            (stored, or deflate: inflated with DecompressionStream)
 *   sheet    xl/worksheets/sheet1.xml, cells by reference ("C7"), shared
 *            strings from xl/sharedStrings.xml, inline strings and numbers
 */

type Entry = { name: string; method: number; size: number; offset: number };

function entries(bytes: Uint8Array): Entry[] {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // End of central directory: the last 0x06054b50 signature.
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65_557); i--)
    if (v.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  if (eocd < 0) throw new Error("This isn't an Excel file we can read.");
  const count = v.getUint16(eocd + 10, true);
  let p = v.getUint32(eocd + 16, true);
  const out: Entry[] = [];
  const dec = new TextDecoder();
  for (let n = 0; n < count; n++) {
    if (v.getUint32(p, true) !== 0x02014b50) break;
    const method = v.getUint16(p + 10, true);
    const size = v.getUint32(p + 20, true);
    const nameLen = v.getUint16(p + 28, true);
    const extraLen = v.getUint16(p + 30, true);
    const commentLen = v.getUint16(p + 32, true);
    const local = v.getUint32(p + 42, true);
    const name = dec.decode(bytes.subarray(p + 46, p + 46 + nameLen));
    // The data starts after the LOCAL header (its own name / extra lengths).
    const offset = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
    out.push({ name, method, size, offset });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

async function readEntry(bytes: Uint8Array, e: Entry): Promise<string> {
  const data = bytes.subarray(e.offset, e.offset + e.size);
  if (e.method === 0) return new TextDecoder().decode(data);
  if (e.method !== 8) throw new Error("This Excel file uses a packing we can't read.");
  const stream = new Blob([new Uint8Array(data)])
    .stream()
    .pipeThrough(new DecompressionStream("deflate-raw"));
  return await new Response(stream).text();
}

const unescape = (s: string) =>
  s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCharCode(Number(d)))
    .replace(/&amp;/g, "&");

/** "C7" -> column index 2. */
function colOf(ref: string): number {
  const letters = /^[A-Z]+/.exec(ref)?.[0] ?? "A";
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

export function isXlsx(bytes: Uint8Array): boolean {
  return bytes[0] === 0x50 && bytes[1] === 0x4b; // "PK": a zip
}

/** Every row of the first worksheet, as text cells (empty cells are ""). */
export async function xlsxRows(bytes: Uint8Array): Promise<string[][]> {
  const list = entries(bytes);
  const find = (name: string) => list.find((e) => e.name === name);
  const sheetEntry =
    find("xl/worksheets/sheet1.xml") ??
    list
      .filter((e) => /^xl\/worksheets\/sheet\d+\.xml$/.test(e.name))
      .sort((a, b) => a.name.localeCompare(b.name))[0];
  if (!sheetEntry) throw new Error("This Excel file has no sheet to read.");
  const shared: string[] = [];
  const ss = find("xl/sharedStrings.xml");
  if (ss) {
    const xml = await readEntry(bytes, ss);
    for (const si of xml.match(/<si\b[\s\S]*?<\/si>/g) ?? []) {
      const parts = [...si.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((m) => unescape(m[1]));
      shared.push(parts.join(""));
    }
  }
  const xml = await readEntry(bytes, sheetEntry);
  const rows: string[][] = [];
  for (const row of xml.match(/<row\b[\s\S]*?<\/row>/g) ?? []) {
    const cells: string[] = [];
    for (const c of row.match(/<c\b[^>]*?(?:\/>|>[\s\S]*?<\/c>)/g) ?? []) {
      const ref = /\br="([A-Z]+\d+)"/.exec(c)?.[1];
      const type = /\bt="(\w+)"/.exec(c)?.[1];
      const raw = /<v>([\s\S]*?)<\/v>/.exec(c)?.[1];
      const inline = /<is>[\s\S]*?<t\b[^>]*>([\s\S]*?)<\/t>/.exec(c)?.[1];
      let text = "";
      if (type === "s" && raw !== undefined) text = shared[Number(raw)] ?? "";
      else if (inline !== undefined) text = unescape(inline);
      else if (raw !== undefined) text = unescape(raw);
      const i = ref ? colOf(ref) : cells.length;
      while (cells.length < i) cells.push("");
      cells[i] = text.trim();
    }
    if (cells.some((x) => x !== "")) rows.push(cells);
  }
  return rows;
}
