import { readFileSync } from "node:fs";
import { isPdf, sanitizeRows, rowsToCsv, readRegisterPdf, MAX_ROWS, PDF_SUFFIX, REGISTER_SYSTEM_PROMPT } from "../lib/registerFromPdf";
import { findInRegister } from "../lib/hmoRegister";
let pass = 0, fail = 0; const ok = (n: string, c: boolean, x: any = "") => { c ? pass++ : (fail++, console.log("FAIL:", n, JSON.stringify(x).slice(0, 300))); };
const rd = (p: string) => readFileSync(p, "utf8");

ok("a PDF is told apart by its first bytes", isPdf(Buffer.from("%PDF-1.7 xx")) && !isPdf(Buffer.from("Address,Postcode")) && !isPdf(Buffer.from("PK\u0003\u0004")) && !isPdf(Buffer.alloc(0)));
const good = { rows: [
  { address: "5 Christchurch Road, Hemel Hempstead", postcode: "hp2 5bx", licenceNumber: "HMO/2024/17", startDate: "2024-03-01", expiryDate: "2029-02-28", maxOccupants: 6 },
  { address: "Flat 2, 9 High St", postcode: "nonsense", licenceNumber: null, startDate: "2024-13-40", expiryDate: "01/02/2029", maxOccupants: "400" },
  { address: "x", postcode: null }, null, "text", { address: "  7  Oak\nRoad,  Tring ", maxOccupants: "5 people" },
] };
const rows = sanitizeRows(good);
ok("every row from the AI is re-checked: real dates only, plausible numbers only, valid postcodes only, rows with no address dropped", rows.length === 3 && rows[0].postcode === "HP2 5BX" && rows[0].start === "2024-03-01" && rows[0].expiry === "2029-02-28" && rows[0].maxOccupants === "6" && rows[1].postcode === "" && rows[1].start === "" && rows[1].expiry === "" && rows[1].maxOccupants === "" && rows[1].licenceNumber === "" && rows[2].address === "7 Oak Road, Tring" && rows[2].maxOccupants === "5");
ok("junk answers give no rows, and the list is capped", sanitizeRows(null).length === 0 && sanitizeRows({ rows: "x" }).length === 0 && sanitizeRows({ rows: Array.from({ length: MAX_ROWS + 50 }, (_, i) => ({ address: "Address number " + i })) }).length === MAX_ROWS);
ok("dates far outside a real licence life are dropped", sanitizeRows({ rows: [{ address: "1 Test Road, Town", startDate: "1850-01-01", expiryDate: "2999-01-01" }] })[0].start === "" && sanitizeRows({ rows: [{ address: "1 Test Road, Town", expiryDate: "2999-01-01" }] })[0].expiry === "");
const csv = rowsToCsv(rows);
ok("the CSV matches what the register search reads: UK dates, quoting, and the licence is found by address", csv.split("\n")[0] === "Address,Postcode,Licence number,Start date,Expiry date,Max occupants" && csv.includes("01/03/2024") && csv.includes("28/02/2029") && findInRegister(csv, "5 Christchurch Road", "HP2 5BX")?.number === "HMO/2024/17" && findInRegister(csv, "5 Christchurch Road", "HP2 5BX")?.expiry === "28/02/2029" && !findInRegister(csv, "6 Christchurch Road", "HP2 5BX"));
ok("the instructions forbid guessing and keep people's names out", /never guess/.test(REGISTER_SYSTEM_PROMPT) && /leave out the licence holder/.test(REGISTER_SYSTEM_PROMPT) && /day-first/.test(REGISTER_SYSTEM_PROMPT));

const reply = (body: any, status = 200) => (async () => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } })) as any;
let sent: any = null;
const spy = (body: any) => (async (_u: string, init: any) => { sent = JSON.parse(init.body); return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } }); }) as any;
const okReply = { stop_reason: "end_turn", content: [{ type: "text", text: "```json\n" + JSON.stringify(good) + "\n```" }] };
const r1 = await readRegisterPdf(Buffer.from("%PDF-1.4 test"), { apiKey: "k", fetchImpl: spy(okReply) });
ok("a PDF is sent as a document with the register instructions, and the answer becomes a CSV", r1.ok && (r1 as any).rows === 3 && sent.messages[0].content[0].type === "document" && sent.messages[0].content[0].source.media_type === "application/pdf" && /register of licensed/.test(sent.system) && sent.max_tokens === 16000);
ok("no key, a refused call, a cut-off answer, unreadable text and an empty register each give a plain message", !(await readRegisterPdf(Buffer.from("%PDF-"), { apiKey: "" })).ok && (await readRegisterPdf(Buffer.from("%PDF-"), { apiKey: "" }) as any).error.includes("CSV or Excel")
  && /could not be read/.test(((await readRegisterPdf(Buffer.from("%PDF-"), { apiKey: "k", fetchImpl: reply({}, 400) })) as any).error)
  && /too long/.test(((await readRegisterPdf(Buffer.from("%PDF-"), { apiKey: "k", fetchImpl: reply({ stop_reason: "max_tokens", content: [{ type: "text", text: "{" }] }) })) as any).error)
  && /could not be turned into a table/.test(((await readRegisterPdf(Buffer.from("%PDF-"), { apiKey: "k", fetchImpl: reply({ stop_reason: "end_turn", content: [{ type: "text", text: "Sorry, I cannot" }] }) })) as any).error)
  && /No licensed properties/.test(((await readRegisterPdf(Buffer.from("%PDF-"), { apiKey: "k", fetchImpl: reply({ stop_reason: "end_turn", content: [{ type: "text", text: "{\"rows\":[]}" }] }) })) as any).error));

const act = rd("lib/actions/licenceRegisters.ts");
ok("uploads, web addresses and refreshes all go through the PDF-aware step, which is rate limited and counted", (act.match(/toRegisterText\(/g) || []).length === 4 && /register-pdf:\$\{u\.id\}`, 6, 60/.test(act) && /recordAiUsage\(u\.companyId, "read-register-pdf"/.test(act) && /PDF_SUFFIX/.test(act) && /check a few lines against the original PDF/.test(act));
ok("the form accepts PDFs, the page allows a longer run, and the lookup says plainly the held licence is unknown until a register is added", /\.pdf,application\/pdf/.test(rd("app/dashboard/settings/registers/form.tsx")) && /export const maxDuration = 60/.test(rd("app/dashboard/settings/registers/page.tsx")) && /Licence held: not known yet/.test(rd("app/dashboard/licensing/quick-check.tsx")) && /has not been added yet/.test(rd("lib/propertyLookup.ts")) && PDF_SUFFIX === " (read from PDF)");
console.log(`\nRegister PDF: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
