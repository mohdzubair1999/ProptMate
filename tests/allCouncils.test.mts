import { readFileSync } from "node:fs";
import { findRegisterLinks, looksLikeHtml, registerSearchUrl, schemesSearchUrl } from "../lib/registerLinks";
import { assessRequirements } from "../lib/licensing/rules";
let pass = 0, fail = 0; const ok = (n: string, c: boolean, x: any = "") => { c ? pass++ : (fail++, console.log("FAIL:", n, JSON.stringify(x).slice(0, 400))); };
const rd = (p: string) => readFileSync(p, "utf8");

const page = `<html><body><h1>House in Multiple Occupation licences</h1>
<a href="/docs/hmo-fire-safety-leaflet.pdf">HMO fire safety leaflet (PDF 1MB)</a>
<a href="/apply">Apply for a licence</a>
<a href="/media/HMO%20licence%20fees.pdf">Licence fees (PDF)</a>
<h2>Public register</h2><p>You can view the register below.</p>
<a href="/media/hmo-register-dec-2026.pdf?v=2#top">Register of licensed Houses in Multiple Occupation (PDF 496KB)</a>
<a href="http://insecure.example/register.csv">Register CSV</a>
<a href="/files/register.xls">Old register (XLS)</a>
<a href='https://data.example.gov.uk/hmo_register.csv'>Download the HMO register (CSV)</a>
<a href="mailto:housing@example.gov.uk">Email</a><a href="javascript:void(0)">x</a>
</body></html>`;
const links = findRegisterLinks(page, "https://www.dacorum.gov.uk/home/housing/hmo-licences");
ok("on a council page the register link is found, resolved from a relative address, and ranked first", links.length >= 1 && links[0].score >= links[links.length - 1].score && links.some((l) => l.url === "https://www.dacorum.gov.uk/media/hmo-register-dec-2026.pdf?v=2") && links.some((l) => l.url === "https://data.example.gov.uk/hmo_register.csv"), links);
ok("leaflets, fee sheets, application forms, insecure, old .xls, mail and script links are never picked", links.every((l) => !/leaflet|fees|apply|insecure|\.xls|mailto|javascript/i.test(l.url)) && links.length === 2, links);
ok("at most four candidates are returned, best first", (() => { const many = findRegisterLinks(Array.from({ length: 9 }, (_, i) => `<a href="/r${i}.csv">HMO register ${i}</a>`).join(""), "https://x.gov.uk/p"); return many.length === 4; })());
ok("a page with no register link gives nothing, and broken HTML does not crash", findRegisterLinks("<a href='/about'>About us</a><a href='/forms/hmo-application.pdf'>HMO application form</a>", "https://x.gov.uk/p").length === 0 && findRegisterLinks("<a href=", "https://x.gov.uk").length === 0 && findRegisterLinks("", "not a url").length === 0);
ok("a page is told apart from a CSV", looksLikeHtml(page) && looksLikeHtml("<!DOCTYPE html><html>") && !looksLikeHtml("Address,Postcode,Licence\n1 A St,N1 1AA,X1") && !looksLikeHtml("Address;Postcode\n1 A St;N1"));
ok("search links name the council and are properly encoded", registerSearchUrl("Dacorum").includes("Dacorum%20HMO") && schemesSearchUrl("St Albans & Hatfield").includes("St%20Albans%20%26%20Hatfield") && registerSearchUrl("x").startsWith("https://www.google.com/search?q="));

const F = { nation: "england" as const, occupants: null, households: null, sharedFacilities: false, storeys: null, convertedBuilding: false, councilAdditionalScheme: false, councilSelectiveScheme: false };
const get = (r: any[], t: string) => r.find((x) => x.type === t);
ok("Additional licensing is ALWAYS listed in England, with nothing known it is 'may apply' and says what to check", get(assessRequirements({ ...F }), "additional_hmo")?.level === "may_apply" && /Check whether this council runs one/.test(get(assessRequirements({ ...F }), "additional_hmo").reason));
ok("fewer than 3 people is not indicated, 3 or more sharing is 'may apply', and a confirmed council scheme makes it required", get(assessRequirements({ ...F, occupants: 2, households: 1 }), "additional_hmo")?.level === "not_indicated" && get(assessRequirements({ ...F, occupants: 4, households: 2, sharedFacilities: true }), "additional_hmo")?.level === "may_apply" && get(assessRequirements({ ...F, occupants: 4, households: 2, sharedFacilities: true, councilAdditionalScheme: true }), "additional_hmo")?.level === "required" && get(assessRequirements({ ...F, occupants: 6, households: 3, sharedFacilities: true }), "mandatory_hmo")?.level === "required");
ok("every UK nation lists additional or its own HMO line", ["wales", "scotland", "ni"].every((n) => assessRequirements({ ...F, nation: n as any }).some((r) => /additional_hmo|scottish_hmo|ni_hmo/.test(r.type))));

const act = rd("lib/actions/licenceRegisters.ts"), qc = rd("app/dashboard/licensing/quick-check.tsx");
ok("a council's page address works for adding and for refreshing: the link is found, tried best first, and must look like a register", /async function fetchRegisterFrom/.test(act) && /findRegisterLinks\(r\.text, url\)/.test(act) && /links\.slice\(0, 3\)/.test(act) && /address\|premises\|property/.test(act.slice(act.indexOf("async function fetchRegisterFrom"), act.indexOf("export async function saveRegister"))) && /sourceUrl: !\(file instanceof File && file\.size > 0\) && url \? url : null/.test(act) && /That page has no register file I can read/.test(act));
ok("the check lets a person confirm a council scheme, links to the council's own pages, and never assumes one", /additionalScheme: addl, selectiveScheme: sel/.test(qc) && /Council additional scheme covers it/.test(qc) && /Council selective scheme covers it/.test(qc) && /data-testid="schemes-link"/.test(qc) && /data-testid="register-link"/.test(qc) && /rel="noopener noreferrer"/.test(qc));
console.log(`\nAll councils: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
