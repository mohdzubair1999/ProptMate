import { addressMatches, cleanPc } from "./addressMatch";
import { countryFromIso, countryFromName } from "./licensing/countries";
import { areaChecks, emptyArea, readAreaFromPostcode, type Area } from "./areaInfo";
import { findInRegister, MAX_REGISTER_BYTES, parseRegisterDate, parseSources, type RegisterHit } from "./hmoRegister";

// Looks up what is publicly known about an address. Every source is optional: one that is down, unconfigured or has no match simply
// leaves its part empty, and the result says which sources answered. Nothing here throws.

export type Fetch = typeof fetch;
export type Lookup = {
  country: string | null; // GB-ENG, FR...
  localAuthority: string | null; localAuthorityCode: string | null;
  city: string | null; postcode: string | null; lat: number | null; lng: number | null;
  epc: { rating: string | null; floorAreaM2: number | null; propertyType: string | null; builtForm: string | null; ageBand: string | null; date: string | null; rooms: number | null } | null;
  sales: { price: number; date: string; type: string | null }[];
  register: (RegisterHit & { expiryIso: string | null; startIso: string | null; source: string }) | null;
  area: Area | null; // ward, planning designations and nearby incidents
  sources: { name: string; ok: boolean; note?: string }[];
};
const empty = (): Lookup => ({ country: null, localAuthority: null, localAuthorityCode: null, city: null, postcode: null, lat: null, lng: null, epc: null, sales: [], register: null, area: null, sources: [] });
const T = 7000;
const get = async (f: Fetch, url: string, headers: Record<string, string> = {}) => f(url, { headers, signal: AbortSignal.timeout(T) });

export const UK_POSTCODE = /^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/i;

async function postcodeInfo(f: Fetch, pc: string, out: Lookup) {
  try {
    const r = await get(f, `https://api.postcodes.io/postcodes/${encodeURIComponent(cleanPc(pc))}`);
    if (!r.ok) { out.sources.push({ name: "Postcode (postcodes.io)", ok: false, note: "postcode not found" }); return; }
    const x: any = (await r.json())?.result;
    out.country = countryFromName(x?.country) ?? out.country;
    out.localAuthority = typeof x?.admin_district === "string" ? x.admin_district : null;
    out.localAuthorityCode = typeof x?.codes?.admin_district === "string" ? x.codes.admin_district : null;
    out.postcode = typeof x?.postcode === "string" ? x.postcode : pc;
    if (typeof x?.latitude === "number") { out.lat = x.latitude; out.lng = x.longitude; }
    out.area = readAreaFromPostcode(x, emptyArea());
    out.city = out.city ?? (typeof x?.admin_district === "string" ? x.admin_district : null);
    out.sources.push({ name: "Postcode (postcodes.io)", ok: true });
  } catch { out.sources.push({ name: "Postcode (postcodes.io)", ok: false, note: "not reachable" }); }
}

// England and Wales energy certificates. Two services exist: the NEW register (get-energy-performance-data.communities.gov.uk, which replaced the old
// one in 2025) used with one bearer token in EPC_API_KEY, and the OLD open-data service, used only if EPC_API_EMAIL is also set. The new service's
// field names are read tolerantly (any of kebab-case, snake_case or camelCase) because they could not be checked against its documentation.
const flat = (o: any): Record<string, any> => { const out: Record<string, any> = {}; if (o && typeof o === "object") for (const [k, v] of Object.entries(o)) { if (v && typeof v === "object" && !Array.isArray(v)) Object.assign(out, flat(v)); out[k.toLowerCase().replace(/[^a-z0-9]/g, "")] = v; } return out; };
const pick = (f: Record<string, any>, ...names: string[]) => { for (const n of names) { const v = f[n.toLowerCase().replace(/[^a-z0-9]/g, "")]; if (v !== undefined && v !== null && v !== "" && typeof v !== "object") return v; } return null; };
export function readEpcRow(row: any) {
  const f = flat(row);
  const address = [pick(f, "address", "addressLine1", "address1"), pick(f, "addressLine2", "address2"), pick(f, "addressLine3", "address3"), pick(f, "posttown", "town")].filter(Boolean).join(", ");
  const area = parseFloat(String(pick(f, "totalFloorArea", "floorArea") ?? "")), rooms = parseInt(String(pick(f, "numberHabitableRooms", "habitableRooms") ?? ""), 10);
  return { address, date: String(pick(f, "lodgementDate", "registrationDate", "inspectionDate", "dateOfCertificate") ?? ""), rating: (pick(f, "currentEnergyRating", "currentEnergyEfficiencyBand", "energyRating", "energyBand", "currentEnergyBand") as string | null), floorAreaM2: Number.isFinite(area) ? area : null, propertyType: (pick(f, "propertyType") as string | null), builtForm: (pick(f, "builtForm") as string | null), ageBand: (pick(f, "constructionAgeBand", "ageBand") as string | null), rooms: Number.isFinite(rooms) ? rooms : null };
}
async function epcInfo(f: Fetch, address: string, pc: string, out: Lookup, env: Record<string, string | undefined>) {
  const useOld = !!(env.EPC_API_EMAIL && env.EPC_API_KEY);
  if (!env.EPC_API_KEY) { out.sources.push({ name: "Energy certificate (EPC)", ok: false, note: "not set up (needs a free EPC API key)" }); return; }
  try {
    const url = useOld ? `https://epc.opendatacommunities.org/api/v1/domestic/search?postcode=${encodeURIComponent(pc)}&size=200` : `https://api.get-energy-performance-data.communities.gov.uk/api/domestic/search?postcode=${encodeURIComponent(pc)}`;
    const auth = useOld ? "Basic " + Buffer.from(`${env.EPC_API_EMAIL}:${env.EPC_API_KEY}`).toString("base64") : `Bearer ${env.EPC_API_KEY}`;
    const r = await get(f, url, { Accept: "application/json", Authorization: auth });
    if (!r.ok) { out.sources.push({ name: "Energy certificate (EPC)", ok: false, note: r.status === 401 || r.status === 403 ? "the EPC key was not accepted" : `service answered ${r.status}` }); return; }
    const body: any = await r.json();
    const list: any[] = Array.isArray(body) ? body : body?.rows ?? body?.data ?? body?.results ?? body?.certificates ?? [];
    const parsed = list.map(readEpcRow);
    // the service answered with something we cannot read: say which field names it used, so it can be fixed in minutes
    if (list.length && parsed.every((x) => !x.address)) {
      const seen = Object.keys(list[0] && typeof list[0] === "object" ? list[0] : {}).slice(0, 14).join(", ");
      out.sources.push({ name: "Energy certificate (EPC)", ok: false, note: `answered, but its fields were not recognised (saw: ${seen || "nothing"})` }); return;
    }
    const rows = parsed.filter((x) => x.address && addressMatches(address, x.address)).sort((a, b) => b.date.localeCompare(a.date));
    const mine = rows[0];
    if (!mine) { out.sources.push({ name: "Energy certificate (EPC)", ok: true, note: "no certificate matched this address" }); return; }
    out.epc = { rating: mine.rating, floorAreaM2: mine.floorAreaM2, propertyType: mine.propertyType, builtForm: mine.builtForm, ageBand: mine.ageBand, date: mine.date || null, rooms: mine.rooms };
    out.sources.push({ name: "Energy certificate (EPC)", ok: true, note: mine.rating ? undefined : "a certificate was found but its rating could not be read" });
  } catch { out.sources.push({ name: "Energy certificate (EPC)", ok: false, note: "not reachable" }); }
}

// HM Land Registry Price Paid Data (England and Wales), open data, no key.
async function salesInfo(f: Fetch, address: string, pc: string, out: Lookup) {
  try {
    const r = await get(f, `https://landregistry.data.gov.uk/data/ppi/transaction-record.json?propertyAddress.postcode=${encodeURIComponent(pc.toUpperCase().replace(/\s+/g, " ").trim())}&_pageSize=100&_sort=-transactionDate`, { Accept: "application/json" });
    if (!r.ok) { out.sources.push({ name: "Sold prices (Land Registry)", ok: false, note: `service answered ${r.status}` }); return; }
    const items: any[] = (await r.json())?.result?.items ?? [];
    for (const it of items) {
      const a = it?.propertyAddress ?? {};
      const line = [a.saon, a.paon, a.street].filter(Boolean).join(" ");
      if (!addressMatches(address, line)) continue;
      const price = Number(it?.pricePaid), date = String(it?.transactionDate ?? "").slice(0, 10);
      if (Number.isFinite(price) && /^\d{4}-\d{2}-\d{2}$/.test(date)) out.sales.push({ price, date, type: it?.propertyType?.label?.[0]?._value ?? null });
    }
    out.sources.push({ name: "Sold prices (Land Registry)", ok: true, note: out.sales.length ? undefined : "no sale matched this address" });
  } catch { out.sources.push({ name: "Sold prices (Land Registry)", ok: false, note: "not reachable" }); }
}

function ownRegisterInfo(regs: OwnRegister[], address: string, pc: string | null, out: Lookup) {
  for (const r of regs) {
    if (r.councilCode && out.localAuthorityCode && r.councilCode !== out.localAuthorityCode) continue;
    const hit = findInRegister(r.csv, address, pc);
    if (hit) { out.register = { ...hit, expiryIso: parseRegisterDate(hit.expiry), startIso: parseRegisterDate(hit.start), source: r.name }; out.sources.push({ name: `Register: ${r.name}`, ok: true }); return true; }
  }
  if (regs.length) out.sources.push({ name: "Your licence registers", ok: true, note: "address not found on them" });
  return false;
}

async function areaOf(f: Fetch, out: Lookup) { if (!out.area) out.area = emptyArea(); await areaChecks(f, { lat: out.lat, lng: out.lng, country: out.country }, out.area, out.sources); }

async function registerInfo(f: Fetch, address: string, pc: string, out: Lookup, env: Record<string, string | undefined>) {
  const url = out.localAuthorityCode ? parseSources(env.HMO_REGISTER_URLS)[out.localAuthorityCode] : undefined;
  if (!url) { out.sources.push({ name: "Council licence register", ok: false, note: "this council's register has not been added yet (Settings, Licence registers)" }); return; }
  try {
    const r = await get(f, url, { Accept: "text/csv" });
    if (!r.ok) { out.sources.push({ name: "Council licence register", ok: false, note: `answered ${r.status}` }); return; }
    const len = Number(r.headers.get("content-length") ?? 0);
    if (len > MAX_REGISTER_BYTES) { out.sources.push({ name: "Council licence register", ok: false, note: "file too large" }); return; }
    const text = (await r.text()).slice(0, MAX_REGISTER_BYTES);
    const hit = findInRegister(text, address, pc);
    if (hit) out.register = { ...hit, expiryIso: parseRegisterDate(hit.expiry), startIso: parseRegisterDate(hit.start), source: url };
    out.sources.push({ name: "Council licence register", ok: true, note: hit ? undefined : "not found on the register file" });
  } catch { out.sources.push({ name: "Council licence register", ok: false, note: "not reachable" }); }
}

// outside the UK: OpenStreetMap's address search (one request, with the identification its usage policy asks for)
async function osmInfo(f: Fetch, address: string, out: Lookup) {
  try {
    const r = await get(f, `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(address)}&format=jsonv2&addressdetails=1&limit=1`, { "User-Agent": "ProptMate/1.0 (https://proptmate.zkmholdingslimited.com)", Accept: "application/json" });
    if (!r.ok) { out.sources.push({ name: "Address (OpenStreetMap)", ok: false, note: `answered ${r.status}` }); return; }
    const x: any = (await r.json())?.[0];
    if (!x) { out.sources.push({ name: "Address (OpenStreetMap)", ok: true, note: "address not found" }); return; }
    const a = x.address ?? {};
    out.country = countryFromIso(String(a.country_code ?? "").toUpperCase()) ?? (a.country_code ? "OTHER" : null);
    if (String(a.country_code).toLowerCase() === "gb") out.country = countryFromName(a.state) ?? "GB-ENG";
    out.city = a.city ?? a.town ?? a.village ?? a.municipality ?? null;
    out.postcode = a.postcode ?? null; out.localAuthority = a.county ?? a.state ?? a.city ?? null;
    out.lat = Number.isFinite(+x.lat) ? +x.lat : null; out.lng = Number.isFinite(+x.lon) ? +x.lon : null;
    out.sources.push({ name: "Address (OpenStreetMap)", ok: true });
  } catch { out.sources.push({ name: "Address (OpenStreetMap)", ok: false, note: "not reachable" }); }
}

export type OwnRegister = { name: string; councilCode: string | null; csv: string };
export async function lookupProperty(input: { address: string; postcode?: string | null; country?: string | null; registers?: OwnRegister[] }, f: Fetch = fetch, env: Record<string, string | undefined> = process.env): Promise<Lookup> {
  const out = empty();
  const address = input.address.trim().slice(0, 200), pc = (input.postcode ?? "").trim().slice(0, 12);
  const regs = input.registers ?? [];
  const wantsUk = !input.country || input.country.startsWith("GB");
  const typedPc = UK_POSTCODE.test(pc) ? pc : (address.match(/[A-Za-z]{1,2}\d[A-Za-z\d]?\s*\d[A-Za-z]{2}\s*$/)?.[0] ?? "");
  if (wantsUk && typedPc) {
    await postcodeInfo(f, typedPc, out);
    const foundOwn = ownRegisterInfo(regs, address, typedPc, out);
    if (out.country === "GB-ENG" || out.country === "GB-WLS") await Promise.all([areaOf(f, out),epcInfo(f, address, typedPc, out, env), salesInfo(f, address, typedPc, out), foundOwn ? Promise.resolve() : registerInfo(f, address, typedPc, out, env)]);
    else if (out.country) { out.sources.push({ name: "Energy certificate and sold prices", ok: false, note: "only available for England and Wales" }); await areaOf(f, out); }
    else if (!foundOwn) await registerInfo(f, address, typedPc, out, env);
  } else {
    await osmInfo(f, address, out);
    ownRegisterInfo(regs, address, out.postcode, out);
  }
  return out;
}
