import { inflateRawSync } from "node:zlib";

// Reads the first sheet of an .xlsx file as CSV text, with no extra package: an .xlsx is a zip of XML files.
// Only what a council register needs: text, numbers, dates (as typed date serials converted to dd/mm/yyyy).
const MAX_UNZIPPED = 40_000_000;

function unzip(buf: Buffer): Map<string, Buffer> {
  const files = new Map<string, Buffer>();
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 70_000); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error("not a zip");
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16), total = 0;
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error("bad zip");
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20), usize = buf.readUInt32LE(p + 24);
    const nl = buf.readUInt16LE(p + 28), el = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42);
    const name = buf.toString("utf8", p + 46, p + 46 + nl);
    p += 46 + nl + el + cl;
    if (!/^xl\/(worksheets\/sheet\d+\.xml|sharedStrings\.xml|workbook\.xml|_rels\/workbook\.xml\.rels|styles\.xml)$/.test(name)) continue;
    total += usize; if (total > MAX_UNZIPPED || usize > MAX_UNZIPPED) throw new Error("too large");
    const lnl = buf.readUInt16LE(off + 26), lel = buf.readUInt16LE(off + 28), start = off + 30 + lnl + lel;
    const raw = buf.subarray(start, start + csize);
    files.set(name, method === 0 ? Buffer.from(raw) : inflateRawSync(raw, { maxOutputLength: MAX_UNZIPPED }));
  }
  return files;
}
const unxml = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d)).replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&amp;/g, "&");
const colIndex = (ref: string) => { let n = 0; for (const ch of ref.replace(/[^A-Z]/gi, "").toUpperCase()) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
const csvCell = (v: string) => (/[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

export function xlsxToCsv(buf: Buffer): string {
  const f = unzip(buf);
  const shared: string[] = [];
  const ss = f.get("xl/sharedStrings.xml")?.toString("utf8") ?? "";
  for (const m of ss.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)) shared.push(unxml([...m[1].matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join("")));
  // cell formats that are dates
  const styles = f.get("xl/styles.xml")?.toString("utf8") ?? "";
  const dateFmt = new Set<number>([14, 15, 16, 17, 22, 27, 30, 36, 45, 46, 47, 50, 57]);
  for (const m of styles.matchAll(/<numFmt\b[^>]*numFmtId="(\d+)"[^>]*formatCode="([^"]*)"/g)) if (/[dmy]/i.test(m[2].replace(/\[[^\]]*\]|"[^"]*"/g, ""))) dateFmt.add(+m[1]);
  const xfs = [...(styles.match(/<cellXfs\b[\s\S]*?<\/cellXfs>/)?.[0] ?? "").matchAll(/<xf\b[^>]*?numFmtId="(\d+)"/g)].map((m) => +m[1]);
  const names = [...f.keys()].filter((k) => /worksheets\/sheet\d+\.xml$/.test(k)).sort((a, b) => parseInt(a.replace(/\D/g, "")) - parseInt(b.replace(/\D/g, "")));
  const sheet = f.get(names[0] ?? "")?.toString("utf8");
  if (!sheet) throw new Error("no sheet");
  const lines: string[] = [];
  for (const rm of sheet.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const cells: string[] = [];
    for (const cm of rm[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = cm[1], body = cm[2] ?? "";
      const ref = /r="([A-Z]+\d+)"/.exec(attrs)?.[1] ?? "", t = /t="(\w+)"/.exec(attrs)?.[1] ?? "", s = +(/s="(\d+)"/.exec(attrs)?.[1] ?? 0);
      const v = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1] ?? "";
      let val = "";
      if (t === "s") val = shared[+v] ?? "";
      else if (t === "inlineStr") val = unxml([...body.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((x) => x[1]).join(""));
      else if (t === "str" || t === "e") val = unxml(v);
      else if (t === "b") val = v === "1" ? "TRUE" : "FALSE";
      else if (v) {
        const num = Number(v);
        if (Number.isFinite(num) && dateFmt.has(xfs[s]) && num > 0 && num < 80000) { const d = new Date(Date.UTC(1899, 11, 30) + Math.round(num) * 86400000); val = `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${d.getUTCFullYear()}`; }
        else val = v;
      }
      const idx = ref ? colIndex(ref) : cells.length;
      while (cells.length < idx) cells.push("");
      cells[idx] = val;
    }
    if (cells.some((c) => c !== "")) lines.push(cells.map(csvCell).join(","));
  }
  return lines.join("\n");
}
export const looksLikeXlsx = (b: Buffer) => b.length > 4 && b.readUInt32LE(0) === 0x04034b50;

// A register file as CSV text, whether it was saved as CSV or as Excel
export function registerText(bytes: Buffer): { ok: true; text: string } | { ok: false; error: string } {
  if (looksLikeXlsx(bytes)) {
    try { return { ok: true, text: xlsxToCsv(bytes) }; } catch { return { ok: false, error: "That Excel file could not be read. Open it and save it as CSV, or check it is an .xlsx file." }; }
  }
  if (bytes.subarray(0, 8).toString("latin1").startsWith("\xd0\xcf\x11\xe0")) return { ok: false, error: "That is an old .xls file. Open it and save it as .xlsx or CSV, then add it again." };
  return { ok: true, text: bytes.toString("utf8").replace(/^\uFEFF/, "") };
}
