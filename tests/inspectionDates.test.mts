import { readFileSync } from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { reportInspectionDate as R, dateInputValue, parseInspectionDay } from "../lib/reportDates";
import { epcBand, epcLettingNote, epcValidity, licenceVerdict, answerFirmness } from "../lib/licensing/present";
import EpcCardM from "../components/licensing/EpcCard";
import LicenceNeedsM from "../components/licensing/LicenceNeeds";
const EpcCard: any = (EpcCardM as any).default ?? EpcCardM, LicenceNeeds: any = (LicenceNeedsM as any).default ?? LicenceNeedsM;
let pass = 0, fail = 0; const ok = (n: string, c: boolean, x: any = "") => { c ? pass++ : (fail++, console.log("FAIL:", n, typeof x === "string" ? x.slice(0, 300) : JSON.stringify(x).slice(0, 400))); };
const rd = (f: string) => readFileSync(f, "utf8");

// ---- the report shows the day the inspection was CARRIED OUT ----
const CARRIED = new Date("2026-12-10T12:00:00Z"), STARTED = new Date("2026-12-11T09:00:00Z"), DONE = new Date("2026-12-14T16:00:00Z");
ok("a date the person set wins over every other date", R({ inspectionDate: CARRIED, createdAt: STARTED, firstCompletedDate: DONE, completedDate: DONE })?.getTime() === CARRIED.getTime());
ok("with none set, the day it was started is used, not the day it was marked complete", R({ createdAt: STARTED, completedDate: DONE })?.getTime() === STARTED.getTime());
ok("with only completion dates it still gives a date, and junk gives none", R({ completedDate: DONE })?.getTime() === DONE.getTime() && R(null) === null && R({ inspectionDate: "bad", createdAt: "bad" }) === null);
ok("text dates are accepted", R({ inspectionDate: "2026-12-10T12:00:00.000Z" })?.getTime() === CARRIED.getTime());

// ---- the date box ----
ok("the date box shows the UK calendar day", dateInputValue(CARRIED) === "2026-12-10" && dateInputValue(null) === "" && dateInputValue("x") === "");
const p = parseInspectionDay("2026-12-10", new Date("2026-12-19T10:00:00Z"));
ok("a good day is stored at midday UTC", "date" in p && p.date?.toISOString() === "2026-12-10T12:00:00.000Z");
ok("empty clears the date", (parseInspectionDay("") as any).date === null);
ok("impossible, ancient and future-dated days are refused with plain words", ["2026-02-31", "12/10/2026", "abc", "1990-01-01", "2026-12-30"].every((v) => "error" in parseInspectionDay(v, new Date("2026-12-19T10:00:00Z"))));
ok("today and tomorrow (time zones) are accepted", "date" in parseInspectionDay("2026-12-19", new Date("2026-12-19T10:00:00Z")) && "date" in parseInspectionDay("2026-12-20", new Date("2026-12-19T10:00:00Z")));

// ---- the code ----
const act = rd("lib/actions/inspections.ts"), fn = act.slice(act.indexOf("export async function setInspectionDates"), act.indexOf("export async function deleteInspection"));
ok("changing dates needs sign-in, a staff role, and the inspection to belong to the company, and is written to the audit log", /requireUser\(\)/.test(fn) && /role !== "ADMIN" && user\.role !== "MANAGER" && user\.role !== "INSPECTOR"/.test(fn) && /getOwnedInspection\(user, inspectionId\)/.test(fn) && /inspection\.dates_changed/.test(fn));
ok("it works on completed inspections too (no draft-only check) and tells the person the report must be generated again", !/status !== "completed"|status !== "draft"/.test(fn) && /reportNote/.test(fn));
const rep = rd("lib/actions/reports.ts");
ok("both report builders and the file name use the carried-out date", (rep.match(/completedDate: reportInspectionDate\(inspection\)/g) || []).length === 2 && /reportInspectionDate\(inspection\) \|\| new Date\(\)\)\.toLocaleDateString/.test(rep));
ok("both report layouts say 'Inspection date'", !/Completed:/.test(rd("lib/pdf/TemplateReportDocument.tsx")) && !/Completed:/.test(rd("lib/pdf/InspectionReportDocument.tsx")) && /Inspection date:/.test(rd("lib/pdf/TemplateReportDocument.tsx")));
const pg = rd("app/dashboard/inspections/[id]/page.tsx");
ok("the inspection page shows the dates with an edit control for staff only", /<InspectionDates/.test(pg) && /canEdit=\{role === "ADMIN" \|\| role === "MANAGER" \|\| role === "INSPECTOR"\}/.test(pg));
ok("the schema stores it as an optional column (safe for the build)", /inspectionDate DateTime\?/.test(rd("prisma/schema.prisma")) && !/inspectionDate DateTime @unique/.test(rd("prisma/schema.prisma")));

// ---- energy rating and licence views ----
ok("rating letters are read from text and anything else is no band", epcBand("c") === "C" && epcBand(" B (81) ") === "B" && epcBand("H") === null && epcBand(null) === null && epcBand(7) === null);
ok("E or better is fine for letting, F and G warn, none says none", epcLettingNote("E").tone === "ok" && epcLettingNote("F").tone === "warn" && epcLettingNote("G").tone === "warn" && epcLettingNote(null).tone === "none");
const v1 = epcValidity("2020-03-15", new Date("2026-12-19T00:00:00Z")), v2 = epcValidity("2014-03-15", new Date("2026-12-19T00:00:00Z"));
ok("a certificate lasts ten years", v1?.endsOn.toISOString().slice(0, 10) === "2030-03-15" && v1.expired === false && v2?.expired === true && epcValidity("nonsense") === null && epcValidity(undefined) === null);
const needs = [{ label: "Mandatory HMO licence", level: "required" as const, reason: "5 or more people." }, { label: "Selective licence", level: "may_apply" as const, reason: "Ask the council." }, { label: "Additional HMO licence", level: "not_indicated" as const, reason: "x" }];
ok("the verdict names the strongest finding", licenceVerdict(needs).tone === "required" && licenceVerdict(needs.slice(1)).tone === "may_apply" && licenceVerdict(needs.slice(2)).tone === "none" && /Mandatory HMO/.test(licenceVerdict(needs).detail));
ok("how firm the answer is rises with the facts given", answerFirmness({}).level === 0 && answerFirmness({ occupants: "5" }).level === 1 && answerFirmness({ occupants: "5", households: "2" }).level === 2 && answerFirmness({ occupants: "5", households: "2", shared: true }).level === 3);
const epcHtml = renderToStaticMarkup(React.createElement(EpcCard, { epc: { rating: "D", floorAreaM2: 84, propertyType: "House", builtForm: "Semi-Detached", ageBand: "1967-1975", date: "2019-06-01", rooms: 5 } }));
ok("the energy card shows the ladder, marks the rating, and lists the facts and certificate end", /data-band="D"/.test(epcHtml) && /Rated D/.test(epcHtml) && ["A", "B", "C", "E", "F", "G"].every((b) => epcHtml.includes(`>${b}<`)) && /84 m²/.test(epcHtml) && /Semi-Detached/.test(epcHtml) && /valid until/i.test(epcHtml) && /2029/.test(epcHtml));
ok("a poor rating warns, and no certificate says so plainly", /below E/.test(renderToStaticMarkup(React.createElement(EpcCard, { epc: { rating: "G" } }))) && /No energy certificate/.test(renderToStaticMarkup(React.createElement(EpcCard, { epc: null }))));
const needsHtml = renderToStaticMarkup(React.createElement(LicenceNeeds, { needs }));
ok("the licence view leads with a verdict, then one row per licence that applies", /data-verdict="required"/.test(needsHtml) && /A licence is likely needed/.test(needsHtml) && /Likely needed/.test(needsHtml) && /May apply/.test(needsHtml) && !/Additional HMO licence/.test(needsHtml) && /1 other licence type/.test(needsHtml));
const qc = rd("app/dashboard/licensing/quick-check.tsx"), sec = rd("app/dashboard/properties/[id]/licensing-section.tsx");
ok("the look-up result and the property page both use the shared views", /<EpcCard/.test(qc) && /<LicenceNeeds/.test(qc) && /<EpcCard/.test(sec) && /<LicenceNeeds/.test(sec) && !/Energy rating \$\{/.test(qc));
import { applyLinks, applyDocuments, primaryApplyType, GOVUK_HMO_APPLY } from "../lib/licensing/apply";
import ApplyM from "../components/licensing/ApplyGuide";
const Apply: any = (ApplyM as any).default ?? ApplyM;
{
  const l = applyLinks("Dacorum Borough Council", "mandatory_hmo", "england");
  ok("an HMO in England offers the COUNCIL first and GOV.UK second", /Dacorum%20Borough%20Council/.test(l[0].url) && l[0].kind === "council" && l[1].url === GOVUK_HMO_APPLY && l[1].kind === "govuk" && l.length === 2);
  ok("a selective licence has no GOV.UK link and no council gives a find-your-council link", applyLinks("X", "selective", "england").every((x) => x.url !== GOVUK_HMO_APPLY) && /find-local-council/.test(applyLinks(null, "selective", "england")[0].url) && applyLinks("X", "scottish_hmo", "scotland").every((x) => x.url !== GOVUK_HMO_APPLY));
  ok("the documents list covers the usual papers, differs for selective, and each item has a label", ["Gas Safety", "EICR", "Floor plan", "Fit and proper", "Energy certificate"].every((w) => applyDocuments("mandatory_hmo").some((d) => d.label.includes(w.split(" ")[0]))) && applyDocuments("selective").length !== applyDocuments("mandatory_hmo").length && applyDocuments("x").every((d) => d.label));
  ok("the guide is for the first needed licence, else the first that may apply, and none outside the UK", primaryApplyType([{ type: "selective", level: "may_apply" }, { type: "mandatory_hmo", level: "required" }], "england") === "mandatory_hmo" && primaryApplyType([{ type: "selective", level: "may_apply" }], "wales") === "selective" && primaryApplyType([{ type: "a", level: "not_indicated" }], "england") === null && primaryApplyType([{ type: "a", level: "required" }], "other") === null);
  const h = renderToStaticMarkup(React.createElement(Apply, { council: "Dacorum Borough Council", type: "mandatory_hmo", label: "Mandatory HMO licence", nation: "england" }));
  ok("the guide shows the buttons, opens them safely in a new tab, and lists what to have ready", /data-testid="apply-link"/.test(h) && /rel="noopener noreferrer"/.test(h) && /target="_blank"/.test(h) && /What to have ready/.test(h) && /data-source="usual"/.test(h) && /Looking for this council/.test(h));
  ok("the look-up result and the property page both show the guide", /<ApplyGuide/.test(qc) && /<ApplyGuide/.test(sec));
}
// ---- the council's OWN list, read from its page ----
import { councilSlugs, handoffTarget, pageLinks, sanitizeGuide, htmlToText, buildCouncilGuide, govukHandoffUrls } from "../lib/licensing/councilGuide";
{
  ok("council names become GOV.UK slugs", councilSlugs("London Borough of Camden")[0] === "camden" && councilSlugs("Milton Keynes City Council")[0] === "milton-keynes" && councilSlugs("Kingston upon Thames")[0] === "kingston-upon-thames" && councilSlugs("") .length === 0 && councilSlugs("Bath & North East Somerset Council").some((x) => x.includes("and")));
  ok("the National Archives licence link is never taken for the council", handoffTarget("https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/") === null);
ok("the hand-over page gives the council's own address, never GOV.UK's", handoffTarget("GOV.UK This licence must be applied for locally To continue go to https://www.milton-keynes.gov.uk/housing/hmo") === "https://www.milton-keynes.gov.uk/housing/hmo" && handoffTarget("see https://www.gov.uk/x only") === null && handoffTarget("http://insecure.example.com") === null && handoffTarget("https://www.plymouth.gov.uk/a/b.")?.endsWith("/a/b") === true);
  const html = '<a href="/housing/hmo-documents">Documents you need to send</a><a href="/privacy">Privacy</a><a href="https://evil.example/apply">Apply now</a><a href="/apply-online">Apply online</a><a href="http://x.gov.uk/apply">insecure apply</a>';
  const links = pageLinks(html, "https://www.council.gov.uk/hmo");
  ok("only same-site https links that look useful are offered", links.length === 2 && links.every((l) => l.url.startsWith("https://www.council.gov.uk/")) && !links.some((l) => /privacy/.test(l.url)), links);
  ok("page text drops scripts and tags", !/alert|<b>/.test(htmlToText("<script>alert(1)</script><p>Send a <b>gas</b> certificate</p>")) && /gas/.test(htmlToText("<p>Send a <b>gas</b> certificate</p>")));
  const good = { documents: [{ label: "Gas Safety Certificate", note: "within 12 months" }, { label: "EICR" }, { label: "Floor plan" }, { label: "gas safety certificate" }, "x", { label: "<script>bad</script>Fire alarm certificate" }], fee: "£1,200", applyLink: 1 };
  const g = sanitizeGuide(good, links, "https://www.council.gov.uk/hmo");
  ok("the AI answer is cleaned: duplicates and junk dropped, tags removed, and the apply link must be one that was shown", !!g && g.documents.length === 4 && g.documents.every((d) => !/[<>]/.test(d.label)) && g.applyUrl === links[1].url && g.fee === "£1,200");
  ok("an invented link number or too few documents is refused", sanitizeGuide({ ...good, applyLink: 99 }, links, "u")?.applyUrl === null && sanitizeGuide({ documents: [{ label: "Only one" }] }, links, "u") === null && sanitizeGuide(null, links, "u") === null && sanitizeGuide({ documents: "x" }, links, "u") === null);
  const asked: string[] = [];
  const fakeText: any = async (u: string) => { asked.push(u); if (u.includes("/kingston/")) return { ok: true, text: "To continue go to https://www.kingston.gov.uk/apply-hmo" }; if (u.endsWith("/apply-hmo")) return { ok: true, text: `<html><body><h1>Apply for an HMO licence</h1><p>${"You must send the following with your application. ".repeat(8)}</p><a href="/apply-form">Apply online</a></body></html>` }; return { ok: false, error: "404" }; };
  const fakeAi: any = async () => new Response(JSON.stringify({ content: [{ type: "text", text: JSON.stringify({ documents: [{ label: "Signed application form" }, { label: "Gas Safety Certificate", note: "last 12 months" }, { label: "Floor plans" }], fee: "£900", applyLink: 0 }) }] }), { status: 200, headers: { "content-type": "application/json" } });
  const built = await buildCouncilGuide("Kingston upon Thames", { fetchText: fakeText, apiKey: "k", fetchImpl: fakeAi });
  ok("a council with a hand-over page is read end to end", built.ok && built.guide.documents.length === 3 && built.guide.pageUrl === "https://www.kingston.gov.uk/apply-hmo" && built.guide.applyUrl === "https://www.kingston.gov.uk/apply-form" && built.guide.fee === "£900", built);
  ok("it tries GOV.UK's hand-over address for the council", asked.some((u) => u === govukHandoffUrls("kingston-upon-thames")[0]));
  const none = await buildCouncilGuide("Nowhere", { fetchText: async () => ({ ok: false, error: "404" }), apiKey: "k" });
  ok("a council with no hand-over page, or no AI key, gives no list rather than a guess", !none.ok && !(await buildCouncilGuide("Kingston", { fetchText: fakeText, apiKey: "" })).ok);
  const badAi: any = async () => new Response(JSON.stringify({ content: [{ type: "text", text: "not json" }] }), { status: 200, headers: { "content-type": "application/json" } });
  ok("an unreadable AI answer gives no list", !(await buildCouncilGuide("Kingston upon Thames", { fetchText: fakeText, apiKey: "k", fetchImpl: badAi })).ok);
  const act2 = rd("lib/actions/licensing.ts"), fn2 = act2.slice(act2.indexOf("export async function getCouncilApplyGuide"));
  ok("the action needs staff sign-in, only does HMO in England and Wales, is cached 30 days (failures 3), rate limited, and counted", /requireStaff\(\)/.test(fn2) && /nation !== "england" && input\.nation !== "wales"/.test(fn2) && /30 \* DAY/.test(fn2) && /3 \* DAY/.test(fn2) && /checkRateLimit/.test(fn2) && /recordAiUsage/.test(fn2));
  ok("the cache table holds only public council data (no company)", /model CouncilApplyGuide \{[^}]*\}/.test(rd("prisma/schema.prisma").replace(/\n/g, " ")) && !/model CouncilApplyGuide \{[^}]*companyId/.test(rd("prisma/schema.prisma").replace(/\n/g, " ")) && /@@unique\(\[key, kind\]\)/.test(rd("prisma/schema.prisma")));
  ok("the guide says where the council's list came from, links to that page and keeps the usual list as the fallback", /data-testid="council-source"/.test(rd("components/licensing/ApplyGuide.tsx")) && /applyDocuments\(type\)/.test(rd("components/licensing/ApplyGuide.tsx")) && /code=\{lk\.localAuthorityCode\}/.test(qc) && /code=\{p\.localAuthorityCode\}/.test(sec));
}
console.log(`\nInspection dates and licence views: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
