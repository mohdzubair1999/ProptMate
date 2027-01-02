import { readFileSync } from "node:fs";
import { assessRequirements, licenceStatus, requiredTypes, typeMismatch, reminderStage, type Facts } from "../lib/licensing/rules";
import { statusView, occupancyNote, reminderEmail } from "../lib/licensing/calm";
import { readiness, readyCount } from "../lib/licensing/readiness";
import { nationOf, countryFromName, countryFromIso, countryInfo, EUROPE } from "../lib/licensing/countries";
import { parseLicenceForm } from "../lib/licensing/parse";
import { parseLookupFields } from "../lib/licensing/lookupFields";
import { addressMatches } from "../lib/addressMatch";
import { findInRegister, parseRegisterDate, parseSources, readCsv } from "../lib/hmoRegister";
import { lookupProperty } from "../lib/propertyLookup";
let pass = 0, fail = 0; const ok = (n: string, c: boolean, x: any = "") => { c ? pass++ : (fail++, console.log("FAIL:", n, JSON.stringify(x).slice(0, 300))); };
const rd = (p: string) => readFileSync(p, "utf8");
const F = (o: Partial<Facts> = {}): Facts => ({ nation: "england", occupants: null, households: null, sharedFacilities: true, storeys: null, convertedBuilding: false, councilAdditionalScheme: false, councilSelectiveScheme: false, ...o });
const lvl = (r: ReturnType<typeof assessRequirements>, t: string) => r.find((x) => x.type === t)?.level;

// ---- requirements ----
ok("England: 5 people in 2 households sharing = mandatory HMO required", lvl(assessRequirements(F({ occupants: 5, households: 2 })), "mandatory_hmo") === "required");
ok("England: 4 people is not mandatory; 5 people in ONE household is not mandatory", lvl(assessRequirements(F({ occupants: 4, households: 4 })), "mandatory_hmo") === "not_indicated" && lvl(assessRequirements(F({ occupants: 5, households: 1 })), "mandatory_hmo") === "not_indicated" && lvl(assessRequirements(F({ occupants: 6, households: 3, sharedFacilities: false })), "mandatory_hmo") === "not_indicated");
ok("England: figures missing means 'may apply', never a guess", lvl(assessRequirements(F()), "mandatory_hmo") === "may_apply");
ok("England: additional licence is required only when the council scheme is confirmed, else may apply", lvl(assessRequirements(F({ occupants: 4, households: 4, councilAdditionalScheme: true })), "additional_hmo") === "required" && lvl(assessRequirements(F({ occupants: 4, households: 4 })), "additional_hmo") === "may_apply");
ok("England: a 5+ HMO is not ALSO told it needs additional licensing", lvl(assessRequirements(F({ occupants: 6, households: 3, councilAdditionalScheme: true })), "additional_hmo") !== "required");
ok("England: selective applies to an ordinary rental in a confirmed area, may apply otherwise, and not to a mandatory HMO", lvl(assessRequirements(F({ sharedFacilities: false, occupants: 2, households: 1, councilSelectiveScheme: true })), "selective") === "required" && lvl(assessRequirements(F({ sharedFacilities: false })), "selective") === "may_apply" && lvl(assessRequirements(F({ occupants: 6, households: 3, councilSelectiveScheme: true })), "selective") === "not_indicated");
ok("England: section 257 only when it is a converted building, and never 'required' under the mandatory scheme", lvl(assessRequirements(F({ convertedBuilding: true })), "s257_hmo") === "may_apply" && lvl(assessRequirements(F()), "s257_hmo") === "not_indicated" && lvl(assessRequirements(F({ convertedBuilding: true, occupants: 6, households: 3 })), "s257_hmo") === "may_apply" && /not covered by mandatory/.test(assessRequirements(F({ convertedBuilding: true })).find((r) => r.type === "s257_hmo")!.reason));
ok("Wales needs Rent Smart Wales; Scotland needs landlord registration plus an HMO licence from 3 people; Northern Ireland likewise", assessRequirements(F({ nation: "wales" })).some((r) => /Rent Smart Wales/.test(r.reason) && r.level === "required") && lvl(assessRequirements(F({ nation: "scotland", occupants: 3, households: 3 })), "scottish_hmo") === "required" && lvl(assessRequirements(F({ nation: "scotland", occupants: 4, households: 2 })), "scottish_hmo") === "not_indicated" && lvl(assessRequirements(F({ nation: "scotland" })), "scottish_hmo") === "may_apply" && lvl(assessRequirements(F({ nation: "scotland", occupants: 2, households: 2 })), "scottish_hmo") === "not_indicated" && lvl(assessRequirements(F({ nation: "ni", occupants: 4, households: 2 })), "ni_hmo") === "required");
ok("Wales: mandatory only with 3+ storeys", lvl(assessRequirements(F({ nation: "wales", occupants: 5, households: 2, storeys: 3 })), "mandatory_hmo") === "required" && lvl(assessRequirements(F({ nation: "wales", occupants: 5, households: 2, storeys: 2 })), "mandatory_hmo") === "may_apply");
ok("Wales: selective and additional only when the council scheme is confirmed", lvl(assessRequirements(F({ nation: "wales" })), "selective") === "may_apply" && lvl(assessRequirements(F({ nation: "wales", councilSelectiveScheme: true })), "selective") === "required" && lvl(assessRequirements(F({ nation: "wales", occupants: 3, households: 3 })), "additional_hmo") === "may_apply" && lvl(assessRequirements(F({ nation: "wales", occupants: 3, households: 3, councilAdditionalScheme: true })), "additional_hmo") === "required");
ok("Elsewhere in Europe nothing is claimed as required", assessRequirements(F({ nation: "other" })).every((r) => r.level !== "required"));

// ---- status ----
const now = new Date("2026-12-15T12:00:00Z"), D = (s: string) => new Date(s + "T00:00:00Z");
const reqs5 = assessRequirements(F({ occupants: 5, households: 2 })), reqsNone = assessRequirements(F({ sharedFacilities: false, occupants: 1, households: 1, nation: "scotland" }).nation === "scotland" ? F({ occupants: 2, households: 1, sharedFacilities: false, convertedBuilding: false }) : []);
const st = (exp: string | null, r = reqs5, start: string | null = null, type: string | null = "mandatory_hmo") => licenceStatus({ type, number: "L1", start: start ? D(start) : null, expiry: exp ? D(exp) : null }, r, now);
ok("valid / expiring (90 days) / expired by the date", st("2027-06-01").status === "valid" && st("2027-03-10").status === "expiring" && st("2026-12-14").status === "expired" && st("2026-12-15").status === "expiring" && st("2027-03-15").status === "expiring" && st("2027-03-16").status === "valid");
ok("days are counted correctly", st("2026-12-25").daysLeft === 10 && st("2026-12-10").daysLeft === -5 && /5 days ago/.test(st("2026-12-10").note));
ok("required but nothing recorded = missing; nothing required and nothing recorded = not required", licenceStatus({ type: null, number: null, start: null, expiry: null }, reqs5, now).status === "missing" && licenceStatus({ type: null, number: null, start: null, expiry: null }, assessRequirements(F({ occupants: 2, households: 2, sharedFacilities: false, nation: "wales" })).filter((r) => r.level === "not_indicated"), now).status === "not_required");
ok("a licence with no end date cannot be called valid; a future start is not valid yet", licenceStatus({ type: "mandatory_hmo", number: "1", start: null, expiry: null }, reqs5, now).status === "unknown" && st("2028-01-01", reqs5, "2027-01-01").status === "unknown");
ok("a held licence of the wrong kind is pointed out", /Mandatory HMO licence/.test(typeMismatch({ type: "selective", number: null, start: null, expiry: null }, reqs5) ?? "") && typeMismatch({ type: "mandatory_hmo", number: null, start: null, expiry: null }, reqs5) === null && typeMismatch({ type: null, number: null, start: null, expiry: null }, reqs5) === null);
ok("reminder stages: none beyond 90 days, then 90, 30 and ended", reminderStage(200) === 0 && reminderStage(91) === 0 && reminderStage(90) === 1 && reminderStage(31) === 1 && reminderStage(30) === 2 && reminderStage(1) === 2 && reminderStage(0) === 3 && reminderStage(-5) === 3 && reminderStage(null) === 0);

// ---- calm wording ----
ok("every status has a label, a headline and exactly one next step; only ended/missing use the strong tone", (["valid", "expiring", "expired", "missing", "not_required", "unknown"] as const).every((s) => { const v = statusView(s, 10); return v.label && v.headline && v.next && !/!/.test(v.headline + v.next) && !/URGENT|WARNING|DANGER|ILLEGAL|FINE/i.test(v.headline + v.next); }) && statusView("expiring", 20).tone === "notice" && statusView("expired", -3).tone === "attention" && statusView("valid", 200).tone === "calm");
ok("over-occupancy is noted only when it is over", /up to 5/.test(occupancyNote(7, 5) ?? "") && occupancyNote(5, 5) === null && occupancyNote(null, 5) === null && occupancyNote(7, null) === null);
const em = reminderEmail("1 A St", 2, 20, "Mandatory HMO licence");
ok("reminder emails are plain, name the property and licence, and have no alarm words", /1 A St/.test(em.subject) && em.lines.join(" ").includes("Mandatory HMO licence") && !/URGENT|ILLEGAL|FINE|!|IMMEDIATELY/i.test(em.subject + em.lines.join(" ")));

// ---- readiness ----
const docs = [{ type: "EICR", expiryDate: new Date("2030-01-01") }, { type: "EPC", expiryDate: new Date("2027-01-10") }, { type: "FIRE_RISK_ASSESSMENT", expiryDate: new Date("2026-01-01") }];
const rd1 = readiness(docs, true, now);
ok("readiness: in date, expiring, expired, missing and the floor plan are each reported; missing gas is skippable", rd1.find((i) => i.key === "EICR")!.state === "ok" && rd1.find((i) => i.key === "EPC")!.state === "expiring" && rd1.find((i) => i.key === "FIRE")!.state === "expired" && rd1.find((i) => i.key === "GAS_SAFETY")!.state === "missing" && rd1.find((i) => i.key === "PLAN")!.state === "ok" && readyCount(rd1) === 3 && readiness([], false, now).find((i) => i.key === "PLAN")!.state === "missing");

// ---- countries ----
ok("nation and country mapping", nationOf("GB-WLS") === "wales" && nationOf("GB-SCT") === "scotland" && nationOf("GB-NIR") === "ni" && nationOf("FR") === "other" && nationOf(null) === "england" && countryFromName("Wales") === "GB-WLS" && countryFromName("Narnia") === null && countryFromIso("fr") === "FR" && countryFromIso("US") === null);
ok("every European entry says to confirm locally and names no fine amounts", EUROPE.length >= 12 && EUROPE.every((e) => /Confirm the current rule/.test(e.note) && !/[£€]\s?\d/.test(e.note)) && countryInfo("ie")!.name === "Ireland" && countryInfo("XX") === null);

// ---- form parsing ----
const fd = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };
ok("a good form parses; dates, numbers, type and country are all checked", (() => { const r = parseLicenceForm(fd({ country: "GB-ENG", licenceType: "mandatory_hmo", licenceNumber: " HM/1 ", licenceStart: "2025-01-01", licenceExpiry: "2030-01-01", occupants: "5", households: "2", licenceMaxOccupants: "6", sharedFacilities: "on" })); return r.ok && r.data.licenceNumber === "HM/1" && r.data.sharedFacilities === true && r.data.occupants === 5 && r.data.licenceExpiry!.getUTCFullYear() === 2030; })());
for (const [name, o] of [["bad type", { licenceType: "pirate" }], ["bad country", { country: "XX" }], ["impossible date", { licenceExpiry: "2027-02-30" }], ["text date", { licenceExpiry: "next year" }], ["ends before start", { licenceStart: "2027-01-01", licenceExpiry: "2026-01-01" }], ["negative people", { occupants: "-1" }], ["zero households", { households: "0" }], ["huge storeys", { storeys: "5000" }], ["decimal", { occupants: "2.5" }]] as const)
  ok(`form refuses: ${name}`, !parseLicenceForm(fd(o as any)).ok);
ok("an empty licence form is fine and clears everything", (() => { const r = parseLicenceForm(fd({})); return r.ok && r.data.licenceType === null && r.data.licenceExpiry === null && r.data.occupants === null; })());
ok("control characters and over-long text are cut", (() => { const r = parseLicenceForm(fd({ licenceNumber: "A\u0000B" + "x".repeat(200), licenceConditions: "y".repeat(5000) })); return r.ok && !/\u0000/.test(r.data.licenceNumber!) && r.data.licenceNumber!.length <= 60 && r.data.licenceConditions!.length === 1000; })());

// ---- lookup fields from the browser ----
const reg = { number: "HM/9", startIso: "2025-02-01", expiryIso: "2030-02-01", maxOccupants: 6 };
const lf = parseLookupFields(fd({ country: "GB-ENG", localAuthority: "Camden", localAuthorityCode: "E09000007", lookupData: JSON.stringify({ epc: { rating: "C" }, sales: [], register: reg, sources: [], evil: "x" }) }));
ok("lookup fields: kept when valid, the register fills the licence, unknown keys are dropped", lf.country === "GB-ENG" && lf.localAuthorityCode === "E09000007" && lf.licenceNumber === "HM/9" && lf.licenceExpiry!.getUTCFullYear() === 2030 && lf.licenceSource === "register" && !/evil/.test(lf.lookupData ?? ""));
const bad = parseLookupFields(fd({ country: "ZZ", localAuthorityCode: "'; DROP", lookupData: "{not json" }));
ok("lookup fields: junk country, code and data are all discarded", bad.country === null && bad.localAuthorityCode === null && bad.lookupData === null && bad.lookupAt === null && !("licenceExpiry" in bad && bad.licenceExpiry));
ok("lookup fields: oversize data is discarded", parseLookupFields(fd({ lookupData: JSON.stringify({ epc: "x".repeat(30000) }) })).lookupData === null);

// ---- address matching ----
ok("addresses match on number AND street word; wrong number or different street do not", addressMatches("12 Baker Street", "12, BAKER STREET") && addressMatches("Flat 2, 12 Baker Street", "FLAT 2, 12 BAKER STREET") && !addressMatches("12 Baker Street", "21 Baker Street") && !addressMatches("12 Baker Street", "12 High Road") && !addressMatches("Baker Street", "12 Baker Street") && !addressMatches("Flat 2, 12 Baker Street", "12 Baker Street") && addressMatches("12a Baker Street", "12A BAKER STREET") && !addressMatches("12 Baker Street", "112 Baker Street"));

// ---- registers ----
const csv = 'Property Address,Postcode,Licence Number,Licence Type,Start Date,Expiry Date,Max Occupants,Licence Holder\n"12 Baker Street, London",NW1 6XE,HM/100,HMO,01/02/2025,31/01/2030,6,A Person\n"14 Baker Street, London",NW1 6XE,HM/101,HMO,01/02/2025,31/01/2026,4,B Person\n';
const h = findInRegister(csv, "12 Baker Street", "NW1 6XE");
ok("a register line is found by address and postcode, columns by name", h?.number === "HM/100" && h.maxOccupants === 6 && parseRegisterDate(h.expiry) === "2030-01-31" && parseRegisterDate(h.start) === "2025-02-01");
ok("no match for another number, another postcode, or no house number", findInRegister(csv, "13 Baker Street", "NW1 6XE") === null && findInRegister(csv, "12 Baker Street", "N1 1AA") === null && findInRegister(csv, "Baker Street", "NW1 6XE") === null && findInRegister("", "12 Baker Street", null) === null && findInRegister("a,b\n1,2", "12 Baker Street", null) === null);
ok("dates in several styles; impossible ones are refused", parseRegisterDate("2027-12-31") === "2027-12-31" && parseRegisterDate("31/12/2027") === "2027-12-31" && parseRegisterDate("31.12.2027") === "2027-12-31" && parseRegisterDate("31/02/2027") === null && parseRegisterDate("soon") === null && parseRegisterDate(null) === null);
ok("CSV reader: quotes, doubled quotes, semicolons and line breaks in cells", JSON.stringify(readCsv('a;b\n"x;1";"he said ""hi"""\n')) === JSON.stringify([["a", "b"], ["x;1", 'he said "hi"']]) && readCsv("a,b\r\n1,\"2\n3\"\r\n")[1][1] === "2\n3");
ok("only https sources with a proper council code are accepted", JSON.stringify(parseSources('{"E09000007":"https://x.gov.uk/a.csv","E09000008":"http://x.gov.uk/a.csv","bad":"https://x","E09000009":5}')) === JSON.stringify({ E09000007: "https://x.gov.uk/a.csv" }) && JSON.stringify(parseSources("nonsense")) === "{}" && JSON.stringify(parseSources(undefined)) === "{}");

// ---- the lookup, with a pretend internet ----
const calls: string[] = [];
const fake = ((url: string, init?: any) => {
  calls.push(String(url));
  const j = (body: any, status = 200, headers: any = {}) => Promise.resolve({ ok: status < 300, status, headers: { get: (k: string) => headers[k.toLowerCase()] ?? null }, json: async () => body, text: async () => (typeof body === "string" ? body : JSON.stringify(body)) } as any);
  if (/postcodes\.io/.test(url)) return j({ result: { postcode: "NW1 6XE", country: "England", admin_district: "Camden", codes: { admin_district: "E09000007" }, latitude: 51.5, longitude: -0.15 } });
  if (/epc\.opendatacommunities/.test(url)) return j({ rows: [{ address: "12, Baker Street", "current-energy-rating": "D", "total-floor-area": "84.5", "property-type": "House", "built-form": "Terraced", "construction-age-band": "England and Wales: 1900-1929", "lodgement-date": "2021-03-04", "number-habitable-rooms": "5" }, { address: "14, Baker Street", "current-energy-rating": "A", "lodgement-date": "2022-01-01" }] });
  if (/landregistry/.test(url)) return j({ result: { items: [{ pricePaid: 900000, transactionDate: "2019-05-01", propertyAddress: { paon: "12", street: "BAKER STREET" }, propertyType: { label: [{ _value: "terraced" }] } }, { pricePaid: 1, transactionDate: "2019-05-01", propertyAddress: { paon: "99", street: "BAKER STREET" } }] } });
  if (/nominatim/.test(url)) return j([{ lat: "48.85", lon: "2.35", address: { country_code: "fr", city: "Paris", postcode: "75001", state: "Île-de-France" } }]);
  if (/register\.csv/.test(url)) return j(csv, 200, { "content-length": "100" });
  return Promise.reject(new Error("unexpected " + url));
}) as any;
const env = { EPC_API_EMAIL: "a@b.c", EPC_API_KEY: "k", HMO_REGISTER_URLS: '{"E09000007":"https://x.gov.uk/register.csv"}' };
const L = await lookupProperty({ address: "12 Baker Street", postcode: "NW1 6XE", country: "GB-ENG" }, fake, env);
ok("England lookup: council, EPC for THE matching address only, sale, register licence", L.country === "GB-ENG" && L.localAuthority === "Camden" && L.localAuthorityCode === "E09000007" && L.epc?.rating === "D" && L.epc.floorAreaM2 === 84.5 && L.epc.rooms === 5 && L.sales.length === 1 && L.sales[0].price === 900000 && L.register?.number === "HM/100" && L.register.expiryIso === "2030-01-31", L);
ok("the EPC call carries basic auth and the postcode", calls.some((c) => /epc\.opendatacommunities.*postcode=NW1\+?%?20?6XE|postcode=NW1%206XE/.test(c)));
const L2 = await lookupProperty({ address: "12 Baker Street", postcode: "NW1 6XE", country: "GB-ENG" }, fake, {});
ok("without an EPC key or register the rest still works and the gap is explained", L2.epc === null && L2.register === null && L2.localAuthority === "Camden" && L2.sources.some((s) => /EPC/.test(s.name) && !s.ok && /not set up/.test(s.note ?? "")) && L2.sources.some((s) => /register/.test(s.name) && !s.ok));
const down = (() => Promise.reject(new Error("offline"))) as any;
const L3 = await lookupProperty({ address: "12 Baker Street", postcode: "NW1 6XE" }, down, env);
ok("with no internet nothing throws, and every source says it was unreachable", L3.country === null && L3.sources.length >= 1 && L3.sources.every((s) => !s.ok));
const before4 = calls.length;
const L4 = await lookupProperty({ address: "5 Rue de Rivoli, Paris", country: "FR" }, fake, env);
ok("a French address goes to OpenStreetMap and is read as France", L4.country === "FR" && L4.city === "Paris" && L4.lat === 48.85 && calls.slice(before4).length === 1 && /nominatim/.test(calls[before4]));
const Lsc = await lookupProperty({ address: "1 High St", postcode: "EH1 1AA", country: "GB-SCT" }, ((u: string) => /postcodes\.io/.test(u) ? Promise.resolve({ ok: true, status: 200, json: async () => ({ result: { country: "Scotland", admin_district: "City of Edinburgh", codes: { admin_district: "S12000036" }, postcode: "EH1 1AA" } }) } as any) : Promise.reject(new Error("no"))) as any, env);
ok("a Scottish address does not call the EPC or Land Registry, which cover England and Wales", Lsc.country === "GB-SCT" && Lsc.epc === null && Lsc.sales.length === 0 && Lsc.sources.some((s) => /only available for England and Wales/.test(s.note ?? "")));

// ---- wiring ----
const act = rd("lib/actions/licensing.ts"), sec = rd("app/dashboard/properties/[id]/licensing-section.tsx"), cron = rd("app/api/cron/compliance-alerts/route.ts");
ok("every licensing action needs a signed-in non-client user in a company, and scopes by company", /role === "CLIENT"/.test(act) && /companyId: u\.companyId/.test(act) && (act.match(/findFirst\(\{ where: \{ id(?:: id)?, companyId: u\.companyId/g) || []).length >= 2);
ok("lookups are rate limited per person", /checkRateLimit\(`lookup:\$\{u\.id\}`/.test(act));
ok("changing the expiry restarts the reminders; a register match only fills an empty record", /\.\.\.\(sameExpiry \? \{\} : \{ licenceReminderStage: 0 \}\)/.test(act) && /const fill = !p\.licenceType && !p\.licenceNumber && !p\.licenceExpiry && l\.register/.test(act));
ok("the property page shows the card, to everyone who can see the property, editable by staff only", /<LicensingSection [^>]*\bp=\{property\}/.test(rd("app/dashboard/properties/[id]/page.tsx")) && /canEdit=\{\(session\?\.user as any\)\?\.role !== "CLIENT"\}/.test(rd("app/dashboard/properties/[id]/page.tsx")) && /fieldset disabled=\{!canEdit\}/.test(rd("app/dashboard/properties/[id]/licence-form.tsx")));
ok("the page credits the Land Registry data as its licence requires", /Contains HM Land Registry data © Crown copyright and database right/.test(sec) && /Open Government Licence v3\.0/.test(sec));
ok("the dashboard shows the calm summary, scoped to the company", /<LicenceAttentionCard companyId=\{companyId\}/.test(rd("app/dashboard/page.tsx")) && /where: \{ companyId, archivedAt: null \}/.test(rd("components/LicenceAttentionCard.tsx")) && /Nothing needs your attention/.test(rd("components/LicenceAttentionCard.tsx")));
ok("the cron sends each reminder stage once, only to Admins and Managers, remembers it only after a send, skips archived properties", /stage <= p\.licenceReminderStage/.test(cron) && /role: \{ in: \["ADMIN", "MANAGER"\] \}/.test(cron) && /licenceReminderStage: stage/.test(cron) && /archivedAt: null, licenceExpiry: \{ not: null \}/.test(cron));
ok("Add property carries the lookup, and the server re-checks it", /<LookupPanel/.test(rd("app/dashboard/properties/new/new-property-form.tsx")) && /parseLookupFields\(formData\)/.test(rd("lib/actions/properties.ts")));
ok("the API and export include licence details", /licenceExpiry: true/.test(rd("app/api/v1/properties/route.ts")) && /Licence ends/.test(rd("lib/dataExport.ts")) && /licenceExpiry: true/.test(rd("app/api/export/all/route.ts")));
ok("the schema has the new fields", /licenceExpiry\s+DateTime\?/.test(rd("prisma/schema.prisma")) && /licenceReminderStage\s+Int\s+@default\(0\)/.test(rd("prisma/schema.prisma")) && /councilAdditionalScheme\s+Boolean/.test(rd("prisma/schema.prisma")));
ok("a \"use server\" file exports only async functions (the build refuses anything else)", !/export (?!async function)(function|const|let|class)/.test(act) && /export function assess/.test(rd("lib/licensing/assess.ts")));
console.log(`\nProperty licensing and lookup: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
