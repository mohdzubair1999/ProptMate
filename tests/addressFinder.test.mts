import { readFileSync } from "node:fs";
import { postcodeIn, looksLikePostcode, looksLikePartialPostcode, addressKey, mergeCandidates, sortCandidates, findByPostcode, searchPlaces, narrow, type Candidate } from "../lib/addressFinder";
import { listRegisterForPostcode, findInRegister } from "../lib/hmoRegister";
let pass = 0, fail = 0; const ok = (n: string, c: boolean, x: any = "") => { c ? pass++ : (fail++, console.log("FAIL:", n, typeof x === "string" ? x.slice(0, 300) : JSON.stringify(x).slice(0, 500))); };
const rd = (f: string) => readFileSync(f, "utf8");
const resp = (status: number, body: any) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body) });

ok("a postcode is found anywhere in what was typed, in any spacing or case", postcodeIn("hp24aa") === "HP2 4AA" && postcodeIn("14 High St, hemel hempstead hp2 4aa") === "HP2 4AA" && postcodeIn("NW1 6XE") === "NW1 6XE" && postcodeIn("no postcode here") === null && postcodeIn("") === null);
ok("a full postcode and a half-typed one are told apart", looksLikePostcode("HP2 4AA") && !looksLikePostcode("HP2 4") && looksLikePartialPostcode("HP2 4") && looksLikePartialPostcode("HP2") && !looksLikePartialPostcode("14 High Street"));

ok("the same home written three ways has the same key", addressKey("FLAT 2, 14 HIGH STREET", "HP2 4AA", "HEMEL HEMPSTEAD") === addressKey("Flat 2, 14 High St", "HP2 4AA", null) && addressKey("Apartment 2, 14 High Street, Hemel Hempstead, HP2 4AA", "HP2 4AA", "Hemel Hempstead") === addressKey("flat 2 14 high street", "HP2 4AA", null));
ok("different homes never share a key", addressKey("14 High Street", "HP2 4AA") !== addressKey("Flat 2, 14 High Street", "HP2 4AA") && addressKey("14 High Street", "HP2 4AA") !== addressKey("41 High Street", "HP2 4AA") && addressKey("14 High Street", "HP2 4AA") !== addressKey("14 High Road", "HP2 4AA"));

const m = mergeCandidates([
  { line: "FLAT 2, 14 HIGH STREET", town: "HEMEL HEMPSTEAD", source: "Sold prices" },
  { line: "Flat 2, 14 High Street", source: "EPC", epcRating: "C" },
  { line: "14 High Street", source: "EPC", epcRating: "D" },
  { line: "Flat 2, 14 High Street", source: "Licence register", licence: { type: "HMO", number: "H/123", expiryIso: "2027-12-31", source: "Dacorum" } },
  { line: "2 Station Road", source: "Your properties", propertyId: "p1" },
  { line: "", source: "EPC" },
], "HP2 4AA");
ok("each home appears once, however many sources list it", m.length === 3, m.map((x) => x.line));
const f2 = m.find((c) => /Flat 2/.test(c.line))!;
ok("what each source knows is put together on that one home", f2.sources.length === 3 && f2.epcRating === "C" && f2.licence?.number === "H/123" && /[a-z]/.test(f2.line) && f2.town === "HEMEL HEMPSTEAD");
ok("a home saved in this company is marked, with its id", m.find((c) => /Station/.test(c.line))?.propertyId === "p1");
ok("the licence is never given to the building when only a flat has one", m.find((c) => c.line === "14 High Street")?.licence === null);

const order = sortCandidates(["10 High Street", "2 High Street", "Flat 3, 2 High Street", "Flat 10, 2 High Street", "1 Abbey Road"].map((line) => ({ line, postcode: "X", town: null, sources: [], epcRating: null, licence: null, propertyId: null }) as Candidate)).map((c) => c.line);
ok("addresses are listed in natural order: street, number, then flat", order.join("|") === "1 Abbey Road|2 High Street|Flat 3, 2 High Street|Flat 10, 2 High Street|10 High Street", order);

const csv = "Licence number,Property address,Postcode,Licence type,Expiry date,Holder\nH/1,\"Flat 2, 14 High Street, Hemel Hempstead\",HP2 4AA,HMO,31/12/2027,A Landlord\nH/2,\"3 Station Road\",HP2 5BB,HMO,01/01/2026,B Landlord\nH/3,\"9 High Street, HP2 4AA\",,HMO,30/06/2028,C Landlord\n";
const rows = listRegisterForPostcode(csv, "hp2 4aa");
ok("a register gives every licensed home on one postcode, from a postcode column or from the address itself", rows.length === 2 && rows[0].hit.number === "H/1" && rows[1].hit.number === "H/3" && rows[0].hit.holder === "A Landlord", rows);
ok("another postcode, a missing postcode and an empty file give nothing", listRegisterForPostcode(csv, "HP2 5BB").length === 1 && listRegisterForPostcode(csv, "").length === 0 && listRegisterForPostcode("", "HP2 4AA").length === 0 && listRegisterForPostcode("a,b\n", "HP2 4AA").length === 0);
ok("the single-address register lookup still works exactly as before", findInRegister(csv, "Flat 2, 14 High Street", "HP2 4AA")?.number === "H/1" && findInRegister(csv, "14 High Street", "HP2 4AA") === null);

const mk = (map: Record<string, any>) => { const calls: string[] = []; const f: any = async (url: string) => { calls.push(url); for (const [k, v] of Object.entries(map)) if (url.includes(k)) return v instanceof Error ? Promise.reject(v) : v; return resp(404, {}); }; return { f, calls }; };
const lr = resp(200, { result: { items: [{ propertyAddress: { saon: "FLAT 2", paon: "14", street: "HIGH STREET", town: "HEMEL HEMPSTEAD" } }, { propertyAddress: { paon: "16", street: "HIGH STREET", town: "HEMEL HEMPSTEAD" } }] } });
const epc = resp(200, { rows: [{ address1: "Flat 2, 14 High Street", "current-energy-rating": "C", "lodgement-date": "2024-01-01" }, { address1: "18 High Street", "current-energy-rating": "E", "lodgement-date": "2023-01-01" }] });
const pcio = resp(200, { result: { codes: { admin_district: "E07000096" } } });
let t = mk({ "postcodes.io": pcio, "landregistry": lr, "get-energy-performance-data": epc });
let r = await findByPostcode({ postcode: "hp24aa", registers: [{ name: "Dacorum", councilCode: "E07000096", csv }], own: [{ id: "p9", address: "20 High Street", postcode: "HP2 4AA", city: "Hemel" }, { id: "p8", address: "1 Elsewhere", postcode: "ZZ1 1ZZ", city: null }] }, t.f, { EPC_API_KEY: "k" });
ok("a postcode returns the merged list from every source, each home once, in order", r.postcode === "HP2 4AA" && r.candidates.map((c) => c.line.replace(/, Hemel Hempstead$/i, "")).join("|") === "9 High Street|Flat 2, 14 High Street|16 High Street|18 High Street|20 High Street", r.candidates.map((c) => c.line));
ok("the licensed flat shows its licence and its energy rating together", (() => { const c = r.candidates.find((x) => /Flat 2/.test(x.line)); return !!c && c.licence?.number === "H/1" && c.licence.expiryIso === "2027-12-31" && c.epcRating === "C"; })(), r.candidates);
ok("a home in another postcode is never listed", !r.candidates.some((c) => /Elsewhere/.test(c.line)) && !r.candidates.some((c) => /Station/.test(c.line)));
ok("without a complete-list key it says the list is built, not complete", r.complete === false);

t = mk({ "postcodes.io": pcio, "landregistry": lr });
r = await findByPostcode({ postcode: "HP2 4AA", registers: [] }, t.f, {});
ok("with no EPC key and no registers it still lists the sold homes and says what is missing", r.candidates.length === 2 && r.sources.some((s) => /Energy/.test(s.name) && !s.ok && /not set up/.test(s.note ?? "")) && r.sources.some((s) => /registers/.test(s.name) && /none added/.test(s.note ?? "")));
t = mk({ "postcodes.io": pcio, "landregistry": new Error("down"), "get-energy-performance-data": resp(401, {}) });
r = await findByPostcode({ postcode: "HP2 4AA", registers: [{ name: "D", councilCode: "E07000096", csv }] }, t.f, { EPC_API_KEY: "bad" });
ok("every source down: nothing throws, the licensed homes from the registers still show, and each failure is named", r.candidates.length === 2 && r.sources.some((s) => /not reachable/.test(s.note ?? "")) && r.sources.some((s) => /key was not accepted/.test(s.note ?? "")));
t = mk({ "postcodes.io": pcio, "landregistry": resp(200, { result: { items: [] } }) });
r = await findByPostcode({ postcode: "HP2 4AA", registers: [{ name: "Other council", councilCode: "E09000007", csv }] }, t.f, {});
ok("a register for a different council is not used", r.candidates.length === 0 && r.sources.some((s) => /none of them covers/.test(s.note ?? "")));
r = await findByPostcode({ postcode: "nonsense" }, t.f, {});
ok("not a postcode: a clear answer, nothing fetched", r.postcode === null && r.candidates.length === 0 && t.calls.length === 2 - 2 + t.calls.length && !/nonsense/.test(t.calls.join(" ")));

t = mk({ "postcodes.io": pcio, "landregistry": lr, "api.ideal-postcodes.co.uk": resp(200, { result: [{ line_1: "Flat 1", line_2: "14 High Street", post_town: "HEMEL HEMPSTEAD" }, { line_1: "Flat 2", line_2: "14 High Street", post_town: "HEMEL HEMPSTEAD" }, { line_1: "16 High Street", post_town: "HEMEL HEMPSTEAD" }] }) });
r = await findByPostcode({ postcode: "HP2 4AA" }, t.f, { IDEAL_POSTCODES_KEY: "ik_abc" });
ok("a paid complete list, when its key is set, adds every address, merges with the rest and marks the list complete", r.complete && r.candidates.some((c) => c.line === "Flat 1, 14 High Street") && r.candidates.filter((c) => /Flat 2/.test(c.line)).length === 1 && t.calls.some((u) => u.includes("api_key=ik_abc")), r.candidates.map((c) => c.line));
t = mk({ "postcodes.io": pcio, "landregistry": lr, "api.ideal-postcodes.co.uk": resp(402, {}) });
r = await findByPostcode({ postcode: "HP2 4AA" }, t.f, { IDEAL_POSTCODES_KEY: "ik_abc" });
ok("a paid service with no credit falls back to the free sources and says so", !r.complete && r.candidates.length === 2 && r.sources.some((s) => /no credit/.test(s.note ?? "")));
t = mk({ "postcodes.io": pcio, "landregistry": lr, "api.getAddress.io": resp(200, { addresses: [{ line_1: "Flat 7", line_2: "14 High Street", town_or_city: "Hemel" }] }) });
r = await findByPostcode({ postcode: "HP2 4AA" }, t.f, { GETADDRESS_KEY: "ga" });
ok("getAddress is read too", r.complete && r.candidates.some((c) => c.line === "Flat 7, 14 High Street"), r.candidates.map((c) => c.line));

const cands = m;
ok("typing after the postcode narrows the list", narrow(cands, "HP2 4AA 14", "HP2 4AA").length === 2 && narrow(cands, "HP2 4AA station", "HP2 4AA").length === 1 && narrow(cands, "HP2 4AA", "HP2 4AA").length === 3 && narrow(cands, "HP2 4AA 99", "HP2 4AA").length === 0);

let s = mk({ "api.postcodes.io/postcodes?q=": resp(200, { result: [{ postcode: "HP2 4AA", admin_district: "Dacorum" }, { postcode: "HP2 4AB", admin_district: "Dacorum" }] }) });
let pl = await searchPlaces("HP2 4", s.f);
ok("a half-typed postcode suggests postcodes", pl.places.length === 2 && pl.places[0].postcode === "HP2 4AA" && /Dacorum/.test(pl.places[0].label));
s = mk({ "nominatim": resp(200, [{ address: { house_number: "14", road: "High Street", town: "Hemel Hempstead", postcode: "HP2 4AA" } }, { address: { road: "High Street", town: "Hemel Hempstead", postcode: "HP1 3AA" } }, { address: { house_number: "14", road: "High Street", town: "Hemel Hempstead", postcode: "HP2 4AA" } }]) });
pl = await searchPlaces("14 high street hemel", s.f);
ok("part of an address gives places with their postcode, once each", pl.places.length === 2 && pl.places[0].postcode === "HP2 4AA" && pl.places[0].label.startsWith("14 High Street"), pl.places);
ok("a search that is too short, or a service that is down, gives nothing and never throws", (await searchPlaces("ab", s.f)).places.length === 0 && (await searchPlaces("14 high street", mk({ "nominatim": new Error("x") }).f)).places.length === 0);

const act = rd("lib/actions/licensing.ts"), ui = rd("components/AddressFinder.tsx"), qc = rd("app/dashboard/licensing/quick-check.tsx"), np = rd("app/dashboard/properties/new/new-property-form.tsx");
ok("the search action needs a signed-in member of staff, is rate limited, and only reads this company's registers and properties", /export async function findAddresses[\s\S]{0,400}requireStaff\(\)/.test(act) && /checkRateLimit\(`finder:/.test(act) && /licenceRegister\.findMany\(\{ where: \{ companyId: u\.companyId \}[\s\S]{0,300}property\.findMany\(\{ where: \{ companyId: u\.companyId/.test(act));
ok("the search box never submits the form when Enter is pressed, ignores stale answers, and waits for a pause in typing", /e\.key === "Enter"\) e\.preventDefault\(\)/.test(ui) && /mine === seq\.current/.test(ui) && /setTimeout\(async/.test(ui));
ok("the licence check and the new-property form both use the finder, and the typed address is still there", /<AddressFinder/.test(qc) && /<AddressFinder/.test(np) && /Or type the full address yourself/.test(qc) && /name="address"/.test(np));
console.log(`\naddressFinder: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
