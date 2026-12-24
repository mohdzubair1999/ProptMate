import { readFileSync } from "node:fs";
import { FEATURE_GROUPS, FEATURE_COUNT, FOOTER_LINKS } from "../lib/siteContent";
import { UI_KEYS, ui, UI_TRANSLATED_CODES } from "../lib/uiText";
let pass = 0, fail = 0; const ok = (n: string, c: boolean, x: any = "") => { c ? pass++ : (fail++, console.log("FAIL:", n, JSON.stringify(x).slice(0, 300))); };
const rd = (p: string) => readFileSync(p, "utf8");

const titles = FEATURE_GROUPS.flatMap((g) => g.items.map((i) => i.title));
ok("the feature list is complete and clean: unique titles, real sentences, ids usable as page anchors", FEATURE_COUNT === titles.length && FEATURE_COUNT >= 40 && new Set(titles).size === titles.length && FEATURE_GROUPS.every((g) => /^[a-z]+$/.test(g.id) && g.items.length >= 5 && g.items.every((i) => i.title.length > 3 && i.detail.length > 40 && /[.]$/.test(i.detail))) && new Set(FEATURE_GROUPS.map((g) => g.id)).size === FEATURE_GROUPS.length);
ok("no feature text promises what the app does not do", !/\b(guarantee|100%|instant legal|legal advice|always valid)\b/i.test(JSON.stringify(FEATURE_GROUPS)));
ok("the licensing features are all on the site", ["Address lookup", "What licence applies", "Is it valid?", "Council registers", "Gentle renewal reminders"].every((t) => titles.includes(t)));
const home = rd("app/page.tsx"), feat = rd("app/features/page.tsx"), price = rd("app/pricing/page.tsx");
ok("home, features and pricing share one top bar and footer", [home, feat, price].every((s) => /<SiteNav \/>/.test(s) && /<SiteFooter \/>/.test(s)));
ok("the home page numbers come from the real data, not typed in", /FEATURE_COUNT/.test(home) && /UI_LANGUAGES\.length/.test(home) && /CURRENCIES\.length/.test(home) && /Example ·/.test(home));
ok("the features page lists every group with a jump link", /FEATURE_GROUPS\.map\(\(g\) => <a key=\{g\.id\} href=\{`#\$\{g\.id\}`\}/.test(feat) && /id=\{g\.id\}/.test(feat));
ok("the sitemap lists the features page and every footer link is a real page", /"\/features"/.test(rd("app/sitemap.ts")) && FOOTER_LINKS.every((l) => /^\/[a-z-]+$/.test(l.href) && rd(`app${l.href}/page.tsx`).length > 50));
// dashboard
ok("Licensing is part of Compliance: one sidebar entry and one phone tab for both, no separate Licensing entry, and Compliance lights up on every licensing page", !/dashboard\/licensing/.test(rd("app/dashboard/sidebar.tsx").split("export default")[0]) && !/href: "\/dashboard\/licensing"/.test(rd("app/dashboard/mobile-tab-bar.tsx")) && /inComplianceArea\(pathname\)/.test(rd("app/dashboard/sidebar.tsx")) && /inComplianceArea\(pathname\)/.test(rd("app/dashboard/mobile-tab-bar.tsx")) && /dashboard\/licensing/.test(rd("lib/complianceArea.ts")) && /settings\/registers/.test(rd("lib/complianceArea.ts")) && UI_KEYS.includes("licensing" as any));
const lp = rd("app/dashboard/licensing/page.tsx");
ok("the Licensing page only reads this company's properties, never archived ones, and sorts what needs a look first", /where: \{ companyId, archivedAt: null \}/.test(lp) && /companyId\s*\? await prisma\.property\.findMany/.test(lp) && /expired: 0, missing: 1, expiring: 2/.test(lp) && /take: 1000/.test(lp));
ok("the Licensing page counts and filters by the same groups", /\["expired", "expiring", "missing"\]\.includes\(s\) \? "attention"/.test(lp) && /group\(x\.a\.status\.status\) === show/.test(lp) && /LicensingTabs active="overview"/.test(lp) && /Look up an address/.test(lp));
ok("only an Admin or Manager is shown the registers and schemes tabs", /u\?\.role === "ADMIN" \|\| u\?\.role === "MANAGER"/.test(lp) && /canManage=\{canRegisters\}/.test(lp) && /!t\.staff \|\| canManage/.test(rd("components/licensing/LicensingTabs.tsx")));
ok("the dashboard card links to the page, and each row links to the property's licensing section", /href="\/dashboard\/licensing"/.test(rd("components/LicenceAttentionCard.tsx")) && /#licensing/.test(lp) && /id="licensing"/.test(rd("app/dashboard/properties/[id]/licensing-section.tsx")));
const dp = rd("app/dashboard/page.tsx");
ok("the licence card sits below the greeting, not above it", dp.indexOf("<LicenceAttentionCard") > dp.indexOf("getGreeting()") && (dp.match(/<LicenceAttentionCard/g) || []).length === 1);
ok("the dashboard is wider and centred on big screens", /max-w-\[1500px\]/.test(rd("app/dashboard/layout.tsx")) && /xl:w-72/.test(rd("app/dashboard/sidebar.tsx")));
const chat = rd("lib/websiteChatKnowledge.ts");
ok("the website chat knows the licensing features and points to the Pricing page, not 'no pricing'", /Licensing lookup/.test(chat) && /Section 257/.test(chat) && /never legal advice/.test(chat) && /Deposit tools/.test(chat) && /public Pricing page \(\/pricing\)/.test(chat) && !/doesn't publish pricing/.test(chat) && !/£\s?\d|€\s?\d/.test(chat));
// ---- quick address check ----
const qa = rd("lib/actions/licensing.ts"), qp = rd("app/dashboard/licensing/quick-check.tsx"), np = rd("app/dashboard/properties/new/page.tsx"), nf = rd("app/dashboard/properties/new/new-property-form.tsx");
ok("the quick check runs the normal lookup (sign-in, rate limit, company registers) and saves nothing", /export async function quickLicenceCheck[\s\S]*?await lookupAddress\(/.test(qa) && !/export async function quickLicenceCheck[\s\S]*?prisma\.property\.(create|update)/.test(qa.slice(qa.indexOf("export async function quickLicenceCheck"))));
ok("the quick check builds its answer from the same rules, with no council scheme assumed and only sensible numbers accepted", /assessRequirements\(\{ nation, occupants: num\(input\.occupants\)[\s\S]*?councilAdditionalScheme: !!input\.additionalScheme, councilSelectiveScheme: !!input\.selectiveScheme/.test(qa) && /n >= 0 && n < 100/.test(qa));
ok("the page shows the check at the top, says it saves nothing, and offers Save as a property with the address filled in", /<QuickCheckPanel \/>/.test(rd("app/dashboard/licensing/page.tsx")) && /This is a look-up only: nothing is saved\./.test(qp) && /properties\/new\?\$\{new URLSearchParams\(\{ address, postcode/.test(qp) && /Guidance only\. The council has the final say/.test(qp) && /Likely needed/.test(rd("lib/licensing/present.ts")) && /May apply/.test(rd("lib/licensing/present.ts")));
ok("the Add property form starts from the address passed in, with lengths limited and only a known country accepted", /start=\{\{ address: String\(q\.address \?\? ""\)\.slice\(0, 200\)/.test(np) && /COUNTRY_OPTIONS\.some\(\(o\) => o\.value === start\.country\)/.test(nf) && /\.\.\.\(start\?\.address \? \{ address: start\.address \} : \{\}\)/.test(nf));
import { assessRequirements } from "../lib/licensing/rules";
const F = { nation: "england" as const, occupants: null, households: null, sharedFacilities: false, storeys: null, convertedBuilding: false, councilAdditionalScheme: false, councilSelectiveScheme: false };
const lv = (r: any[], t: string) => r.find((x) => x.type === t)?.level;
ok("rules behind the check: 5 people sharing in England need a mandatory licence; nothing known gives 'may apply', not a firm answer", lv(assessRequirements({ ...F, occupants: 5, households: 2, sharedFacilities: true }), "mandatory_hmo") === "required" && lv(assessRequirements({ ...F }), "mandatory_hmo") !== "required");
console.log(`\nSite and licensing page: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
