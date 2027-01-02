import { readFileSync } from "node:fs";
let pass = 0, fail = 0; const ok = (n: string, c: boolean, x: any = "") => { c ? pass++ : (fail++, console.log("FAIL:", n, JSON.stringify(x).slice(0, 400))); };
const rd = (p: string) => readFileSync(p, "utf8");

// ---- source checks that need no browser ----
const pu = rd("app/dashboard/inspections/[id]/photo-upload.tsx");
ok("photos are stamped the moment they are chosen, before anything slow can reorder them", /const stamps = useRef\(new WeakMap<File, number>\(\)\)/.test(pu) && /for \(const f of picked\) stamps\.current\.set\(f, nextPhotoStamp\(\)\);\s*return runners\.current!\.pick/.test(pu));
ok("a batch is shrunk one at a time and sent three at a time straight to the server; the stamp goes with every photo, and a retry cannot store a photo twice", /sendBatch</.test(pu) && /concurrency: 3/.test(pu) && /await fetch\("\/api\/upload"/.test(pu) && /formData\.append\("capturedAt", String\(stamp\)\)/.test(pu) && /formData\.append\("clientId", clientId\)/.test(pu) && !/Promise\.all/.test(pu) && !/processPhotoQueue/.test(pu));
ok("only when there is no connection is a photo kept on the device for later, with its stamp", /if \(!\(await isGenuinelyOnline\(\)\)\) return queueLocally\(\);/.test(pu) && /capturedAt: stamp/.test(pu));
const ind = rd("components/OfflineSyncIndicator.tsx");
ok("the status pill says how many photos are still uploading, and that they finished (also after reopening the app)", /still uploading/.test(ind) && /uploaded/.test(ind) && /getPhotosFinishedCount/.test(ind) && /router\.refresh\(\)/.test(ind) && /data-testid="photos-done"/.test(ind));
ok("reopening the app while online sends whatever was left", /if \(navigator\.onLine\) syncBoth\(\)/.test(ind));
ok("leaving the page while a photo is on its way asks first", /beforeunload/.test(ind) && /getPhotoSendingCount\(\) > 0/.test(ind));
const up = rd("app/api/upload/route.ts");
const upSrc = rd("app/api/upload/route.ts");
ok("the server keeps the chosen order: it stores the time the photo was chosen, and only believes a sensible time", /capturedAt/.test(upSrc) && /30 \* 86400000/.test(upSrc) && /24 \* 3600000/.test(upSrc) && (upSrc.match(/\{ timestamp: capturedAt \}/g) || []).length === 2);
ok("the server stores a photo once even if the phone sends it twice (own id, indexed; not a unique rule, which Vercel's automatic schema update refuses)", /clientId/.test(up) && /prisma\.photo\.findFirst\(\{ where: \{ clientId \} \}\)/.test(up) && /clientId \}/.test(up) && /clientId\s+String\?\s*\n/.test(rd("prisma/schema.prisma")) && /@@index\(\[clientId\]\)/.test(rd("prisma/schema.prisma")) && !/clientId\s+String\?\s+@unique/.test(rd("prisma/schema.prisma")));

// ---- behaviour, on a simulated phone store ----
let skipped = false;
try { await import("fake-indexeddb/auto"); } catch { skipped = true; }
if (skipped) { console.log("(skipped the behaviour checks: fake-indexeddb is not installed)"); }
else {
  (globalThis as any).window = { addEventListener() {}, removeEventListener() {} };
  Object.defineProperty(globalThis, "navigator", { value: { onLine: true }, configurable: true });
  let online = true;
  let behaviour: (fd: FormData) => Promise<number> = async () => 201;
  let inFlight = 0, peak = 0;
  const sent: FormData[] = [];
  globalThis.fetch = (async (url: any, init?: any) => {
    if (String(url).includes("/api/health")) return new Response("{}", { status: online ? 200 : 503 });
    if (!online) throw new Error("offline");
    inFlight++; peak = Math.max(peak, inFlight);
    const fd = init.body as FormData; sent.push(fd);
    try { await new Promise((r) => setTimeout(r, 15)); const status = await behaviour(fd); return new Response("{}", { status }); } finally { inFlight--; }
  }) as any;
  const q = await import("../lib/offlinePhotoQueue");
  const add = (n: string, item = "item1") => q.queuePhoto({ inspectionId: "insp1", itemId: item, blob: new Blob([n], { type: "image/jpeg" }), fileName: `${n}.jpg`, mimeType: "image/jpeg" });

  const ids = await Promise.all(["a", "b", "c", "d", "e", "f", "g"].map((n) => add(n, "item-" + n)));
  ok("seven photos are all waiting on the device before anything is sent", (await q.getPhotoQueueCount()) === 7);
  const r1 = await q.processPhotoQueue();
  ok("all seven are sent, none left, and each carried its own id (so a repeat is harmless)", r1.succeeded === 7 && r1.failed === 0 && (await q.getPhotoQueueCount()) === 0 && sent.length === 7 && new Set(sent.map((f) => f.get("clientId"))).size === 7 && ids.every((id) => sent.some((f) => f.get("clientId") === id)), { r1, n: sent.length });
  ok("photos are sent strictly one at a time, never side by side", peak === 1, peak);
  ok("the count of finished photos goes up for the status pill", q.getPhotosFinishedCount() === 7 && q.getPhotoSendingCount() === 0);

  // a temporary server error leaves ONLY that photo waiting
  sent.length = 0;
  const [x, y, z] = await Promise.all(["x", "y", "z"].map((n) => add(n, "item-" + n)));
  behaviour = async (fd) => ((fd.get("file") as File).name === "y.jpg" ? 500 : 201);
  const r2 = await q.processPhotoQueue();
  ok("a server error leaves that photo AND the ones after it waiting (so nothing is stored out of order); the ones before it went", r2.succeeded === 1 && r2.failed === 1 && (await q.getPhotoQueueCount()) === 2, r2);
  ok("it stops at the first problem: nothing after it is tried in the same run", sent.length === 2, sent.length);
  // "the app is reopened": the next run sends it
  behaviour = async () => 201;
  const r3 = await q.processPhotoQueue();
  ok("reopening the app sends the photos that were left, in order, and the queue is empty", r3.succeeded === 2 && (await q.getPhotoQueueCount()) === 0 && sent.filter((f) => f.get("clientId") === y).length === 2);

  // a refusal for good moves it aside, kept, not retried
  const bad = await add("bad");
  behaviour = async () => 415;
  const r4 = await q.processPhotoQueue();
  ok("a photo the server will never accept is kept aside, not lost and not retried", (r4.rejected ?? 0) === 1 && (await q.getPhotoQueueCount()) === 0 && (await q.getRejectedPhotoCount()) === 1);
  await q.discardRejectedPhotos();

  // offline: nothing is sent, nothing is lost
  online = false; behaviour = async () => 201; sent.length = 0;
  await add("off1"); await add("off2");
  const r5 = await q.processPhotoQueue();
  ok("offline: nothing is sent and both photos stay safe on the device", r5.succeeded === 0 && sent.length === 0 && (await q.getPhotoQueueCount()) === 2);
  online = true;
  const r6 = await q.processPhotoQueue();
  ok("back online: both go", r6.succeeded === 2 && (await q.getPhotoQueueCount()) === 0);

  // a photo added while a run is in progress is picked up by that same run
  sent.length = 0;
  await add("first");
  let added = false;
  behaviour = async () => { if (!added) { added = true; await add("late"); void q.processPhotoQueue(); } return 201; };
  const r7 = await q.processPhotoQueue();
  ok("a photo taken while others are uploading is sent in the same run (not left until later)", r7.succeeded === 2 && (await q.getPhotoQueueCount()) === 0 && sent.length === 2, { r7, n: sent.length });

  // progress: "photo 3 of 7"
  sent.length = 0; behaviour = async () => 201;
  await Promise.all(["p1", "p2", "p3"].map(add));
  const before = q.getPhotoBatch();
  const seen: number[] = [];
  behaviour = async () => { seen.push(q.getPhotoBatch().done); return 201; };
  await q.processPhotoQueue();
  ok("progress: three photos queued count as a batch of 3, the done count rises as each goes up, and it resets when the queue is empty", before.total === 3 && before.done === 0 && Math.max(...seen) <= 2 && JSON.stringify(q.getPhotoBatch()) === JSON.stringify({ done: 0, total: 0 }), { before, seen, after: q.getPhotoBatch() });

  // ---- the order the photos were chosen in ----
  sent.length = 0; online = true;
  const order: string[] = []; let same = 0, samePeak = 0;
  behaviour = async (fd) => { order.push((fd.get("file") as File).name); return 201; };
  // the first photos are "slow" and the later ones "quick": in a free-for-all the quick ones would arrive first
  const slowFetch = globalThis.fetch;
  globalThis.fetch = (async (url: any, init?: any) => {
    if (String(url).includes("/api/upload")) { same++; samePeak = Math.max(samePeak, same); const n = Number(((init.body as FormData).get("file") as File).name.replace(/\D/g, "")); await new Promise((r) => setTimeout(r, Math.max(1, 40 - n * 7))); same--; }
    return slowFetch(url, init);
  }) as any;
  for (let i = 1; i <= 5; i++) await add(`n${i}`, "item-same");
  await q.processPhotoQueue();
  ok("photos chosen in a row for one item arrive in exactly that order, even when the first ones are the slowest", order.join() === "n1.jpg,n2.jpg,n3.jpg,n4.jpg,n5.jpg", order);
  ok("and they go one at a time (that is what keeps the order)", samePeak === 1, samePeak);
  globalThis.fetch = slowFetch;

  // a failure part-way stops ONLY that item's later photos, so nothing can overtake the one that is waiting
  order.length = 0; let failOnce = true;
  behaviour = async (fd) => { const n = (fd.get("file") as File).name; if (n === "m2.jpg" && failOnce) return 500; order.push(n); return 201; };
  for (let i = 1; i <= 4; i++) await add(`m${i}`, "item-m");
  await add("other", "item-other");
  const rf = await q.processPhotoQueue();
  ok("when one photo has to wait, every photo chosen after it waits too (never stored out of order)", order.join() === "m1.jpg" && rf.failed === 1 && (await q.getPhotoQueueCount()) === 4, { order, rf });
  failOnce = false; order.length = 0;
  await q.processPhotoQueue();
  ok("next time, the waiting photos go in their original order", order.join() === "m2.jpg,m3.jpg,m4.jpg,other.jpg" && (await q.getPhotoQueueCount()) === 0, order);

  // a photo chosen while a run is under way, for a place where a photo is waiting, must not jump the queue
  order.length = 0; let lateAdded = false; failOnce = true;
  behaviour = async (fd) => { const n = (fd.get("file") as File).name; if (!lateAdded) { lateAdded = true; await add("w5", "item-w"); void q.processPhotoQueue(); } if (n === "w2.jpg" && failOnce) return 500; order.push(n); return 201; };
  for (let i = 1; i <= 4; i++) await add(`w${i}`, "item-w");
  await q.processPhotoQueue();
  ok("a photo chosen mid-run never overtakes an earlier one that is waiting for a retry", order.join() === "w1.jpg", order);
  failOnce = false; order.length = 0; await q.processPhotoQueue();
  ok("and afterwards all of them go in the order chosen", order.join() === "w2.jpg,w3.jpg,w4.jpg,w5.jpg", order);

  // a photo that can never be accepted does not hold up the ones after it
  order.length = 0;
  behaviour = async (fd) => { const n = (fd.get("file") as File).name; if (n === "r2.jpg") return 415; order.push(n); return 201; };
  for (let i = 1; i <= 3; i++) await add(`r${i}`, "item-r");
  await q.processPhotoQueue();
  ok("a photo the server will never accept is skipped, and the next ones still go, in order", order.join() === "r1.jpg,r3.jpg", order);
  await q.discardRejectedPhotos();

  // the server is told the order they were chosen in, and it never repeats or goes backwards
  const stamps: number[] = [];
  behaviour = async (fd) => { stamps.push(Number(fd.get("capturedAt"))); return 201; };
  for (let i = 1; i <= 25; i++) await add(`t${i}`, "item-t");
  await q.processPhotoQueue();
  ok("each photo carries the moment it was chosen, strictly increasing even when 25 are chosen in the same millisecond", stamps.length === 25 && stamps.every((v, i) => i === 0 || v > stamps[i - 1]), stamps.slice(0, 5));
}
// ---- photos taken one after another can never overtake each other ----
{
  const { createSerialRunner } = await import("../lib/serialRunner");
  const run = createSerialRunner();
  const finished: string[] = []; let live = 0, livePeak = 0;
  const job = (name: string, ms: number, fail = false) => run(async () => { live++; livePeak = Math.max(livePeak, live); await new Promise((r) => setTimeout(r, ms)); live--; if (fail) throw new Error("x"); finished.push(name); return name; });
  const results = await Promise.allSettled([job("first-slow", 60), job("second-quick", 1), job("third-fails", 5, true), job("fourth-quick", 1)]);
  ok("a slow first photo is always finished before a quick later one starts", finished.join() === "first-slow,second-quick,fourth-quick", finished);
  ok("only one at a time, and a failed one never blocks the next", livePeak === 1 && results[2].status === "rejected" && results[3].status === "fulfilled", { livePeak });
  const pu2 = rd("app/dashboard/inspections/[id]/photo-upload.tsx");
  ok("on the photo screen, every pick (its quality check) and every upload waits its turn, so photos taken quickly one after another keep their order", /createSerialRunner\(\)/.test(pu2) && /pick\(\(\) => handlePicked\(picked\)\)/.test(pu2) && /send\(\(\) => sendInOrder\(files\)\)/.test(pu2) && /await uploadFiles\(picked\)/.test(pu2) && !/void uploadFiles\(picked\)/.test(pu2));
}
console.log(`photoQueueReliable: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
