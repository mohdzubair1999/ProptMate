import { readFileSync } from "node:fs";
import { GUIDE, GLOSSARY, GUIDE_ANCHOR, sectionsFor, GUIDE_CHECKED } from "../lib/licensing/guide";
import { timelineView } from "../lib/licensing/timeline";
import { LICENCE_LABELS } from "../lib/licensing/rules";
let pass = 0, fail = 0; const ok = (n: string, c: boolean, x: any = "") => { c ? pass++ : (fail++, console.log("FAIL:", n, JSON.stringify(x).slice(0, 300))); };
const rd = (f: string) => readFileSync(f, "utf8");
const all = JSON.stringify(GUIDE);

ok("section ids are unique and every one has plain-English points", new Set(GUIDE.map((s) => s.id)).size === GUIDE.length && GUIDE.every((s) => s.lead.length > 10 && s.points.length >= 1 && s.title.length > 3));
ok("every licence type on the licence check links to a section that exists", Object.values(GUIDE_ANCHOR).every((a) => GUIDE.some((s) => s.id === a)) && Object.keys(LICENCE_LABELS).every((k) => Object.keys(GUIDE_ANCHOR).includes((LICENCE_LABELS as any)[k])));
ok("the checked national figures are stated", /6\.51/.test(all) && /10\.22/.test(all) && /4\.64/.test(all) && /£30,000/.test(all) && /12 months' rent/.test(all) && /up to 5 years/.test(all) && /5 or more people from 2 or more households/.test(all) && /23 December 2024/.test(all));
ok("it says when it was checked, and that the council has the final say", /20\d\d/.test(GUIDE_CHECKED) && /council has the final say/.test(rd("app/dashboard/licensing/guide/page.tsx")));
ok("the tone is calm: no shouting, no threats", !/\b(must immediately|beware|illegal|crack ?down|heavy fine)\b/i.test(all) && !/!/.test(all));
ok("choosing a nation shows what applies there, plus the everywhere sections", sectionsFor("scotland").some((s) => s.id === "scotland") && !sectionsFor("scotland").some((s) => s.id === "mandatory") && sectionsFor("scotland").some((s) => s.id === "ready") && sectionsFor(null).length === GUIDE.length && sectionsFor("england").some((s) => s.id === "selective") && !sectionsFor("england").some((s) => s.id === "ni"));
ok("the glossary has the words used on the licence screens", ["HMO", "Mandatory licence", "Additional licence", "Selective licence", "Article 4 direction", "Ward", "EICR", "EPC"].every((t) => GLOSSARY.some((g) => g.term === t)) && GLOSSARY.every((g) => g.plain.length > 15));

// timeline
const D = (s: string) => new Date(s + "T00:00:00Z");
const NOW = D("2026-12-23");
let t = timelineView(D("2024-12-23"), D("2029-12-23"), NOW);
ok("two years into a five year licence: 40%, years left", t!.pct > 39 && t!.pct < 41 && /3 years left/.test(t!.label) && t!.tone === "calm", t);
t = timelineView(D("2022-02-01"), D("2027-02-01"), NOW);
ok("under 90 days is a quiet heads-up, with the days", t!.tone === "notice" && t!.label === "40 days left", t);
t = timelineView(D("2022-01-20"), D("2027-01-20"), NOW);
ok("under 30 days is the stronger tone", t!.tone === "attention" && /28 days left/.test(t!.label), t);
t = timelineView(D("2020-01-01"), D("2025-01-01"), NOW);
ok("an ended licence is full, and says how long ago", t!.pct === 100 && t!.tone === "attention" && /^Ended/.test(t!.label), t);
t = timelineView(null, D("2027-12-23"), NOW);
ok("without a start date it assumes 5 years, never NaN", Number.isFinite(t!.pct) && t!.pct > 75 && t!.pct < 85, t);
ok("no end date, no bar; an invalid date is no bar", timelineView(null, null, NOW) === null && timelineView(D("2024-01-01"), new Date("x"), NOW) === null);
t = timelineView(D("2026-12-30"), D("2031-12-30"), NOW);
ok("a licence that has not started yet is 0%, not negative", t!.pct === 0, t);

// wiring
const lic = rd("app/dashboard/licensing/page.tsx"), sec = rd("app/dashboard/properties/[id]/licensing-section.tsx"), needs = rd("components/licensing/LicenceNeeds.tsx");
ok("the licensing page links to the guide and shows the noted schemes, only this company's", /<LicensingTabs active="overview"/.test(lic) && !/data-testid="guide-link"/.test(lic) && /data-testid="scheme-overview"/.test(lic) && /councilLicencePlan\.findMany\(\{ where: \{ companyId \}/.test(lic));
ok("each licence type has a 'What does this mean?' link", /data-testid="learn-more"/.test(needs) && /licensing\/guide#/.test(needs));
ok("the property page shows the timeline when there is an end date", /p\.licenceExpiry && <div className="mt-4"><LicenceTimeline/.test(sec));
const tabs = rd("components/licensing/LicensingTabs.tsx"), gp = rd("app/dashboard/licensing/guide/page.tsx");
ok("one tab bar (certificates, licences, guide, registers, schemes) on every page of Compliance; registers and schemes only for Admin or Manager; the current tab is marked", /\/dashboard\/licensing\/guide/.test(tabs) && /settings\/registers/.test(tabs) && /settings\/schemes/.test(tabs) && /!t\.staff \|\| canManage/.test(tabs) && /aria-current/.test(tabs) && /<LicensingTabs active="guide"/.test(gp) && /ADMIN" \|\| role === "MANAGER"/.test(gp));
ok("the header keeps just one main button", (lic.match(/Look up an address/g) ?? []).length === 1 && !/Council registers<\/Link>/.test(lic));
ok("Compliance shows the same tabs, and so do the registers and schemes pages", /<LicensingTabs active="certificates"/.test(rd("app/dashboard/compliance/page.tsx")) && /<LicensingTabs active="registers"/.test(rd("app/dashboard/settings/registers/page.tsx")) && /<LicensingTabs active="schemes"/.test(rd("app/dashboard/settings/schemes/page.tsx")) && /key: "certificates"/.test(tabs));
ok("the section is one place called Compliance on every tab", [lic, gp, rd("app/dashboard/compliance/page.tsx")].every((t) => />Compliance<\/h1>/.test(t)));
console.log(`\nlicensingGuide: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
