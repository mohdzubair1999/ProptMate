import { readFileSync } from "node:fs";
import { readAreaFromPostcode, readPlanningEntities, summariseCrime, areaChecks, emptyArea } from "../lib/areaInfo";
import { noticesFor, covers, norm, splitWards, type Plan } from "../lib/licensing/upcoming";
import { lookupProperty } from "../lib/propertyLookup";
let pass = 0, fail = 0; const ok = (n: string, c: boolean, x: any = "") => { c ? pass++ : (fail++, console.log("FAIL:", n, JSON.stringify(x).slice(0, 400))); };
const rd = (f: string) => readFileSync(f, "utf8");

// ward and friends from a postcodes.io answer
const a = readAreaFromPostcode({ admin_ward: "Callowland", codes: { admin_ward: "E05009484" }, parliamentary_constituency: "Watford", region: "East of England", parish: null, lsoa: "Watford 005B" });
ok("ward, constituency, region are read", a.ward === "Callowland" && a.wardCode === "E05009484" && a.constituency === "Watford" && a.region === "East of England" && a.parish === null);
ok("odd values never throw", readAreaFromPostcode(null).ward === null && readAreaFromPostcode({ admin_ward: 5 }).ward === null);

// planning entities
const flags = readPlanningEntities({ entities: [{ dataset: "conservation-area", name: "Nascot" }, { dataset: "article-4-direction-area", name: "Watford A4" }, { dataset: "flood-risk-zone", "flood-risk-level": "3", name: "x" }, { dataset: "something-else", name: "ignore" }] });
ok("designations are named and grouped, others ignored", flags.map((f) => f.key).join() === "article4,conservation,flood" && flags.find((f) => f.key === "flood")!.label === "Flood risk zone 3" && flags.find((f) => f.key === "conservation")!.names[0] === "Nascot", flags);
ok("an empty or odd answer gives no flags", readPlanningEntities({}).length === 0 && readPlanningEntities(null).length === 0 && readPlanningEntities({ entities: "no" }).length === 0);

// crime
const c = summariseCrime([{ category: "burglary", month: "2026-10" }, { category: "burglary" }, { category: "violent-crime" }, { category: "anti-social-behaviour" }, { category: "burglary" }, {}]);
ok("incidents are counted, top categories in plain words", c!.total === 6 && c!.month === "2026-10" && c!.top[0].category === "burglary" && c!.top[0].count === 3 && c!.top.length === 3, c);
ok("a non-list answer is no data", summariseCrime({}) === null);

// fetch mock: which services are asked, in which country
const calls: string[] = [];
const mk = (over: Record<string, any> = {}) => (async (url: any) => {
  const u = String(url); calls.push(u);
  const j = (b: any, status = 200) => ({ ok: status < 300, status, headers: new Headers(), json: async () => b, text: async () => JSON.stringify(b) }) as any;
  if (u.includes("postcodes.io")) return j({ result: { country: over.country ?? "England", admin_district: "Watford", admin_ward: "Callowland", parliamentary_constituency: "Watford", codes: { admin_district: "E07000103", admin_ward: "E05" }, latitude: 51.66, longitude: -0.4, postcode: "WD17 1AA" } });
  if (u.includes("planning.data.gov.uk")) return over.planning ?? j({ entities: [{ dataset: "article-4-direction-area", name: "Watford A4" }] });
  if (u.includes("data.police.uk")) return over.police ?? j([{ category: "burglary", month: "2026-10" }]);
  return j({}, 404);
}) as any;
let lk = await lookupProperty({ address: "1 High St, WD17 1AA", postcode: "WD17 1AA" }, mk(), {});
ok("an English address gets ward, planning flag and incidents", lk.area?.ward === "Callowland" && lk.area.flags[0]?.key === "article4" && lk.area.planningChecked && lk.area.crime?.total === 1 && lk.sources.some((s) => /Planning/.test(s.name) && s.ok), lk.area);
ok("the planning request carries the position and every dataset", calls.some((u) => /planning\.data\.gov\.uk\/entity\.json\?latitude=51\.66&longitude=-0\.4/.test(u) && /dataset=conservation-area/.test(u) && /dataset=flood-risk-zone/.test(u)));
calls.length = 0;
lk = await lookupProperty({ address: "1 High St, CF10 1AA", postcode: "CF10 1AA" }, mk({ country: "Wales" }), {});
ok("Wales: police yes, planning (England only) not asked", calls.some((u) => u.includes("data.police.uk")) && !calls.some((u) => u.includes("planning.data.gov.uk")) && lk.area?.planningChecked === false);
calls.length = 0;
lk = await lookupProperty({ address: "1 High St, EH1 1AA", postcode: "EH1 1AA" }, mk({ country: "Scotland" }), {});
ok("Scotland: neither is asked, the ward still shows", !calls.some((u) => u.includes("data.police.uk") || u.includes("planning.data")) && lk.area?.ward === "Callowland");
lk = await lookupProperty({ address: "1 High St, WD17 1AA", postcode: "WD17 1AA" }, mk({ planning: { ok: false, status: 500, headers: new Headers(), json: async () => ({}) }, police: { ok: false, status: 404, headers: new Headers(), json: async () => ({}) } }), {});
ok("services that fail are named, and 'no designations' is never claimed", lk.area?.planningChecked === false && lk.area.flags.length === 0 && lk.area.crime === null && lk.sources.some((s) => /Planning/.test(s.name) && !s.ok) && lk.sources.some((s) => /Police/.test(s.name) && !s.ok), lk.sources);
const throwing = (async (u: any) => { if (String(u).includes("postcodes.io")) return mk()(u); throw new Error("down"); }) as any;
lk = await lookupProperty({ address: "1 High St, WD17 1AA", postcode: "WD17 1AA" }, throwing, {});
ok("a service that is unreachable never throws", lk.area?.ward === "Callowland" && lk.area.flags.length === 0);

// schemes
const NOW = new Date("2026-12-22T12:00:00Z");
const P = (o: Partial<Plan>): Plan => ({ id: "p" + Math.random(), councilCode: "E07000103", councilName: "Watford", kind: "selective", status: "proposed", wards: "", startDate: null, endDate: null, url: null, note: null, ...o });
const W = { councilCode: "E07000103", council: "Watford Borough Council", ward: "Callowland" };
ok("names are compared loosely (ward, ampersand, case, council words)", norm("Callowland Ward") === norm("callowland") && norm("St. Mary's & Holywell") === norm("st mary s and holywell ward") && splitWards("A, B;\nC").length === 3);
ok("a whole-council scheme covers every address in it; another council's does not", covers(P({}), W) === "whole_council" && covers(P({ councilCode: "E09000007", councilName: "Camden" }), W) === null);
ok("a ward scheme covers its ward only", covers(P({ wards: "Central, Callowland" }), W) === "this_ward" && covers(P({ wards: "Central, Holywell" }), W) === null && covers(P({ wards: "Callowland" }), { ...W, ward: null }) === null);
ok("the council can match by name when no code was typed", covers(P({ councilCode: null, councilName: "Watford" }), { councilCode: null, council: "Watford Borough Council", ward: null }) === "whole_council");
let n = noticesFor([P({ status: "approved", startDate: new Date("2027-03-01T00:00:00Z"), wards: "Callowland" })], W, NOW);
ok("a coming scheme says when, in days, and is calm", n.length === 1 && n[0].phase === "coming" && n[0].days === 69 && /due to start on 1 March 2027 \(in 69 days\)/.test(n[0].text) && /Callowland ward/.test(n[0].text) && !/must|illegal|fine|penalt/i.test(n[0].text), n);
n = noticesFor([P({ status: "consulting" })], W, NOW);
ok("a consultation without a date says so", n[0].phase === "coming" && /out for consultation, with no start date yet/.test(n[0].text) && n[0].days === null);
n = noticesFor([P({ status: "in_force", startDate: new Date("2025-06-01T00:00:00Z"), endDate: new Date("2030-06-01T00:00:00Z") })], W, NOW);
ok("a scheme in force is shown as in force", n[0].phase === "in_force" && /in force/.test(n[0].text));
n = noticesFor([P({ status: "in_force", startDate: new Date("2021-06-01T00:00:00Z"), endDate: new Date("2027-04-01T00:00:00Z") })], W, NOW);
ok("one ending within a year says it is ending", n[0].phase === "ending" && /due to end on 1 April 2027/.test(n[0].text));
n = noticesFor([P({ status: "in_force", startDate: new Date("2020-06-01T00:00:00Z"), endDate: new Date("2025-06-01T00:00:00Z") })], W, NOW);
ok("a finished scheme is not shown", n.length === 0);
n = noticesFor([P({ status: "approved", startDate: new Date("2027-09-01T00:00:00Z") }), P({ status: "approved", startDate: new Date("2027-02-01T00:00:00Z") }), P({ status: "in_force", startDate: new Date("2024-01-01T00:00:00Z") })], W, NOW);
ok("coming schemes come first, soonest first", n.map((x) => x.phase).join() === "coming,coming,in_force" && n[0].days! < n[1].days!);
ok("a start date that has passed counts as started even if still 'approved'", noticesFor([P({ status: "approved", startDate: new Date("2026-01-01T00:00:00Z") })], W, NOW)[0].phase === "in_force");

// wiring
const act = rd("lib/actions/licencePlans.ts"), page = rd("app/dashboard/settings/schemes/page.tsx"), qc = rd("lib/actions/licensing.ts"), card = rd("components/licensing/AreaCard.tsx");
ok("schemes are saved and removed only by Admin or Manager, scoped to the company", /u\.role !== "ADMIN" && u\.role !== "MANAGER"\)\) return \{ error/.test(act) && /deleteMany\(\{ where: \{ id, companyId: u\.companyId \}/.test(act) && /createdById: u\.id/.test(act));
ok("the lookup of schemes by company is not a callable server action", !/plansTouching/.test(act) && /export async function plansTouching\(companyId/.test(rd("lib/licensing/plansTouching.ts")) && !/"use server"/.test(rd("lib/licensing/plansTouching.ts")));
ok("the page lists only this company's schemes", /findMany\(\{ where: \{ companyId: u\.companyId \}/.test(page));
ok("the quick check and the property page pass the ward to the scheme match", /plansTouching\(u0\.companyId, \{[^}]*ward: r\.data\.area\?\.ward/.test(qc) && /plansTouching\(property\.companyId, \{[^}]*ward: snapWard/.test(rd("app/dashboard/properties/[id]/page.tsx")));
ok("the card and the settings link exist", /data-testid="area-card"/.test(card) && /settings\/schemes/.test(rd("app/dashboard/settings/page.tsx")) && /model CouncilLicencePlan/.test(rd("prisma/schema.prisma")) && /licencePlans CouncilLicencePlan\[\]/.test(rd("prisma/schema.prisma")));
console.log(`\nareaAndSchemes: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
