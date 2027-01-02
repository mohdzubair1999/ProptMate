import { readFileSync } from "node:fs";
import { applyApplication, appliedText, tenancyHeadsUp, renewalMonths, renewalsIcs, stakesNote, schemeSignals, CHASE_AFTER_DAYS } from "../lib/licensing/advanced";
import { assess } from "../lib/licensing/assess";
import { statusView } from "../lib/licensing/calm";
import { parseLicenceForm } from "../lib/licensing/parse";
let pass = 0, fail = 0; const ok = (n: string, c: boolean, x: any = "") => { c ? pass++ : (fail++, console.log("FAIL:", n, JSON.stringify(x).slice(0, 400))); };
const rd = (p: string) => readFileSync(p, "utf8");
const D = (s: string) => new Date(s + "T00:00:00Z");
const NOW = D("2026-12-17");

// ---- application tracker ----
const missing = { status: "missing" as const, daysLeft: null, note: "x" };
const expired = { status: "expired" as const, daysLeft: -10, note: "x" };
const a1 = applyApplication(missing, D("2026-12-10"), NOW);
ok("a missing licence with an application sent becomes 'applied', with the days since sending", a1.status === "applied" && a1.daysLeft === 7, a1);
ok("an expired licence with an application sent also becomes 'applied'", applyApplication(expired, D("2026-12-17"), NOW).status === "applied" && applyApplication(expired, D("2026-12-17"), NOW).daysLeft === 0);
ok("a valid, expiring, unknown or not-required status is never changed by an application", (["valid", "expiring", "unknown", "not_required"] as const).every((s) => applyApplication({ status: s, daysLeft: 5, note: "n" }, D("2026-12-10"), NOW).status === s));
ok("no application date means no change", applyApplication(missing, null, NOW).status === "missing" && applyApplication(missing, undefined, NOW).status === "missing");
ok("an application date in the future never gives negative days", applyApplication(missing, D("2026-12-30"), NOW).daysLeft === 0);
ok("the chase nudge starts exactly at 12 weeks (84 days), not before", CHASE_AFTER_DAYS === 84 && !/12 weeks/.test(appliedText(83).next) && /over 12 weeks/.test(appliedText(84).next) && /proof of sending/.test(appliedText(5).next));
ok("the 'applied' wording is calm and clear", (() => { const v = statusView("applied", 9); return v.label === "Application sent" && v.tone === "notice" && /9 days ago/.test(v.headline) && /1 day ago/.test(statusView("applied", 1).headline) && /today/.test(statusView("applied", 0).headline); })());
const base = { country: "GB-ENG", occupants: 6, households: 3, sharedFacilities: true, storeys: 2, convertedBuilding: false, councilAdditionalScheme: false, councilSelectiveScheme: false, type: "house", licenceType: null, licenceNumber: null, licenceStart: null, licenceExpiry: null };
ok("assess: a 6-person shared house with no licence is 'missing', and 'applied' once an application is recorded", assess(base).status.status === "missing" && assess({ ...base, licenceApplicationDate: new Date(Date.now() - 5 * 86400000) }).status.status === "applied");
ok("assess: a granted, in-date licence wins over an old application", assess({ ...base, licenceType: "mandatory_hmo", licenceNumber: "1", licenceStart: D("2026-01-01"), licenceExpiry: D("2031-01-01"), licenceApplicationDate: D("2025-12-01") }).status.status === "valid");

// ---- saving the application ----
const fd = (o: Record<string, string>) => { const f = new FormData(); f.set("country", "GB-ENG"); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };
const good = parseLicenceForm(fd({ licenceApplicationDate: "2026-12-01", licenceApplicationRef: "  APP/123  " }));
ok("an application date and reference are saved (reference trimmed)", good.ok && good.data.licenceApplicationDate?.toISOString().slice(0, 10) === "2026-12-01" && good.data.licenceApplicationRef === "APP/123", good);
ok("an empty application is allowed and stored as nothing", (() => { const r = parseLicenceForm(fd({})); return r.ok && r.data.licenceApplicationDate === null && r.data.licenceApplicationRef === null; })());
ok("a bad or future application date is refused with a plain message", (() => { const a = parseLicenceForm(fd({ licenceApplicationDate: "31/12/2026" })); const b = parseLicenceForm(fd({ licenceApplicationDate: "2099-01-01" })); return !a.ok && /Application date/.test(a.error) && !b.ok && /future/.test(b.error); })());

// ---- the heads-up before a new tenancy ----
ok("heads-up: expired and missing say what to do; applied reassures; expiring only when within 30 days; fine licences say nothing", /ended 12 days ago/.test(tenancyHeadsUp("expired", -12) ?? "") && /ended 1 day ago/.test(tenancyHeadsUp("expired", -1) ?? "") && /none is recorded/.test(tenancyHeadsUp("missing", null) ?? "") && /proof of sending/.test(tenancyHeadsUp("applied", 3) ?? "") && /ends in 30 days/.test(tenancyHeadsUp("expiring", 30) ?? "") && tenancyHeadsUp("expiring", 31) === null && ["valid", "not_required", "unknown"].every((s) => tenancyHeadsUp(s as any, 100) === null));

// ---- renewal calendar ----
const rows = [
  { id: "a", address: "1 A St", expiry: D("2026-12-17") },   // today: not ended
  { id: "b", address: "2 B St", expiry: D("2026-12-16") },   // yesterday: ended
  { id: "c", address: "3 C St", expiry: D("2027-01-05") },
  { id: "d", address: "4 D St", expiry: D("2027-01-30") },
  { id: "e", address: "5 E St", expiry: D("2027-11-30") },   // 12th month (Dec 2026 is the 1st): included
  { id: "f", address: "6 F St", expiry: D("2027-12-01") },   // 13th month: left out
  { id: "g", address: "7 G St", expiry: null },
];
const m = renewalMonths(rows, NOW);
ok("calendar: ended first, then months in order, nothing beyond 12 months, no licence without a date", m.map((x) => x.key).join() === "ended,2026-12,2027-01,2027-11" && m[0].items[0].id === "b" && m[1].items[0].id === "a" && m[2].items.map((i) => i.id).join() === "c,d" && m[2].label === "January 2027" && !m.some((x) => x.items.some((i) => i.id === "f" || i.id === "g")), m.map((x) => x.key));
ok("calendar: an empty portfolio gives an empty calendar", renewalMonths([], NOW).length === 0);

const ics = renewalsIcs([{ id: "p1", address: "Flat 2, 5 Rose Rd; Hemel, UK", expiry: D("2027-06-30") }, { id: "p2", address: "Old", expiry: D("2026-12-01") }, { id: "p3", address: "None", expiry: null }], NOW);
ok("calendar file: valid shape with CRLF lines", ics.startsWith("BEGIN:VCALENDAR\r\n") && ics.endsWith("END:VCALENDAR\r\n") && !/[^\r]\n/.test(ics));
ok("calendar file: a start-renewal event 90 days before and an end event on the day, as all-day events", /UID:p1-start@proptmate/.test(ics) && /DTSTART;VALUE=DATE:20270401/.test(ics) && /UID:p1-end@proptmate/.test(ics) && /DTSTART;VALUE=DATE:20270630/.test(ics) && /DTEND;VALUE=DATE:20270701/.test(ics), ics);
ok("calendar file: text is escaped (semicolon, comma), a past start date is skipped but its end event stays, no-date licences are left out", /SUMMARY:Licence ends: Flat 2\\, 5 Rose Rd\\; Hemel\\, UK/.test(ics) && !/UID:p2-start/.test(ics) && /UID:p2-end/.test(ics) && !/p3/.test(ics) && (ics.match(/BEGIN:VEVENT/g) ?? []).length === 3);

// ---- what is at stake ----
ok("stakes note: England only, and only for missing or ended licences, with a not-legal-advice line", /£30,000/.test(stakesNote("england", "missing") ?? "") && /12 months/.test(stakesNote("england", "expired") ?? "") && /not legal advice/.test(stakesNote("england", "missing") ?? "") && stakesNote("england", "valid") === null && stakesNote("england", "applied") === null && stakesNote("wales", "missing") === null && stakesNote("scotland", "expired") === null);

// ---- what other companies have reported ----
ok("scheme reports: shown only once two OTHER companies agree, worded as a report and never as fact", schemeSignals({ additional: 1, selective: 1 }).length === 0 && schemeSignals({ additional: 2, selective: 0 }).length === 1 && /2 other ProptMate companies have reported a additional|2 other ProptMate companies have reported an? additional/.test(schemeSignals({ additional: 2, selective: 0 })[0]) && /Not checked by us/.test(schemeSignals({ additional: 5, selective: 3 })[1]) && schemeSignals({ additional: 5, selective: 3 }).length === 2 && schemeSignals(null).length === 0 && schemeSignals(undefined).length === 0);

// ---- wiring (source checks) ----
const sr = rd("lib/licensing/schemeReports.ts"), act = rd("lib/actions/licensing.ts");
ok("scheme reports never count the company's own, and only counts leave the function", /companyId: \{ not: ownCompanyId \}/.test(sr) && /_count: \{ _all: true \}/.test(sr) && !/companyId:\s*r\./.test(sr));
ok("a company's report is withdrawn when it unticks the box and no other property of theirs in that council still says so", /deleteMany/.test(sr) && /still === 0/.test(sr));
ok("saving the licence records the scheme report, and the address check shows the counts", /syncSchemeReports\(u\.companyId, p\.localAuthorityCode/.test(act) && /schemeCountsFor\(r\.data\.localAuthorityCode, u0\.companyId\)/.test(act));
ok("the check-in form shows the licence heads-up only for a check-in", /type === "check-in" && propertyId && licenceNotes\[propertyId\]/.test(rd("app/dashboard/inspections/new/new-inspection-form.tsx")));
ok("the calendar download is for signed-in staff of the company only", /getSession\(\)/.test(rd("app/api/licensing/renewals/route.ts")) && /role === "CLIENT"/.test(rd("app/api/licensing/renewals/route.ts")) && /companyId: u\.companyId/.test(rd("app/api/licensing/renewals/route.ts")));
ok("the attention card and the licensing page both pass the application date to assess (so an application really calms the alert)", /licenceApplicationDate: true/.test(rd("components/LicenceAttentionCard.tsx")) && /licenceApplicationDate: true/.test(rd("app/dashboard/licensing/page.tsx")) && /licenceApplicationDate: true/.test(rd("app/dashboard/inspections/new/page.tsx")));
ok("the cron reminder email is not affected: an applied property with an old licence still gets its end-date reminders (reminders read licenceExpiry only)", /licenceExpiry: \{ not: null \}/.test(rd("app/api/cron/compliance-alerts/route.ts")));

console.log(`advancedLicensing: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
