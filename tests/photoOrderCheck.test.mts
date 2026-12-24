import { readFileSync } from "node:fs";
import { checkOrder, orderMessage } from "../lib/photoOrderCheck";
import { sendBatch } from "../lib/photoSend";
import { providerReason, postJsonWithRetry } from "../lib/aiHttp";
import { newPhotoId } from "../lib/photoStamp";
let pass = 0, fail = 0; const ok = (n: string, c: boolean, x: any = "") => { c ? pass++ : (fail++, console.log("FAIL:", n, JSON.stringify(x).slice(0, 300))); };
const rd = (f: string) => readFileSync(f, "utf8");
const exp = (n: number) => Array.from({ length: n }, (_, i) => ({ clientId: `id-${i}-xxxxxxxx`, stamp: 1000 + i * 10 }));
const stored = (e: { clientId: string; stamp: number }[]) => e.map((x, i) => ({ id: `p${String(i).padStart(3, "0")}`, clientId: x.clientId, timestamp: x.stamp }));

let e = exp(6), r = checkOrder(e, stored(e));
ok("all saved in order: nothing to repair", r.saved === 6 && r.missing.length === 0 && r.orderCorrect && r.repairs.length === 0, r);
// the server stored them with the stamps swapped for photos 2 and 3
let s = stored(e); s[2].timestamp = 1030; s[3].timestamp = 1020;
r = checkOrder(e, s);
ok("two photos stored in the wrong order are found and put right", !r.orderCorrect && r.repairs.length === 2 && r.repairs.find((x) => x.id === "p002")?.stamp === 1020 && r.repairs.find((x) => x.id === "p003")?.stamp === 1030, r);
// apply repairs, check again
const fixed = s.map((x) => ({ ...x, timestamp: r.repairs.find((q) => q.id === x.id)?.stamp ?? x.timestamp }));
ok("after the repair the order is right", checkOrder(e, fixed).orderCorrect);
// a missing photo
r = checkOrder(e, stored(e).filter((_, i) => i !== 4));
ok("a photo that did not arrive is named, the rest are fine", r.saved === 5 && r.missing.length === 1 && r.missing[0] === e[4].clientId && r.orderCorrect, r);
// whole batch reversed
s = stored(e).map((x, i) => ({ ...x, timestamp: 5000 - i }));
r = checkOrder(e, s);
ok("a fully reversed batch is repaired in every place", !r.orderCorrect && r.repairs.length === 6 && fixedOk(s, r.repairs));
function fixedOk(st: any[], rep: any[]) { return checkOrder(e, st.map((x) => ({ ...x, timestamp: rep.find((q) => q.id === x.id)?.stamp ?? x.timestamp }))).orderCorrect; }
// equal stamps: tie broken by id, so it is only wrong when ids disagree
s = stored(e).map((x) => ({ ...x, timestamp: 777 })); s[0].id = "z"; 
r = checkOrder(e, s);
ok("same stamp for everything is noticed and repaired", !r.orderCorrect && fixedOk(s, r.repairs), r);
// photos from another inspection / no client id are ignored
r = checkOrder(e, [...stored(e), { id: "other", clientId: null, timestamp: 1 }, { id: "o2", clientId: "stranger-xxxxxxxx", timestamp: 2 }]);
ok("photos that are not in the batch never matter", r.orderCorrect && r.saved === 6 && r.repairs.length === 0);
ok("empty is fine", checkOrder([], []).orderCorrect && checkOrder(e, []).missing.length === 6);
// random stress
let bad = 0;
for (let t = 0; t < 300; t++) { const n = 2 + Math.floor(Math.random() * 20); const ee = exp(n); const ss = stored(ee).map((x) => ({ ...x, timestamp: Math.floor(Math.random() * 50) })); if (Math.random() < 0.3) ss.splice(Math.floor(Math.random() * ss.length), 1); const rr = checkOrder(ee, ss); const after = ss.map((x) => ({ ...x, timestamp: rr.repairs.find((q) => q.id === x.id)?.stamp ?? x.timestamp })); if (!checkOrder(ee, after).orderCorrect) bad++; }
ok("300 random mix-ups are all put right", bad === 0, bad);

ok("messages", orderMessage({ saved: 5, missing: [], repaired: 0 }).text === "✓ 5 photos saved in the order you chose (1 to 5)." && orderMessage({ saved: 1, missing: [], repaired: 0 }).text === "✓ 1 photo saved in the order you chose." && orderMessage({ saved: 5, missing: [], repaired: 2 }).tone === "fixed" && orderMessage({ saved: 4, missing: [3], repaired: 0 }).text.includes("Photo 3 did not save") && orderMessage({ saved: 3, missing: [2, 5], repaired: 0 }).text.includes("Photos 2, 5 did not save: choose them again") && orderMessage({ saved: 3, missing: [], repaired: 0, unchecked: true }).tone === "ok");
ok("a made-up id passes the server's id rule", /^[A-Za-z0-9-]{8,64}$/.test(newPhotoId()));

// onStart fires once per photo, before its done
const log: string[] = []; await sendBatch(5, { concurrency: 2, prepare: async (i) => i, send: async () => ({ outcome: "sent" as const }), onStart: (i) => log.push("s" + i), onDone: (i) => log.push("d" + i) });
ok("each photo reports start then done", [0, 1, 2, 3, 4].every((i) => log.indexOf("s" + i) >= 0 && log.indexOf("s" + i) < log.indexOf("d" + i)) && log.length === 10, log);

const up = rd("app/dashboard/inspections/[id]/photo-upload.tsx"), grid = rd("app/dashboard/inspections/[id]/photo-grid-with-delete.tsx"), act = rd("lib/actions/inspections.ts");
ok("the upload checks the order after the batch, only for photos that were sent", /checkPhotoOrder\(inspectionId, expected\)/.test(up) && /results\[i\]\?\.outcome === "sent"/.test(up) && /orderMessage\(/.test(up));
ok("a failing check never turns a good upload into an error", /catch \{\s*setOrderNote\(orderMessage\(\{ saved: uploadedNow, missing: \[\], repaired: 0, unchecked: true/.test(up));
ok("thumbnails are numbered", /data-testid="photo-number"/.test(grid) && /index \+ 1/.test(grid));
ok("the server check needs sign-in, ownership and limits the batch", /export async function checkPhotoOrder[\s\S]{0,300}requireUser\(\)/.test(act) && /expected\.length > 300/.test(act) && /userMayReachInspection\(user, insp\)/.test(act) && /insp\.id === inspectionId/.test(act));
const pa = rd("lib/photoAnalysis.ts"), btn = rd("components/AnalyzePhotoButton.tsx"), rt = rd("app/api/ai/analyze-photo/route.ts");
ok("when the detailed step fails, the real reason travels from the AI call to the screen and the log", /detailWhy \|\|= `\$\{r\.status\}: \$\{r\.error\}\$\{r\.detail/.test(pa) && /reportWhy = why \|\|/.test(pa) && /detailWhy: result\.detailWhy|result\.detailWhy \? \{ detailWhy/.test(rt) && /analyze-photo detail step failed/.test(rt) && /Reason: \$\{w\.join/.test(btn));
ok("the provider's own words are kept short and safe", providerReason(400, JSON.stringify({ error: { message: "messages.0: image too large sk-ant-abcdef123456" } })) === "provider 400: messages.0: image too large [removed]" && providerReason(500, "<html>").startsWith("provider 500") && providerReason(529, "").length > 0);
const refused = await postJsonWithRetry({ url: "http://x", headers: {}, body: () => ({}), label: "t", fetchImpl: (async () => new Response(JSON.stringify({ error: { message: "too many images" } }), { status: 400 })) as any, sleep: async () => {} } as any);
ok("a refused request reports the provider's reason, with the usual short error unchanged", !refused.ok && (refused as any).error === "AI analysis failed" && (refused as any).detail === "provider 400: too many images", refused);
console.log(`\nphotoOrderCheck: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
