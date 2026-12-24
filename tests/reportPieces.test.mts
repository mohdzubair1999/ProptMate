import { readFileSync } from "node:fs";
import { PDFDocument } from "pdf-lib";
import { planPieces, mergeExtracted, pieceLabel, WHOLE_REPORT_MAX_PAGES } from "../lib/reportChunks";
import { countPages, slicePdf } from "../lib/pdfPages";
let pass = 0, fail = 0; const ok = (n: string, c: boolean, x: any = "") => { c ? pass++ : (fail++, console.log("FAIL:", n, typeof x === "string" ? x.slice(0, 300) : JSON.stringify(x).slice(0, 400))); };
const rd = (f: string) => readFileSync(f, "utf8");

ok("a short report is read in one go, a long one in pieces that cover every page once", planPieces(12).length === 0 && planPieces(0).length === 0 && planPieces(NaN as any).length === 0 && (() => { for (const n of [13, 20, 33, 64, 120]) { const p = planPieces(n); const seen = p.flatMap((x) => Array.from({ length: x.to - x.from + 1 }, (_, i) => x.from + i)); if (seen.length !== n || !seen.every((v, i) => v === i + 1) || p.some((x) => x.to - x.from + 1 > 8)) return false; } return true; })());
ok("pieces are named in plain words", pieceLabel({ from: 9, to: 16 }) === "pages 9 to 16" && pieceLabel({ from: 3, to: 3 }) === "page 3");

const a = { roomSummaries: [{ room: "Kitchen", summary: "Worktops marked." }, { room: "Hall", summary: "Carpet clean." }], mappings: [{ fieldId: "f1", value: "Good", confidence: "low" }, { fieldId: "f2", value: "Yes", confidence: "high" }] };
const b = { roomSummaries: [{ room: "kitchen ", summary: "Oven greasy." }, { room: "Bedroom", summary: "Walls scuffed." }, { room: "Hall", summary: "Carpet clean." }], mappings: [{ fieldId: "f1", value: "Fair", confidence: "high" }, { fieldId: "f2", value: "No", confidence: "high" }, { fieldId: "f3", value: "", confidence: "high" }] };
const m = mergeExtracted([a, null, b, undefined, { roomSummaries: "x" as any }]);
ok("a room across two pieces becomes one room, in page order, without repeating a note", m.roomSummaries.length === 3 && m.roomSummaries[0].summary === "Worktops marked. Oven greasy." && m.roomSummaries[1].summary === "Carpet clean." && m.roomSummaries[2].room === "Bedroom", m.roomSummaries);
ok("a field keeps the first 'high' answer, else the first answer; empty answers are dropped", m.mappings.find((x) => x.fieldId === "f1")?.value === "Fair" && m.mappings.find((x) => x.fieldId === "f2")?.value === "Yes" && !m.mappings.some((x) => x.fieldId === "f3"), m.mappings);
ok("junk in, nothing out, no crash", mergeExtracted([null, undefined, {}, { mappings: [null as any, { fieldId: 1 as any }] }]).roomSummaries.length === 0);

// real PDFs: count and slice
const doc = await PDFDocument.create(); for (let i = 0; i < 30; i++) { const p = doc.addPage([200, 200]); p.drawText(`page ${i + 1}`); }
const buf = Buffer.from(await doc.save());
ok("the page count is read from a real PDF, and a non-PDF gives none", (await countPages(buf)) === 30 && (await countPages(Buffer.from("not a pdf"))) === null);
const piece = await slicePdf(buf, 9, 16);
ok("a piece holds exactly the asked pages", !!piece && (await countPages(piece!)) === 8);
ok("the last piece stops at the end, and bad ranges give nothing", (await countPages((await slicePdf(buf, 25, 40))!)) === 6 && (await slicePdf(buf, 0, 3)) === null && (await slicePdf(buf, 5, 2)) === null && (await slicePdf(buf, 31, 33)) === null && (await slicePdf(Buffer.from("x"), 1, 2)) === null);
ok("every page of a long report lands in exactly one piece", await (async () => { let total = 0; for (const p of planPieces(30)) total += (await countPages((await slicePdf(buf, p.from, p.to))!))!; return total === 30; })());

const route = rd("app/api/ai/import-checkin-report/route.ts"), screen = rd("app/dashboard/inspections/[id]/import-checkin-report.tsx");
ok("counting pages needs sign-in and costs no AI; every piece counts against the allowance", /formData\.get\("plan"\) === "1"/.test(route) && /if \(!planOnly\) \{\s*const limited = await aiRateLimit/.test(route) && /if \(planOnly\) return NextResponse\.json\(\{ pages/.test(route) && /const session = await getSession\(\);\s*if \(!session\?\.user\)/.test(route));
ok("the AI is told which pages it has, and only those are sent", /slicePdf\(buffer, pageFrom, pageTo\)/.test(route) && /describe only the rooms and items on these pages/.test(route) && /pageTo - pageFrom < 30/.test(route));
ok("the screen reads long reports three pieces at a time, retries a piece once, merges, and says which pages could not be read", /planPieces\(plan\.pages\)/.test(screen) && /Math\.min\(3, pieces\.length\)/.test(screen) && /attempt < 2/.test(screen) && /mergeExtracted\(/.test(screen) && /Some pages could not be read/.test(screen) && /data-testid="partial-note"/.test(screen));
ok("a refusal is not retried, only a timeout or hiccup", /res\.status < 500 && res\.status !== 0\) break/.test(screen));
console.log(`\nreportPieces: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
