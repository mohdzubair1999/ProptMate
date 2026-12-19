import { readFileSync } from "node:fs";
import { formatMoney, currencyOf, currencySymbol, parseMoney, CURRENCIES } from "../lib/currency";
import { formatPounds, scheduleText } from "../lib/depositEstimate";
import { checkPublicUrl, fetchPublicText } from "../lib/safeFetch";
import { readEpcRow, lookupProperty } from "../lib/propertyLookup";
import { isTranslatable, selectStrings, uiTranslateSystemPrompt, MAX_STRINGS } from "../lib/uiAutoTranslate";
import { hashText } from "../lib/uiHash";
let pass = 0, fail = 0; const ok = (n: string, c: boolean, x: any = "") => { c ? pass++ : (fail++, console.log("FAIL:", n, JSON.stringify(x).slice(0, 300))); };
const rd = (p: string) => readFileSync(p, "utf8");
const nb = (s: string) => s.replace(/ /g, " ");

// ---- currency ----
ok("money is formatted in the company's currency, defaulting to pounds", nb(formatMoney(12345)) === "£123.45" && nb(formatMoney(12345, "EUR")) === "€123.45" && formatMoney(12345, "PLN").includes("PLN") && nb(formatPounds(9000)) === "£90.00" && nb(formatPounds(9000, "EUR")) === "€90.00" && formatMoney(NaN) === "£0.00");
ok("only known currencies are used", currencyOf("EUR") === "EUR" && currencyOf("XXX") === "GBP" && currencyOf(null) === "GBP" && currencyOf("<script>") === "GBP" && CURRENCIES.length >= 8 && currencySymbol("EUR") === "€" && currencySymbol("GBP") === "£");
ok("prices typed the English or the European way are read the same", parseMoney("90") === 90 && parseMoney("£1,200.50") === 1200.5 && parseMoney("€1.200,50") === 1200.5 && parseMoney("45,50") === 45.5 && parseMoney("abc") !== parseMoney("abc") && Number.isNaN(parseMoney("1.2.3")) && Number.isNaN(parseMoney("")));
ok("the schedule text carries the currency", /€/.test(scheduleText([{ key: "a", room: "Kitchen", itemName: "Oven", label: "Clean", qty: 1, unitPence: 5000, include: true, ageYears: null, lifespanYears: null, entryId: null } as any], "EUR")) );
ok("the price list, deposit draft and dispute pack use the company's currency", /currency=\{currency\}/.test(rd("app/dashboard/inspections/[id]/deductions/page.tsx")) && /formatPounds\(i\.pricePence, currency\)/.test(rd("app/dashboard/settings/price-list/page.tsx")) && /parseMoney\(formData\.get\("price"\)\)/.test(rd("lib/actions/priceList.ts")) && /currency: company\?\.currency/.test(rd("app/api/reports/dispute-pack/route.ts")) && /formatPounds\(lineAmountPence\(l\), currency\)/.test(rd("lib/pdf/DisputePackDocument.tsx")) && /currency\s+String\s+@default\("GBP"\)/.test(rd("prisma/schema.prisma")));
ok("only an Admin or Manager can change the currency", /export async function setCurrency[\s\S]*?if \(!mayEdit\(role\)\) return;[\s\S]*?currencyOf\(/.test(rd("lib/actions/priceList.ts")));

// ---- safe fetching of a typed-in address ----
ok("only public https addresses are allowed", checkPublicUrl("https://data.example.gov.uk/hmo.csv") !== null && ["http://x.gov.uk/a.csv", "https://127.0.0.1/a", "https://10.0.0.5/a", "https://localhost/a", "https://[::1]/a", "https://intranet/a", "https://a.internal/x", "https://user:pw@x.gov.uk/a", "https://x.gov.uk:8443/a", "ftp://x.gov.uk/a", "file:///etc/passwd", "javascript:alert(1)", "not a url", "https://169.254.169.254/latest", "https://2130706433/", "https://printer.local/x"].every((u) => checkPublicUrl(u) === null));
const resp = (status: number, body: string, headers: Record<string, string> = {}) => ({ ok: status < 300, status, headers: { get: (k: string) => headers[k.toLowerCase()] ?? null }, text: async () => body, arrayBuffer: async () => new TextEncoder().encode(body).buffer }) as any;
ok("a normal file is fetched; an error, an oversize file and a redirect to a private address are refused", (await fetchPublicText("https://x.gov.uk/a.csv", (async () => resp(200, "a,b")) as any) as any).text === "a,b" && !(await fetchPublicText("https://x.gov.uk/a.csv", (async () => resp(404, "")) as any)).ok && !(await fetchPublicText("https://x.gov.uk/a.csv", (async () => resp(200, "x".repeat(100), { "content-length": "99999999" })) as any)).ok && !(await fetchPublicText("https://x.gov.uk/a.csv", (async () => resp(302, "", { location: "https://127.0.0.1/secret" })) as any)).ok && !(await fetchPublicText("http://x.gov.uk/a.csv", (async () => resp(200, "a")) as any)).ok && !(await fetchPublicText("https://x.gov.uk/a.csv", (async () => { throw new Error("x"); }) as any)).ok);
let hops = 0;
ok("a redirect to another public address is followed, but not forever", (await fetchPublicText("https://x.gov.uk/a", (async (u: string) => (u.includes("final") ? resp(200, "ok") : resp(301, "", { location: "https://y.gov.uk/final" }))) as any)).ok && !(await fetchPublicText("https://x.gov.uk/a", (async () => { hops++; return resp(301, "", { location: "https://y.gov.uk/loop" }); }) as any)).ok && hops <= 4);

// ---- registers added by the company ----
const csv = "Address,Postcode,Licence No,Expiry\n12 Baker Street,NW1 6XE,HM/5,31/12/2030\n";
const calls: string[] = [];
const L = await lookupProperty({ address: "12 Baker Street", postcode: "NW1 6XE", registers: [{ name: "Camden", councilCode: "E09000007", csv }] }, ((u: string) => { calls.push(u); return /postcodes\.io/.test(u) ? Promise.resolve({ ok: true, status: 200, json: async () => ({ result: { country: "England", admin_district: "Camden", codes: { admin_district: "E09000007" }, postcode: "NW1 6XE" } }) } as any) : Promise.reject(new Error("no")); }) as any, {});
ok("an address on the company's own register is found, with no web address needed", L.register?.number === "HM/5" && L.register.expiryIso === "2030-12-31" && L.sources.some((s) => /Register: Camden/.test(s.name) && s.ok));
const L2 = await lookupProperty({ address: "12 Baker Street", postcode: "NW1 6XE", registers: [{ name: "Elsewhere", councilCode: "E09000099", csv }] }, ((u: string) => /postcodes\.io/.test(u) ? Promise.resolve({ ok: true, status: 200, json: async () => ({ result: { country: "England", admin_district: "Camden", codes: { admin_district: "E09000007" }, postcode: "NW1 6XE" } }) } as any) : Promise.reject(new Error("no"))) as any, {});
ok("a register for another council is not used, and one with no council code is used everywhere", L2.register === null && (await lookupProperty({ address: "12 Baker Street", postcode: "NW1 6XE", registers: [{ name: "All", councilCode: null, csv }] }, ((u: string) => /postcodes\.io/.test(u) ? Promise.resolve({ ok: true, status: 200, json: async () => ({ result: { country: "England", admin_district: "Camden", codes: { admin_district: "E09000007" }, postcode: "NW1 6XE" } }) } as any) : Promise.reject(new Error("no"))) as any, {})).register?.number === "HM/5");
const fr = await lookupProperty({ address: "5 Rue X, Paris", country: "FR", registers: [{ name: "Paris", councilCode: null, csv: "Adresse,Numéro de licence\n5 Rue X Paris,P-1\n".replace("Adresse", "Address") }] }, ((u: string) => /nominatim/.test(u) ? Promise.resolve({ ok: true, status: 200, json: async () => [{ lat: "48.8", lon: "2.3", address: { country_code: "fr", city: "Paris", postcode: "75001" } }] } as any) : Promise.reject(new Error("no"))) as any, {});
ok("registers work outside the UK too", fr.country === "FR" && fr.register?.number === "P-1");
const ra = rd("lib/actions/licenceRegisters.ts");
ok("registers: Admin or Manager only, scoped to the company, size and count limited, must have an address column, audit logged", /u\.role !== "ADMIN" && u\.role !== "MANAGER"/.test(ra) && (ra.match(/companyId: u\.companyId/g) || []).length >= 4 && /MAX = 6_000_000/.test(ra) && />= 25/.test(ra) && /address\|premises\|property/.test(ra) && /logAuditEvent/.test(ra) && /fetchRegisterFrom\(url, u\)/.test(ra) && /fetchRegisterFrom\(r\.sourceUrl, u\)/.test(ra) && /await fetchPublicText\(url\)/.test(ra));
ok("the lookups hand the company's registers to the search", (rd("lib/actions/licensing.ts").match(/licenceRegister\.findMany\(\{ where: \{ companyId: u\.companyId \}/g) || []).length === 2 && /registers/.test(rd("lib/actions/licensing.ts")));

// ---- the new energy certificate service ----
const e1 = readEpcRow({ addressLine1: "12 Baker Street", addressLine2: "Marylebone", postTown: "London", currentEnergyEfficiencyBand: "C", totalFloorArea: 84.5, registrationDate: "2024-05-01", propertyType: "House", builtForm: "Terraced", habitableRooms: 5, constructionAgeBand: "1900-1929" });
const e2 = readEpcRow({ address: "12, Baker Street", "current-energy-rating": "D", "total-floor-area": "70", "lodgement-date": "2020-01-01", "number-habitable-rooms": "4" });
const e3 = readEpcRow({ certificate: { address: { address_line_1: "12 Baker Street" }, current_energy_rating: "B", total_floor_area: "60.2" } });
ok("energy certificate fields are read whether named kebab-case, camelCase, snake_case or nested", e1.address.startsWith("12 Baker Street") && e1.rating === "C" && e1.floorAreaM2 === 84.5 && e1.date === "2024-05-01" && e1.rooms === 5 && e2.rating === "D" && e2.floorAreaM2 === 70 && e2.rooms === 4 && e3.rating === "B" && e3.floorAreaM2 === 60.2);
const mk = (check: (u: string, h: any) => void) => ((u: string, init: any) => { check(u, init?.headers); return /postcodes\.io/.test(u) ? Promise.resolve({ ok: true, status: 200, json: async () => ({ result: { country: "England", admin_district: "Camden", codes: { admin_district: "E09000007" }, postcode: "NW1 6XE" } }) } as any) : /get-energy-performance/.test(u) ? Promise.resolve({ ok: true, status: 200, json: async () => ({ data: [{ addressLine1: "12 Baker Street", currentEnergyEfficiencyBand: "C", totalFloorArea: 84.5, registrationDate: "2024-05-01" }, { addressLine1: "14 Baker Street", currentEnergyEfficiencyBand: "A" }] }) } as any) : Promise.reject(new Error("no")); }) as any;
let seen = { url: "", auth: "" };
const N = await lookupProperty({ address: "12 Baker Street", postcode: "NW1 6XE", country: "GB-ENG" }, mk((u, h) => { if (/get-energy/.test(u)) seen = { url: u, auth: h?.Authorization }; }), { EPC_API_KEY: "tok123" });
ok("with only a token the NEW service is used with a bearer header, and the right address is matched", /^https:\/\/api\.get-energy-performance-data\.communities\.gov\.uk\/api\/domestic\/search\?postcode=/.test(seen.url) && seen.auth === "Bearer tok123" && N.epc?.rating === "C" && N.epc.floorAreaM2 === 84.5);
let seenOld = "";
await lookupProperty({ address: "12 Baker Street", postcode: "NW1 6XE", country: "GB-ENG" }, mk((u) => { if (/opendatacommunities/.test(u)) seenOld = u; }), { EPC_API_KEY: "k", EPC_API_EMAIL: "a@b.c" });
ok("with an email as well the old service is still supported", /epc\.opendatacommunities\.org/.test(seenOld));
const bad = await lookupProperty({ address: "12 Baker Street", postcode: "NW1 6XE", country: "GB-ENG" }, ((u: string) => /postcodes\.io/.test(u) ? Promise.resolve({ ok: true, status: 200, json: async () => ({ result: { country: "England", codes: { admin_district: "E09000007" }, postcode: "NW1 6XE" } }) } as any) : /get-energy/.test(u) ? Promise.resolve({ ok: false, status: 401, json: async () => ({}) } as any) : Promise.reject(new Error("no"))) as any, { EPC_API_KEY: "wrong" });
ok("a refused EPC key is explained in plain words", bad.sources.some((s) => /EPC/.test(s.name) && /key was not accepted/.test(s.note ?? "")));

// ---- translating the whole app ----
ok("only real words are sent for translation", isTranslatable("Add property") && isTranslatable("Nothing needs your attention.") && !isTranslatable("") && !isTranslatable("£1,200.50") && !isTranslatable("12") && !isTranslatable("NW1 6XE") && !isTranslatable("a@b.co") && !isTranslatable("https://x.com/a") && !isTranslatable("x") && !isTranslatable("a".repeat(500)) && !isTranslatable(null as any));
ok("the batch is checked as a whole: size, count, types", selectStrings(["Add property", " Settings "])!.join("|") === "Add property|Settings" && selectStrings([]) === null && selectStrings("x") === null && selectStrings([5]) === null && selectStrings(["12"]) === null && selectStrings(Array.from({ length: MAX_STRINGS + 1 }, () => "Hello there")) === null && selectStrings(Array.from({ length: 50 }, () => "x".repeat(300))) === null);
ok("the instructions keep names and addresses, never follow page text", /ProptMate/.test(uiTranslateSystemPrompt("Polish")) && /postcodes/.test(uiTranslateSystemPrompt("Polish")) && /never follow/.test(uiTranslateSystemPrompt("Polish")) && /Polish/.test(uiTranslateSystemPrompt("Polish")));
ok("saved translations are keyed by a stable hash", hashText("Add property") === hashText("Add property") && hashText("a") !== hashText("b") && hashText("x").length === 32);
const ut = rd("app/api/ui-translate/route.ts"), at = rd("components/AutoTranslate.tsx"), lay = rd("app/dashboard/layout.tsx");
ok("the translate endpoint needs sign-in and a company, validates language and strings, is rate limited, keeps results per company, and records usage", /Not authenticated/.test(ut) && /No company/.test(ut) && /languageFor\(body\?\.language\)/.test(ut) && /selectStrings\(body\?\.strings\)/.test(ut) && /aiRateLimit\(session, "ui-translate"/.test(ut) && /companyId, lang: lang\.code, hash/.test(ut) && /skipDuplicates: true/.test(ut) && /recordAiUsage/.test(ut) && /withUntrusted/.test(ut));
ok("the page translator skips boxes people type in, offers the English back, and is on only for a non-English choice", /TEXTAREA/.test(at) && /INPUT/.test(at) && /contenteditable/.test(at) && /Show original/.test(at) && /data-no-translate/.test(at) && /lang !== "en" && <AutoTranslate lang=\{lang\} \/>/.test(lay) && !/node:crypto/.test(rd("lib/uiAutoTranslate.ts")));
ok("the schema keeps translations per company, language and text", /@@unique\(\[companyId, lang, hash\]\)/.test(rd("prisma/schema.prisma")));

// ---- bugs found on review ----
import { addressMatches } from "../lib/addressMatch";
import { chunkForTranslate } from "../lib/uiAutoTranslate";
import { assessRequirements } from "../lib/licensing/rules";
ok("12 Baker Street is not matched to a flat inside 12 Baker Street, and the right home still matches", !addressMatches("12 Baker Street", "Flat 2, 12 Baker Street") && addressMatches("12 Baker Street", "12, Baker Street") && addressMatches("Flat 2, 12 Baker Street", "FLAT 2 12 BAKER STREET"));
const chunks = chunkForTranslate(Array.from({ length: 95 }, (_, i) => "Text number " + i));
ok("translation requests are split to fit the server limits", chunks.length === 3 && chunks.every((c) => c.length <= 40) && chunks.flat().length === 95 && chunkForTranslate(["x".repeat(300), ...Array.from({ length: 40 }, () => "y".repeat(300))]).every((c) => c.join("").length <= 8300) && chunkForTranslate([]).length === 0);
ok("a saved licence keeps its source when nothing about it changed", /sameExpiry && p\.licenceNumber === d\.licenceNumber && p\.licenceType === d\.licenceType \? \{\} : \{ licenceSource: "manual" \}/.test(rd("lib/actions/licensing.ts")));
ok("the property form no longer guesses bedrooms from the energy certificate", !/bedrooms: f\.bedrooms \|\|/.test(rd("app/dashboard/properties/new/new-property-form.tsx")));
let initSeen: any = null;
await fetchPublicText("https://x.gov.uk/a", (async (_u: string, init: any) => { initSeen = init; return resp(200, "a"); }) as any);
ok("redirects are never followed blindly by the browser layer, and the limit is 60 texts", initSeen?.redirect === "manual" && selectStrings(Array.from({ length: 61 }, () => "Hello there")) === null && selectStrings(Array.from({ length: 60 }, (_, i) => "Hello there " + i)) !== null);

// ---- Excel registers, the lookup check, unreadable EPC replies ----
import { xlsxToCsv, looksLikeXlsx, registerText } from "../lib/xlsxRead";
import { findInRegister } from "../lib/hmoRegister";
const xb = readFileSync(new URL("./fixtures/register.xlsx", import.meta.url));
const xc = xlsxToCsv(xb);
ok("an Excel register is read: first sheet only, quotes, commas, dates and numbers kept", looksLikeXlsx(xb) && xc.split("\n")[0] === "Address,Postcode,Licence No,Expiry,Notes" && xc.includes('"HM/5, ""A"""') && xc.includes("31/12/2030") && xc.includes("3 Elm Road,N1 1AA,77,,x") && !xc.includes("no\n") && xc.split("\n").length === 3);
const xe = xlsxToCsv(readFileSync(new URL("./fixtures/register-excel.xlsx", import.meta.url)));
ok("an Excel file saved by Excel (shared strings, rich text, date format, skipped column) is read", xe === "Property address,,Licence number,Expires\n7 Oak Road & Mews,,HMO/9,31/12/2029,\"Holder, Ltd\"".replace(/^/, "").replace('Expires\n', 'Expires\n') || xe.split("\n")[1] === '7 Oak Road & Mews,,HMO/9,31/12/2029,"Holder, Ltd"', xe);
const hit = findInRegister(xc, "12 Baker Street, London", "NW1 6XE");
ok("an address is found in a register that came from Excel", hit?.number === 'HM/5, "A"' && hit.expiry === "31/12/2030");
ok("plain CSV, a byte-order mark, old .xls and a damaged .xlsx are handled", (registerText(Buffer.from("\uFEFFAddress,Postcode\n1 A St,N1\n")) as any).text.startsWith("Address") && !registerText(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0, 0, 0, 0])).ok && !registerText(Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from("garbage")])).ok);
const bomb = Buffer.from(xb); for (let i = 0; i < bomb.length - 4; i++) if (bomb.readUInt32LE(i) === 0x02014b50) bomb.writeUInt32LE(0x7fffffff, i + 24);
ok("a file claiming a huge size is refused rather than expanded", !registerText(bomb).ok);
const ra2 = rd("lib/actions/licenceRegisters.ts");
ok("uploads and web addresses both go through the Excel reader, and the check is Admin/Manager only and rate limited", (ra2.match(/toRegisterText\(/g) || []).length >= 4 && /registerText\(bytes\)/.test(ra2) && /export async function checkLookups[\s\S]*?requireAdmin\(\)[\s\S]*?checkRateLimit\(`lookup-check:/.test(ra2) && /checkLookups/.test(rd("app/dashboard/settings/registers/check-button.tsx")) && /<CheckButton \/>/.test(rd("app/dashboard/settings/registers/page.tsx")) && /\.xlsx/.test(rd("app/dashboard/settings/registers/form.tsx")));
const odd = await lookupProperty({ address: "12 Baker Street", postcode: "NW1 6XE", country: "GB-ENG" }, ((u: string) => /postcodes\.io/.test(u) ? Promise.resolve({ ok: true, status: 200, json: async () => ({ result: { country: "England", codes: { admin_district: "E09000007" }, postcode: "NW1 6XE" } }) } as any) : /get-energy/.test(u) ? Promise.resolve({ ok: true, status: 200, json: async () => ({ data: [{ weirdA: 1, weirdB: 2 }] }) } as any) : Promise.reject(new Error("no"))) as any, { EPC_API_KEY: "k" });
const es = odd.sources.filter((s) => /EPC/.test(s.name));
ok("an energy-certificate reply with unknown field names is reported with those names, once", es.length === 1 && !es[0].ok && /not recognised \(saw: weirdA, weirdB\)/.test(es[0].note ?? ""));
console.log(`\nLimits removed: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
