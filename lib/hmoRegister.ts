import { addressMatches, cleanPc } from "./addressMatch";

// Some councils publish their HMO (or selective) licence register as an open CSV file. There is no national list of these files, so the
// addresses of the ones to use are set by whoever runs ProptMate in HMO_REGISTER_URLS, as JSON from council code to file address:
//   {"E09000007":"https://example.gov.uk/hmo-register.csv"}
// Only https addresses are fetched and the file is capped in size. Nothing here ever invents a licence: no match means "not found on the
// register we could read", which is different from "no licence".

export const MAX_REGISTER_BYTES = 8_000_000;

export function parseSources(raw: string | undefined): Record<string, string> {
  try {
    const o = JSON.parse(raw || "{}");
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(o ?? {})) if (/^[A-Z]\d{8}$/.test(k) && typeof v === "string" && /^https:\/\//.test(v)) out[k] = v;
    return out;
  } catch { return {}; }
}

// small CSV reader: quotes, doubled quotes, line breaks in cells, comma or semicolon or tab
export function readCsv(text: string): string[][] {
  const s = text.replace(/^﻿/, "");
  const first = s.slice(0, s.search(/\r?\n|$/));
  const sep = [",", ";", "\t"].map((c) => [c, first.split(c).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const rows: string[][] = []; let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (q) { if (ch === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
    else if (ch === '"') q = true;
    else if (ch === sep) { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") { if (ch === "\r" && s[i + 1] === "\n") i++; row.push(cell); cell = ""; if (row.some((c) => c.trim())) rows.push(row); row = []; }
    else cell += ch;
  }
  row.push(cell); if (row.some((c) => c.trim())) rows.push(row);
  return rows;
}

const first = (header: string[], used: Set<number>, ok: RegExp, not?: RegExp) => { const k = header.findIndex((h, n) => !used.has(n) && ok.test(h) && !(not && not.test(h))); if (k >= 0) used.add(k); return k; };
export type RegisterHit = { type: string | null; number: string | null; start: string | null; expiry: string | null; maxOccupants: number | null; holder: string | null; row: number };

// Finds the register line for an address. Column names differ between councils (and countries), so the columns are found by their names,
// each column used for one purpose only, and the property's address is never confused with the licence holder's address or the property TYPE.
type Cols = { iAddr: number; iPc: number; iEnd: number; iStart: number; iMax: number; iType: number; iHolder: number; iNum: number };
function registerColumns(rows: string[][]): Cols {
  const h = rows[0].map((x) => x.toLowerCase().trim());
  const used = new Set<number>();
  const WHO = /holder|licensee|owner|applicant|agent|manager|landlord|contact/;
  const iAddr = first(h, used, /address|adresse|direcci|indirizzo|adres/, WHO) >= 0 ? [...used][used.size - 1] : first(h, used, /premises|property|location|street/, /type|holder|licensee|owner|applicant|agent|manager|use/);
  const iPc = first(h, used, /post ?code|zip|postal|cap\b|plz|code postal/, WHO);
  const iEnd = first(h, used, /expir|end date|valid (to|until)|until|ends|finish|vence|ablauf|scad/);
  const iStart = first(h, used, /start|commence|issue|valid from|granted|from date|begin|inicio|beginn/);
  const iMax = first(h, used, /max.*(occup|person|people|resident|sleep)|occupan|persons|people|households/);
  const iType = first(h, used, /type|scheme|category|class/, /property type|building type/);
  const iHolder = first(h, used, WHO);
  const iNum = first(h, used, /licen[cs]e|registration|permit|hmo|reference|\bref\b|number|\bnum\b|\bno\b|numéro|numero|nummer|número|id$/);
  return { iAddr, iPc, iEnd, iStart, iMax, iType, iHolder, iNum };
}
const hitFrom = (c: string[], k: Cols, r: number): RegisterHit => {
  const max = k.iMax >= 0 ? parseInt(c[k.iMax] ?? "", 10) : NaN;
  return { type: k.iType >= 0 ? (c[k.iType] || null) : null, number: k.iNum >= 0 ? (c[k.iNum] || null) : null, start: k.iStart >= 0 ? (c[k.iStart] || null) : null, expiry: k.iEnd >= 0 ? (c[k.iEnd] || null) : null, maxOccupants: Number.isFinite(max) ? max : null, holder: k.iHolder >= 0 ? (c[k.iHolder] || null) : null, row: r + 1 };
};
const rowPostcode = (c: string[], k: Cols) => (k.iPc >= 0 ? cleanPc(c[k.iPc]) : "") || cleanPc((c[k.iAddr] ?? "").match(/[A-Za-z]{1,2}\d[A-Za-z\d]?\s*\d[A-Za-z]{2}/)?.[0]);

// Every licensed address a register lists for ONE postcode. This is what lets a postcode be searched and every home on it shown with its licence.
export function listRegisterForPostcode(csv: string, postcode: string): { address: string; hit: RegisterHit }[] {
  const rows = readCsv(csv);
  if (rows.length < 2) return [];
  const k = registerColumns(rows);
  const want = cleanPc(postcode);
  if (k.iAddr < 0 || !want) return [];
  const out: { address: string; hit: RegisterHit }[] = [];
  for (let r = 1; r < rows.length; r++) {
    const c = rows[r];
    if (rowPostcode(c, k) !== want) continue;
    const address = (c[k.iAddr] ?? "").replace(/\s+/g, " ").trim();
    if (address) out.push({ address, hit: hitFrom(c, k, r) });
  }
  return out;
}

export function findInRegister(csv: string, address: string, postcode: string | null): RegisterHit | null {
  const rows = readCsv(csv);
  if (rows.length < 2) return null;
  const k = registerColumns(rows);
  const { iAddr, iPc } = k;
  if (iAddr < 0) return null;
  const want = cleanPc(postcode);
  for (let r = 1; r < rows.length; r++) {
    const c = rows[r], a = c[iAddr] ?? "";
    const pcCell = rowPostcode(c, k);
    if (want && pcCell && pcCell !== want) continue;
    if (!addressMatches(address, a)) continue;
    return hitFrom(c, k, r);
  }
  return null;
}

// "31/12/2027", "2027-12-31", "31 Dec 2027" -> ISO date, else null
export function parseRegisterDate(v: string | null): string | null {
  if (!v) return null;
  const t = v.trim();
  let m = t.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return ok(+m[1], +m[2], +m[3]);
  m = t.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})/); if (m) return ok(+m[3], +m[2], +m[1]);
  const d = new Date(`${t} UTC`); return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
}
function ok(y: number, mo: number, d: number): string | null { const dt = new Date(Date.UTC(y, mo - 1, d)); return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d ? dt.toISOString().slice(0, 10) : null; }
