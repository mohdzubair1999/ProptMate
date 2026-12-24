import { sendBatch, isTransientStatus, type SendResult } from "../lib/photoSend";
import { nextPhotoStamp, _resetPhotoStamp } from "../lib/photoStamp";
import { PHOTOS_IN_ORDER } from "../lib/photoOrder";
let pass = 0, fail = 0; const ok = (n: string, c: boolean, x: any = "") => { c ? pass++ : (fail++, console.log("FAIL:", n, typeof x === "string" ? x.slice(0, 300) : JSON.stringify(x).slice(0, 500))); };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let seed = 12345; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);

// ---- stamps: strictly increasing in the order chosen, even in the same millisecond or if the clock steps back ----
_resetPhotoStamp();
const same = [nextPhotoStamp(() => 1000), nextPhotoStamp(() => 1000), nextPhotoStamp(() => 1000), nextPhotoStamp(() => 900), nextPhotoStamp(() => 2000)];
ok("stamps always go up, even for photos chosen in one millisecond or when the clock goes back", same.every((v, i) => i === 0 || v > same[i - 1]) && same[4] === 2000, same);

// ---- the server's way of ordering photos (the same orderBy every screen uses) ----
const serverSort = (rows: { id: string; timestamp: number }[]) => [...rows].sort((a, b) => a.timestamp - b.timestamp || (a.id < b.id ? -1 : 1));
ok("every screen sorts by the stamp, then id", JSON.stringify(PHOTOS_IN_ORDER) === JSON.stringify({ orderBy: [{ timestamp: "asc" }, { id: "asc" }] }));

// ---- 400 random schedules: slow and quick shrinking, slow and quick sending, random failures; arrival order is deliberately scrambled ----
let allGood = true, worstPeak = 0, worstPrep = 0, scrambled = 0, detail: any = "";
for (let run = 0; run < 400 && allGood; run++) {
  const n = 1 + Math.floor(rnd() * 14), conc = 1 + Math.floor(rnd() * 4);
  _resetPhotoStamp();
  const stamps = Array.from({ length: n }, () => nextPhotoStamp(() => 5000)); // chosen in this order
  let live = 0, peak = 0, prepLive = 0, prepPeak = 0;
  const arrived: { id: string; timestamp: number }[] = [], sentIdx: number[] = [], prepOrder: number[] = [];
  const failAt = new Set<number>(); for (let i = 0; i < n; i++) if (rnd() < 0.15) failAt.add(i);
  const res = await sendBatch<number>(n, {
    concurrency: conc,
    prepare: async (i) => { prepLive++; prepPeak = Math.max(prepPeak, prepLive); prepOrder.push(i); await sleep(Math.floor(rnd() * 4)); prepLive--; return i; },
    send: async (i) => {
      live++; peak = Math.max(peak, live);
      await sleep(Math.floor(rnd() * 12)); // some finish long after later ones
      live--;
      if (failAt.has(i)) return { outcome: "failed", error: "x" } as SendResult;
      arrived.push({ id: `p${i}`, timestamp: stamps[i] }); sentIdx.push(i);
      return { outcome: "sent" } as SendResult;
    },
  });
  worstPeak = Math.max(worstPeak, peak); worstPrep = Math.max(worstPrep, prepPeak);
  if (JSON.stringify(sentIdx) !== JSON.stringify([...sentIdx].sort((a, b) => a - b))) scrambled++;
  const stored = serverSort(arrived).map((r) => r.id), want = Array.from({ length: n }, (_, i) => `p${i}`).filter((_, i) => !failAt.has(i));
  const good = JSON.stringify(stored) === JSON.stringify(want) && peak <= conc && prepPeak === 1 && JSON.stringify(prepOrder) === JSON.stringify(Array.from({ length: n }, (_, i) => i)) && res.length === n && res.every((r, i) => (failAt.has(i) ? r.outcome === "failed" : r.outcome === "sent"));
  if (!good) { allGood = false; detail = { run, n, conc, stored, want, peak, prepPeak }; }
}
ok("400 random runs: whatever order the uploads FINISH in, the stored order is exactly the order chosen; nothing is lost or doubled; failures are reported at their own place", allGood, detail);
ok("the test really did scramble the arrival order (otherwise it proves nothing)", scrambled > 50, scrambled);
ok("never more sends at once than asked for, and shrinking is always one at a time", worstPeak <= 4 && worstPeak >= 2 && worstPrep === 1, { worstPeak, worstPrep });

// ---- it is actually faster: 12 photos, 40 ms to shrink, 120 ms to send ----
{
  const run = async (conc: number) => { const t = Date.now(); await sendBatch<number>(12, { concurrency: conc, prepare: async (i) => { await sleep(40); return i; }, send: async () => { await sleep(120); return { outcome: "sent" } as SendResult; } }); return Date.now() - t; };
  const one = await run(1), three = await run(3);
  ok("three at a time with shrinking overlapped is at least twice as fast as one at a time", three * 2 <= one, { one, three });
}

// ---- failures and edge cases ----
ok("a photo that cannot be shrunk is reported failed and the rest still go", await (async () => { const r = await sendBatch<number>(3, { prepare: async (i) => { if (i === 1) throw new Error("bad image"); return i; }, send: async () => ({ outcome: "sent" }) }); return r[0].outcome === "sent" && r[1].outcome === "failed" && r[1].error === "bad image" && r[2].outcome === "sent"; })());
ok("a send that throws is reported failed, not lost, and does not stop the others", await (async () => { const r = await sendBatch<number>(3, { prepare: async (i) => i, send: async (_p, i) => { if (i === 0) throw new Error("boom"); return { outcome: "queued" }; } }); return r[0].outcome === "failed" && r[1].outcome === "queued" && r[2].outcome === "queued"; })());
ok("an empty batch is fine, and the progress callback is called once per photo", (await sendBatch<number>(0, { prepare: async (i) => i, send: async () => ({ outcome: "sent" }) })).length === 0 && await (async () => { let c = 0; await sendBatch<number>(5, { prepare: async (i) => i, send: async () => ({ outcome: "sent" }), onDone: () => { c++; } }); return c === 5; })());
ok("only hiccups are retried; refusals are final", isTransientStatus(500) && isTransientStatus(503) && isTransientStatus(429) && isTransientStatus(408) && !isTransientStatus(400) && !isTransientStatus(413) && !isTransientStatus(404) && !isTransientStatus(401));
console.log(`\nphotoSpeedOrder: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
