import { readFileSync } from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { applySteps } from "../lib/licensing/applySteps";
import { applyLinks } from "../lib/licensing/apply";
import StepsM from "../components/licensing/ApplySteps";
let pass = 0, fail = 0; const ok = (n: string, c: boolean, x: any = "") => { c ? pass++ : (fail++, console.log("FAIL:", n, JSON.stringify(x).slice(0, 300))); };
const rd = (f: string) => readFileSync(f, "utf8");
const Steps: any = (StepsM as any).default ?? StepsM;

const st = applySteps({ council: "Dacorum Borough Council", type: "mandatory_hmo", label: "Mandatory HMO licence" });
ok("eight numbered steps, each with a title, words and a picture", st.length === 8 && st.every((s, i) => s.n === i + 1 && s.title.length > 5 && s.text.length > 30 && s.icon) && new Set(st.map((s) => s.icon)).size === 8);
ok("the council is named, and the council comes first in the steps", /Dacorum Borough Council/.test(st[1].title) && /first button above/.test(st[1].text) && /GOV\.UK/.test(st[1].text));
ok("it names the licence being applied for", /Mandatory HMO licence/.test(st[2].text));
ok("a shared house asks about people, households and room sizes; a selective licence does not", /households/.test(st[3].text) && /floor plan/.test(st[3].text) && !/bedrooms/.test(applySteps({ council: "X", type: "selective", label: "Selective licence" })[3].text));
ok("the fee is quoted when the council's page gave one, and never invented otherwise", /lists its fee as £854/.test(applySteps({ council: "X", type: "mandatory_hmo", label: "L", fee: "£854" })[5].text) && /set by each council/.test(st[5].text) && !/£/.test(st[5].text));
ok("without a council it still reads well", applySteps({ council: null, type: "selective", label: "L" })[1].title === "Open your council's application page");
ok("the last step points back to recording the licence in ProptMate", /Application sent/.test(st[7].text) && /end date/.test(st[7].text));
ok("no step is alarming or gives legal advice", !st.some((s) => /!|must|illegal|penalt|prosecut|offence/i.test(s.text)));

const html = renderToStaticMarkup(React.createElement(Steps, { council: "Dacorum", type: "mandatory_hmo", label: "Mandatory HMO licence" }));
ok("the steps render with eight pictures, hidden from screen readers", (html.match(/data-testid="apply-step"/g) ?? []).length === 8 && (html.match(/<svg[^>]*aria-hidden="true"/g) ?? []).length === 8 && /Step 8/.test(html));
ok("it is honest that every council's screens differ", /own screens and wording/.test(html));

const l = applyLinks("Dacorum Borough Council", "additional_hmo", "england");
ok("council first, GOV.UK kept second, for every HMO type in England and Wales", l[0].kind === "council" && l[1].kind === "govuk" && applyLinks("Cardiff", "mandatory_hmo", "wales")[0].kind === "council");
ok("selective, Scotland and Northern Ireland: the council only, no GOV.UK HMO link", applyLinks("X", "selective", "england").length === 1 && applyLinks("X", "scottish_hmo", "scotland").length === 1);
const g = rd("components/licensing/ApplyGuide.tsx");
ok("the council's own application link, once found, replaces the council's search link instead of sitting beside it, so the council is still first", /links\.findIndex\(\(l\) => l\.kind === "council" \|\| l\.kind === "find"\)/.test(g) && /links\[at\] = direct/.test(g) && /<ApplySteps council=\{council\}/.test(g) && /fee=\{own\?\.guide\.fee/.test(g));
console.log(`\napplySteps: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
