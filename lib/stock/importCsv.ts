// Reads a stock spreadsheet saved as CSV (Excel, Numbers and Sheets all export it). One row is one item; a quantity becomes a delivery into the named store.
export const MAX_IMPORT_ROWS = 500;
export type ImportRow = { line: number; name: string; sku: string | null; kind: "supply" | "part" | "tool"; unit: string; reorderLevel: number | null; cost: number | null; supplier: string | null; store: string | null; qty: number | null };
export type ImportResult = { rows: ImportRow[]; problems: string[]; tooMany: boolean };

export function splitCsv(text: string): string[][] {
  const out: string[][] = []; let row: string[] = [], cur = "", q = false;
  const t = text.replace(/^\uFEFF/, "");
  const sep = (t.split("\n")[0] ?? "").split(";").length > (t.split("\n")[0] ?? "").split(",").length ? ";" : ",";
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true;
    else if (c === sep) { row.push(cur); cur = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && t[i + 1] === "\n") i++; row.push(cur); cur = ""; if (row.some((x) => x.trim() !== "")) out.push(row); row = []; }
    else cur += c;
  }
  row.push(cur); if (row.some((x) => x.trim() !== "")) out.push(row);
  return out;
}

const HEAD: Record<string, string[]> = {
  name: ["name", "item", "item name", "description", "product"],
  sku: ["sku", "code", "item code", "barcode", "part number", "part no"],
  kind: ["kind", "type", "category"],
  unit: ["unit", "uom", "unit of measure"],
  reorder: ["reorder level", "reorder", "min", "minimum", "min level", "reorder point"],
  cost: ["cost", "unit cost", "price", "unit price"],
  supplier: ["supplier", "vendor"],
  store: ["store", "location", "warehouse"],
  qty: ["quantity", "qty", "stock", "on hand", "opening stock"],
};
const kindOf = (v: string): "supply" | "part" | "tool" => { const s = v.trim().toLowerCase(); return /^(tool|equipment|kit)/.test(s) ? "tool" : /^(part|spare|component)/.test(s) ? "part" : "supply"; };
const num = (v: string | undefined): number | null => { const s = String(v ?? "").replace(/[£,\s]/g, ""); if (!s) return null; const n = Number(s); return Number.isFinite(n) ? n : NaN; };

export function parseStockCsv(text: string): ImportResult {
  const all = splitCsv(String(text ?? ""));
  const problems: string[] = [];
  if (all.length < 2) return { rows: [], problems: ["The file needs a header row and at least one item."], tooMany: false };
  const head = all[0].map((h) => h.trim().toLowerCase());
  const col: Record<string, number> = {};
  for (const [k, names] of Object.entries(HEAD)) { const i = head.findIndex((h) => names.includes(h)); if (i >= 0) col[k] = i; }
  if (col.name === undefined) return { rows: [], problems: ["There is no Name column. Use the template, or add a column called Name."], tooMany: false };
  const rows: ImportRow[] = []; const seen = new Set<string>();
  const body = all.slice(1);
  for (let i = 0; i < body.length; i++) {
    if (rows.length >= MAX_IMPORT_ROWS) return { rows, problems, tooMany: true };
    const r = body[i], line = i + 2;
    const get = (k: string) => (col[k] === undefined ? "" : String(r[col[k]] ?? "").trim());
    const name = get("name").slice(0, 120);
    if (!name) { problems.push(`Line ${line}: no name, skipped.`); continue; }
    const reorder = num(get("reorder")), cost = num(get("cost")), qty = num(get("qty"));
    if (Number.isNaN(reorder) || Number.isNaN(cost) || Number.isNaN(qty)) { problems.push(`Line ${line} (${name}): a number could not be read, skipped.`); continue; }
    if ((qty ?? 0) < 0 || (cost ?? 0) < 0 || (reorder ?? 0) < 0) { problems.push(`Line ${line} (${name}): a number is below zero, skipped.`); continue; }
    if ((qty ?? 0) > 1e9 || (cost ?? 0) > 1e7 || (reorder ?? 0) > 1e9) { problems.push(`Line ${line} (${name}): a number is too large, skipped.`); continue; }
    const sku = get("sku").slice(0, 60) || null;
    const key = (sku ? `s:${sku.toLowerCase()}` : `n:${name.toLowerCase()}`);
    if (seen.has(key)) { problems.push(`Line ${line} (${name}): already in this file, skipped.`); continue; }
    seen.add(key);
    const store = get("store").slice(0, 60) || null;
    if ((qty ?? 0) > 0 && !store) { problems.push(`Line ${line} (${name}): a quantity needs a store. The item was added without stock.`); }
    rows.push({ line, name, sku, kind: kindOf(get("kind")), unit: get("unit").slice(0, 20) || "each", reorderLevel: reorder, cost, supplier: get("supplier").slice(0, 80) || null, store, qty: store ? qty : null });
  }
  return { rows, problems, tooMany: false };
}

export const IMPORT_TEMPLATE = "Name,SKU,Kind,Unit,Reorder level,Unit cost,Supplier,Store,Quantity\nSmoke alarm (mains),SA-100,supply,each,10,12.50,Fire Safety Direct,Main warehouse,40\nBoiler pump,BP-220,part,each,2,85,Heating Parts Ltd,Main warehouse,6\nMoisture meter,MM-01,tool,each,,,,Van 1,1\n";
