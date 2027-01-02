import { cleanPc } from "./addressMatch";
import { listRegisterForPostcode, parseRegisterDate } from "./hmoRegister";
import { UK_POSTCODE, readEpcRow, type Fetch, type OwnRegister } from "./propertyLookup";

// "Type a postcode, pick your address." There is no free, complete list of every address in a postcode (that list, the Royal Mail PAF file, is
// licensed). So the list is BUILT from every source that is free or already the company's own, merged so each home appears once:
//   1. the energy certificate register (every home that has had a certificate: most homes)    needs the EPC key
//   2. HM Land Registry sold prices (every home sold since 1995)                              open, no key
//   3. the company's own licence registers (every licensed home, even one with no certificate)  the company's own files
//   4. the company's own saved properties
//   5. OPTIONAL: a paid complete address service (Ideal Postcodes or getAddress), used when its key is set   gives the full list
// Nothing here throws, and a source that is down simply adds nothing; the result says which sources answered.

export type Candidate = {
  line: string; // "Flat 2, 14 High Street"
  postcode: string;
  town: string | null;
  sources: string[]; // which sources listed it
  epcRating: string | null;
  licence: { type: string | null; number: string | null; expiryIso: string | null; source: string } | null;
  propertyId: string | null; // already saved in this company
};
export type FinderResult = { postcode: string | null; candidates: Candidate[]; sources: { name: string; ok: boolean; note?: string }[]; complete: boolean };
export type OwnProperty = { id: string; address: string; postcode: string | null; city: string | null };

const T = 7000;
const get = (f: Fetch, url: string, headers: Record<string, string> = {}) => f(url, { headers, signal: AbortSignal.timeout(T) });
const POSTCODE_ANYWHERE = /\b([A-Za-z]{1,2}\d[A-Za-z\d]?)\s*(\d[A-Za-z]{2})\b/;

export function postcodeIn(text: string): string | null {
  const m = String(text ?? "").match(POSTCODE_ANYWHERE);
  return m ? `${m[1].toUpperCase()} ${m[2].toUpperCase()}` : null;
}
export const looksLikePostcode = (t: string) => UK_POSTCODE.test(String(t ?? "").trim());
// "HP2" or "HP2 4" is being typed: a part of a postcode, not yet one
export const looksLikePartialPostcode = (t: string) => /^[A-Za-z]{1,2}\d[A-Za-z\d]?(\s*\d?[A-Za-z]{0,2})?$/.test(String(t ?? "").trim()) && !looksLikePostcode(t);

const tidyCase = (s: string) => s.toLowerCase().replace(/(^|[\s,/-])([a-z])/g, (_, a, b) => a + b.toUpperCase()).replace(/\b(Uk|Hmo)\b/g, (x) => x.toUpperCase());
const clean = (s: unknown) => String(s ?? "").replace(/\s+/g, " ").replace(/\s+,/g, ",").replace(/^[,\s]+|[,\s]+$/g, "").trim();

// The same home is written differently by each source ("FLAT 2, 14 HIGH STREET" / "Flat 2 14 High St"): this key is the same for all of them.
const STREET_WORDS: Record<string, string> = { ST: "STREET", RD: "ROAD", AVE: "AVENUE", AV: "AVENUE", LN: "LANE", DR: "DRIVE", CT: "COURT", CL: "CLOSE", GDNS: "GARDENS", PL: "PLACE", SQ: "SQUARE", TER: "TERRACE", CRES: "CRESCENT", APT: "FLAT", APARTMENT: "FLAT" };
export function addressKey(line: string, postcode?: string | null, towns?: string | string[] | Set<string> | null): string {
  const s = String(line ?? "").toUpperCase().replace(/[^A-Z0-9\s]/g, " ");
  const pc = cleanPc(postcode);
  let toks = s.split(/\s+/).filter(Boolean).map((t) => STREET_WORDS[t] ?? t).filter((t) => t !== "FLAT" && t !== "THE");
  toks = toks.filter((t) => !(pc && (t === pc.slice(0, -3) || t === pc.slice(-3) || t === pc)));
  // a town at the END of the address ("14 High Street, Hemel Hempstead") is not part of the home's own name; a street that happens to share a word with the town is left alone
  const townWords = new Set((towns instanceof Set ? [...towns] : Array.isArray(towns) ? towns : [towns ?? ""]).flatMap((t) => String(t).toUpperCase().replace(/[^A-Z0-9\s]/g, " ").split(/\s+/)).filter(Boolean));
  while (toks.length > 2 && townWords.has(toks[toks.length - 1]) && !/\d/.test(toks[toks.length - 1])) toks.pop();
  return toks.join(" ");
}

// natural order: street, then house number, then flat
function sortKey(c: Candidate): [string, number, string, string] {
  const l = c.line.toUpperCase();
  const flat = l.match(/^(?:FLAT|APARTMENT|APT|UNIT|ROOM)\s*(\w+)/)?.[1] ?? "";
  const rest = l.replace(/^(?:FLAT|APARTMENT|APT|UNIT|ROOM)\s*\w+[,\s]*/, "");
  const num = parseInt(rest.match(/\d+/)?.[0] ?? "0", 10);
  const street = rest.replace(/^[\d\s\w]{0,6}?\d+[A-Z]?\s+/, "").trim();
  return [street, num, rest.match(/\d+([A-Z])/)?.[1] ?? "", flat.padStart(5, "0")];
}
export function sortCandidates(list: Candidate[]): Candidate[] {
  return [...list].sort((a, b) => { const x = sortKey(a), y = sortKey(b); return x[0].localeCompare(y[0]) || x[1] - y[1] || x[2].localeCompare(y[2]) || x[3].localeCompare(y[3]); });
}

type Raw = { line: string; town?: string | null; source: string; epcRating?: string | null; licence?: Candidate["licence"]; propertyId?: string | null };

export function mergeCandidates(raws: Raw[], postcode: string): Candidate[] {
  const map = new Map<string, Candidate>();
  const towns = new Set(raws.map((r) => clean(r.town)).filter(Boolean));
  const townTail = towns.size ? new RegExp(`,\\s*(?:${[...towns].map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})\\s*$`, "i") : null;
  const pcTail = new RegExp(`[,\\s]*${postcode.replace(/\s+/, "\\s*")}\\s*$`, "i");
  for (const r of raws) {
    let line = clean(r.line).replace(pcTail, "");
    if (townTail) line = line.replace(townTail, "");
    line = clean(line);
    if (!line) continue;
    const key = addressKey(line, postcode, towns);
    if (!key || !/\d|[A-Z]{3}/.test(key)) continue;
    const have = map.get(key);
    if (!have) { map.set(key, { line: /[a-z]/.test(line) ? line : tidyCase(line), postcode, town: r.town ? clean(r.town) : null, sources: [r.source], epcRating: r.epcRating ?? null, licence: r.licence ?? null, propertyId: r.propertyId ?? null }); continue; }
    if (!have.sources.includes(r.source)) have.sources.push(r.source);
    if (!have.epcRating && r.epcRating) have.epcRating = r.epcRating;
    if (!have.licence && r.licence) have.licence = r.licence;
    if (!have.propertyId && r.propertyId) have.propertyId = r.propertyId;
    if (!have.town && r.town) have.town = clean(r.town);
    // prefer the mixed-case spelling, and the longer, more complete one
    if (/[a-z]/.test(line) && (!/[a-z]/.test(have.line) || line.length > have.line.length)) have.line = line;
  }
  return sortCandidates([...map.values()]);
}

async function epcRaws(f: Fetch, pc: string, env: Record<string, string | undefined>, notes: FinderResult["sources"]): Promise<Raw[]> {
  if (!env.EPC_API_KEY) { notes.push({ name: "Energy certificates", ok: false, note: "not set up (needs the free EPC key)" }); return []; }
  try {
    const useOld = !!(env.EPC_API_EMAIL && env.EPC_API_KEY);
    const url = useOld ? `https://epc.opendatacommunities.org/api/v1/domestic/search?postcode=${encodeURIComponent(pc)}&size=200` : `https://api.get-energy-performance-data.communities.gov.uk/api/domestic/search?postcode=${encodeURIComponent(pc)}`;
    const auth = useOld ? "Basic " + Buffer.from(`${env.EPC_API_EMAIL}:${env.EPC_API_KEY}`).toString("base64") : `Bearer ${env.EPC_API_KEY}`;
    const r = await get(f, url, { Accept: "application/json", Authorization: auth });
    if (!r.ok) { notes.push({ name: "Energy certificates", ok: false, note: r.status === 401 || r.status === 403 ? "the EPC key was not accepted" : `answered ${r.status}` }); return []; }
    const body: any = await r.json();
    const list: any[] = Array.isArray(body) ? body : body?.rows ?? body?.data ?? body?.results ?? body?.certificates ?? [];
    const rows = list.map(readEpcRow).filter((x) => x.address);
    notes.push({ name: "Energy certificates", ok: true, note: rows.length ? undefined : "none listed for this postcode" });
    // newest certificate first, so the rating shown is the latest one
    return rows.sort((a, b) => b.date.localeCompare(a.date)).map((x) => ({ line: x.address, source: "EPC", epcRating: x.rating }));
  } catch { notes.push({ name: "Energy certificates", ok: false, note: "not reachable" }); return []; }
}

async function soldRaws(f: Fetch, pc: string, notes: FinderResult["sources"]): Promise<Raw[]> {
  try {
    const r = await get(f, `https://landregistry.data.gov.uk/data/ppi/transaction-record.json?propertyAddress.postcode=${encodeURIComponent(pc)}&_pageSize=200`, { Accept: "application/json" });
    if (!r.ok) { notes.push({ name: "Sold prices (Land Registry)", ok: false, note: `answered ${r.status}` }); return []; }
    const items: any[] = (await r.json())?.result?.items ?? [];
    const out: Raw[] = items.map((it) => { const a = it?.propertyAddress ?? {}; return { line: [a.saon, [a.paon, a.street].filter(Boolean).join(" ")].filter(Boolean).join(", "), town: a.town ?? null, source: "Sold prices" }; });
    notes.push({ name: "Sold prices (Land Registry)", ok: true, note: out.length ? undefined : "none listed for this postcode" });
    return out;
  } catch { notes.push({ name: "Sold prices (Land Registry)", ok: false, note: "not reachable" }); return []; }
}

// A paid, complete list, used only when its key is set. Field names are read tolerantly; a service that answers in a shape not understood adds nothing and says so.
async function paidRaws(f: Fetch, pc: string, env: Record<string, string | undefined>, notes: FinderResult["sources"]): Promise<{ raws: Raw[]; used: boolean }> {
  try {
    if (env.IDEAL_POSTCODES_KEY) {
      const r = await get(f, `https://api.ideal-postcodes.co.uk/v1/postcodes/${encodeURIComponent(cleanPc(pc))}?api_key=${encodeURIComponent(env.IDEAL_POSTCODES_KEY)}`, { Accept: "application/json" });
      if (!r.ok) { notes.push({ name: "Complete address list (Ideal Postcodes)", ok: false, note: r.status === 401 || r.status === 402 || r.status === 403 ? "the key was not accepted or has no credit" : `answered ${r.status}` }); return { raws: [], used: false }; }
      const list: any[] = (await r.json())?.result ?? [];
      const raws = list.map((a) => ({ line: [a.line_1, a.line_2, a.line_3].map(clean).filter(Boolean).join(", "), town: a.post_town ?? null, source: "Address service" }));
      notes.push({ name: "Complete address list (Ideal Postcodes)", ok: true, note: raws.length ? undefined : "none listed" });
      return { raws, used: raws.length > 0 };
    }
    if (env.GETADDRESS_KEY) {
      const r = await get(f, `https://api.getAddress.io/find/${encodeURIComponent(cleanPc(pc))}?api-key=${encodeURIComponent(env.GETADDRESS_KEY)}&expand=true`, { Accept: "application/json" });
      if (!r.ok) { notes.push({ name: "Complete address list (getAddress)", ok: false, note: r.status === 401 || r.status === 403 ? "the key was not accepted" : `answered ${r.status}` }); return { raws: [], used: false }; }
      const list: any[] = (await r.json())?.addresses ?? [];
      const raws = list.map((a) => (typeof a === "string" ? { line: a.split(",").map(clean).filter(Boolean).slice(0, -2).join(", "), source: "Address service" } : { line: [a.line_1, a.line_2, a.line_3].map(clean).filter(Boolean).join(", "), town: a.town_or_city ?? null, source: "Address service" }));
      notes.push({ name: "Complete address list (getAddress)", ok: true, note: raws.length ? undefined : "none listed" });
      return { raws, used: raws.length > 0 };
    }
  } catch { notes.push({ name: "Complete address list", ok: false, note: "not reachable" }); }
  return { raws: [], used: false };
}

export function registerRaws(registers: OwnRegister[], pc: string, councilCode: string | null, notes: FinderResult["sources"]): Raw[] {
  const out: Raw[] = [];
  let read = 0;
  for (const reg of registers) {
    if (reg.councilCode && councilCode && reg.councilCode !== councilCode) continue;
    read++;
    for (const row of listRegisterForPostcode(reg.csv, pc)) out.push({ line: row.address.replace(new RegExp(`[,\\s]*${pc.replace(/\s+/, "\\s*")}\\s*$`, "i"), ""), source: "Licence register", licence: { type: row.hit.type, number: row.hit.number, expiryIso: parseRegisterDate(row.hit.expiry), source: reg.name } });
  }
  if (!registers.length) notes.push({ name: "Your licence registers", ok: false, note: "none added yet (Settings, Licence registers)" });
  else if (!read) notes.push({ name: "Your licence registers", ok: true, note: "none of them covers this council" });
  else notes.push({ name: "Your licence registers", ok: true, note: out.length ? undefined : "no licensed home listed on this postcode" });
  return out;
}

export async function findByPostcode(input: { postcode: string; registers?: OwnRegister[]; own?: OwnProperty[]; councilCode?: string | null }, f: Fetch = fetch, env: Record<string, string | undefined> = process.env): Promise<FinderResult> {
  const pc = postcodeIn(input.postcode);
  const notes: FinderResult["sources"] = [];
  if (!pc) return { postcode: null, candidates: [], sources: [{ name: "Postcode", ok: false, note: "that does not look like a UK postcode" }], complete: false };
  let council = input.councilCode ?? null;
  if (council === null) {
    try { const r = await get(f, `https://api.postcodes.io/postcodes/${encodeURIComponent(cleanPc(pc))}`); if (r.ok) { const c = (await r.json())?.result?.codes?.admin_district; if (typeof c === "string") council = c; } else notes.push({ name: "Postcode", ok: false, note: "postcode not found" }); } catch { /* the register filter then simply uses every register */ }
  }
  const [paid, epc, sold] = await Promise.all([paidRaws(f, pc, env, notes), epcRaws(f, pc, env, notes), soldRaws(f, pc, notes)]);
  const regs = registerRaws(input.registers ?? [], pc, council, notes);
  const own: Raw[] = (input.own ?? []).filter((p) => cleanPc(p.postcode) === cleanPc(pc)).map((p) => ({ line: p.address, town: p.city, source: "Your properties", propertyId: p.id }));
  return { postcode: pc, candidates: mergeCandidates([...paid.raws, ...epc, ...sold, ...regs, ...own], pc), sources: notes, complete: paid.used };
}

// ---- searching without a full postcode ----
// Typing "14 high street hemel" finds candidate places (with their postcodes) through OpenStreetMap's address search; typing a part of a postcode ("HP2 4")
// finds the postcodes that begin with it. Either way the person picks one and the full list for that postcode follows.
export type Place = { label: string; postcode: string | null };
export async function searchPlaces(query: string, f: Fetch = fetch): Promise<{ places: Place[]; note?: string }> {
  const q = clean(query).slice(0, 120);
  if (q.length < 3) return { places: [] };
  try {
    if (looksLikePartialPostcode(q) && cleanPc(q).length >= 2) {
      const r = await get(f, `https://api.postcodes.io/postcodes?q=${encodeURIComponent(q)}&limit=8`);
      if (r.ok) { const list: any[] = (await r.json())?.result ?? []; return { places: list.filter((x) => typeof x?.postcode === "string").map((x) => ({ label: `${x.postcode}${x.admin_district ? `, ${x.admin_district}` : ""}`, postcode: x.postcode })) }; }
    }
    const r = await get(f, `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=jsonv2&addressdetails=1&limit=8&countrycodes=gb`, { "User-Agent": "ProptMate/1.0 (https://proptmate.zkmholdingslimited.com)", Accept: "application/json" });
    if (!r.ok) return { places: [], note: `address search answered ${r.status}` };
    const list: any[] = (await r.json()) ?? [];
    const seen = new Set<string>();
    const places: Place[] = [];
    for (const x of list) {
      const a = x?.address ?? {};
      const line = [a.house_number && a.road ? `${a.house_number} ${a.road}` : a.road ?? x?.name, a.suburb ?? a.neighbourhood, a.city ?? a.town ?? a.village].map(clean).filter(Boolean).join(", ");
      const pc = typeof a.postcode === "string" ? postcodeIn(a.postcode) : null;
      const label = `${line}${pc ? `, ${pc}` : ""}`;
      if (!line || seen.has(label)) continue;
      seen.add(label); places.push({ label, postcode: pc });
    }
    return { places };
  } catch { return { places: [], note: "the address search is not reachable" }; }
}

// Narrows a postcode's list by what was typed after it ("HP2 4AA 14" shows only the 14s).
export function narrow(candidates: Candidate[], typed: string, postcode: string | null): Candidate[] {
  const words = String(typed ?? "").toUpperCase().replace(postcode ? new RegExp(postcode.replace(/\s+/, "\\s*"), "i") : /$^/, " ").replace(/[^A-Z0-9\s]/g, " ").split(/\s+/).filter(Boolean);
  if (!words.length) return candidates;
  return candidates.filter((c) => { const hay = ` ${c.line.toUpperCase().replace(/[^A-Z0-9\s]/g, " ")} `; return words.every((w) => hay.includes(` ${w}`) ); });
}
