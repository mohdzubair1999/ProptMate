import { readFileSync } from "node:fs";
let pass = 0, fail = 0;
const ok = (c: boolean, m: string) => { if (c) pass++; else { fail++; console.log("FAIL", m); } };
const pages = ["page", "about/page", "contact/page", "download/page", "privacy/page", "terms/page", "cookies/page", "features/page", "pricing/page", "help/page"];
const titles: string[] = [];
for (const p of pages) {
  const s = readFileSync(`app/${p}.tsx`, "utf8");
  const t = s.match(/title: "([^"]+)"/)?.[1] ?? s.match(/title: `([^`]+)`/)?.[1];
  ok(/export const metadata/.test(s) && !!t, `${p} has its own title`);
  ok(/description: /.test(s), `${p} has a description`);
  if (t) titles.push(t);
}
ok(new Set(titles).size === titles.length, "every public page has a different title");
const home = readFileSync("app/page.tsx", "utf8");
ok(/canonical: "\/"/.test(home) && /SoftwareApplication/.test(home) && /<JsonLd data=\{LD\}/.test(home), "home has a canonical link and structured data");
ok(!/"price"|aggregateRating|ratingValue|offers/.test(home), "structured data claims no prices or ratings");
const ld = readFileSync("components/site/JsonLd.tsx", "utf8");
ok(/replace\(\/<\/g/.test(ld), "structured data cannot close its script tag");
const sm = readFileSync("app/sitemap.ts", "utf8");
ok(!/lastModified: new Date\(\)/.test(sm), "sitemap does not claim everything changed just now");
const schema = readFileSync("prisma/schema.prisma", "utf8");
const block = (n: string) => schema.match(new RegExp(`^model ${n} \\{[\\s\\S]*?\\n\\}`, "m"))?.[0] ?? "";
for (const [m, f] of [["Property", "companyId"], ["Inspection", "propertyId"], ["InspectionItem", "inspectionId"], ["Photo", "inspectionItemId"], ["Template", "companyId"], ["User", "companyId"], ["ComplianceDocument", "propertyId"]]) ok(new RegExp(`@@index\\(\\[${f}\\]\\)`).test(block(m)), `${m} is indexed on ${f}`);
ok(!/@@unique\(\[(companyId|propertyId)\]\)/.test(schema.replace(/@@unique\(\[companyId, /g, "")), "no new unique rule was added (it would block the build)");
console.log(`${pass} passed, ${fail} failed`); if (fail) process.exit(1);
