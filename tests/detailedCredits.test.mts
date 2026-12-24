import { readFileSync } from "node:fs";
import { isUnlimited, startRun, useRun, refundRun, addPurchased, allowanceFor, packSize, FREE_DETAILED, MAX_PHOTOS_PER_RUN, RUN_LIFE_MS, type Db } from "../lib/detailedCredits";
let pass = 0, fail = 0; const ok = (n: string, c: boolean, x: any = "") => { c ? pass++ : (fail++, console.log("FAIL:", n, typeof x === "string" ? x.slice(0, 300) : JSON.stringify(x).slice(0, 400))); };
const rd = (f: string) => readFileSync(f, "utf8");

// a small stand-in for the database that behaves like the real one for the calls used (including unique keys and "where" conditions)
function fake(credits: Record<string, number>) {
  const companies: Record<string, { detailedCredits: number }> = Object.fromEntries(Object.entries(credits).map(([k, v]) => [k, { detailedCredits: v }]));
  const runs: any[] = []; const purchases: any[] = []; let chain: Promise<any> = Promise.resolve();
  const match = (row: any, where: any) => Object.entries(where).every(([k, v]: [string, any]) => v && typeof v === "object" ? ("gt" in v ? row[k] > v.gt : "lte" in v ? row[k] <= v.lte : true) : row[k] === v);
  const apply = (row: any, data: any) => { for (const [k, v] of Object.entries(data) as [string, any][]) row[k] = v && typeof v === "object" && "decrement" in v ? row[k] - v.decrement : v && typeof v === "object" && "increment" in v ? row[k] + v.increment : v; };
  const db: any = {
    company: {
      findUnique: async ({ where }: any) => (companies[where.id] ? { ...companies[where.id] } : null),
      updateMany: async ({ where, data }: any) => { const c = companies[where.id]; if (!c || !match(c, Object.fromEntries(Object.entries(where).filter(([k]) => k !== "id")))) return { count: 0 }; apply(c, data); return { count: 1 }; },
      update: async ({ where, data }: any) => { apply(companies[where.id], data); return companies[where.id]; },
    },
    detailedRun: {
      findUnique: async ({ where }: any) => { const k = where.companyId_runId; return runs.find((r) => r.companyId === k.companyId && r.runId === k.runId) ?? null; },
      create: async ({ data }: any) => { if (runs.some((r) => r.companyId === data.companyId && r.runId === data.runId)) throw Object.assign(new Error("unique"), { code: "P2002" }); const r = { id: "r" + (runs.length + 1), used: 0, refunded: false, createdAt: new Date(), ...data }; runs.push(r); return r; },
      updateMany: async ({ where, data }: any) => { const hit = runs.filter((r) => match(r, where)); hit.forEach((r) => apply(r, data)); return { count: hit.length }; },
    },
    detailedPurchase: { create: async ({ data }: any) => { if (purchases.some((p) => p.sessionId === data.sessionId)) throw Object.assign(new Error("unique"), { code: "P2002" }); purchases.push(data); return data; } },
    $transaction: (fn: any) => { const go = async () => { const snapC = JSON.stringify(companies), snapR = JSON.stringify(runs), snapP = purchases.length; try { return await fn(db); } catch (e) { Object.keys(companies).forEach((k) => delete companies[k]); Object.assign(companies, JSON.parse(snapC)); runs.splice(0, runs.length, ...JSON.parse(snapR).map((r: any) => ({ ...r, createdAt: new Date(r.createdAt) }))); purchases.length = snapP; throw e; } }; const run = chain.then(go); chain = run.catch(() => {}); return run; }, // one after another, as the database's row locks make them
  };
  return { db: db as Db, companies, runs, purchases };
}
const RID = (n: number) => `run-${String(n).padStart(8, "0")}`;

ok("a company starts with five", FREE_DETAILED === 5 && /detailedCredits Int\s+@default\(5\)/.test(rd("prisma/schema.prisma")));
ok("the owner's emails are unlimited whatever the case or spacing, a complimentary company too, anyone else not", isUnlimited("Me@x.com", null, { DETAILED_UNLIMITED_EMAILS: " me@x.com ; other@x.com" }) && isUnlimited("other@x.com", null, { DETAILED_UNLIMITED_EMAILS: "me@x.com,other@x.com" }) && isUnlimited("anyone@x.com", "complimentary", {}) && !isUnlimited("anyone@x.com", "active", { DETAILED_UNLIMITED_EMAILS: "me@x.com" }) && !isUnlimited("", null, { DETAILED_UNLIMITED_EMAILS: "" }) && !isUnlimited(null, null, { DETAILED_UNLIMITED_EMAILS: "me@x.com" }) && !isUnlimited("me@x.com.evil.com", null, { DETAILED_UNLIMITED_EMAILS: "me@x.com" }));

let f = fake({ c1: 5 });
let r = await startRun(f.db, { companyId: "c1", runId: RID(1), photos: 12 });
ok("starting a run takes one credit and records the run", r.ok && r.charged && r.left === 4 && f.companies.c1.detailedCredits === 4 && f.runs.length === 1 && f.runs[0].allowed === allowanceFor(12), [r, f.companies]);
r = await startRun(f.db, { companyId: "c1", runId: RID(1), photos: 12 });
ok("pressing carry-on for the same run costs nothing more", r.ok && !r.charged && f.companies.c1.detailedCredits === 4);
for (let i = 2; i <= 5; i++) await startRun(f.db, { companyId: "c1", runId: RID(i), photos: 5 });
ok("five runs use all five", f.companies.c1.detailedCredits === 0 && f.runs.length === 5);
r = await startRun(f.db, { companyId: "c1", runId: RID(6), photos: 5 });
ok("the sixth is refused, nothing is taken and no run is recorded", !r.ok && (r as any).code === "no_credits" && f.companies.c1.detailedCredits === 0 && f.runs.length === 5, r);
ok("an unknown or hostile run id, zero photos or too many photos are refused before anything is taken", await (async () => { const g = fake({ c: 3 }); const a = await startRun(g.db, { companyId: "c", runId: "x", photos: 4 }); const b = await startRun(g.db, { companyId: "c", runId: RID(1), photos: 0 }); const c = await startRun(g.db, { companyId: "c", runId: RID(2), photos: MAX_PHOTOS_PER_RUN + 1 }); const d = await startRun(g.db, { companyId: "c", runId: "a'; drop table", photos: 4 }); return !a.ok && !b.ok && !c.ok && !d.ok && (c as any).code === "too_many_photos" && g.companies.c.detailedCredits === 3 && g.runs.length === 0; })());
ok("a company that does not exist cannot start one", !(await startRun(fake({}).db, { companyId: "nope", runId: RID(1), photos: 3 })).ok);

// the batches of a run
f = fake({ c1: 2, c2: 2 });
await startRun(f.db, { companyId: "c1", runId: RID(1), photos: 12 });
let all = true; for (let i = 0; i < 3; i++) all = all && (await useRun(f.db, { companyId: "c1", runId: RID(1), photos: 4 }));
ok("the batches of a paid run go through", all && f.runs[0].used === 12);
ok("a batch that repeats is still covered up to the extra room, then refused", (await useRun(f.db, { companyId: "c1", runId: RID(1), photos: 4 })) && !(await useRun(f.db, { companyId: "c1", runId: RID(1), photos: 12 })) && f.runs[0].used <= f.runs[0].allowed);
ok("a run id nobody paid for is refused", !(await useRun(f.db, { companyId: "c1", runId: RID(9), photos: 4 })));
ok("another company cannot use this company's run", !(await useRun(f.db, { companyId: "c2", runId: RID(1), photos: 4 })));
ok("an old run is refused", !(await useRun(f.db, { companyId: "c1", runId: RID(1), photos: 1, now: Date.now() + RUN_LIFE_MS + 60_000 })));
ok("bad inputs are refused", !(await useRun(f.db, { companyId: "c1", runId: "", photos: 4 })) && !(await useRun(f.db, { companyId: "c1", runId: RID(1), photos: 0 })) && !(await useRun(f.db, { companyId: "c1", runId: RID(1), photos: NaN })));

// refund
f = fake({ c1: 2 });
await startRun(f.db, { companyId: "c1", runId: RID(1), photos: 8 });
ok("a run that produced nothing gives its credit back, once", (await refundRun(f.db, { companyId: "c1", runId: RID(1) })) && f.companies.c1.detailedCredits === 2 && !(await refundRun(f.db, { companyId: "c1", runId: RID(1) })) && f.companies.c1.detailedCredits === 2);
ok("a refunded run can no longer send photos", !(await useRun(f.db, { companyId: "c1", runId: RID(1), photos: 4 })));
r = await startRun(f.db, { companyId: "c1", runId: RID(1), photos: 8 });
ok("trying the same run again after a refund is charged again", r.ok && r.charged && f.companies.c1.detailedCredits === 1 && (await useRun(f.db, { companyId: "c1", runId: RID(1), photos: 4 })));
ok("another company cannot refund this one's run", !(await refundRun(fake({ c1: 1, c2: 1 }).db, { companyId: "c2", runId: RID(1) })));

// purchases
f = fake({ c1: 0 });
ok("a payment adds the pack", (await addPurchased(f.db, { sessionId: "cs_1", companyId: "c1", credits: 10 })) && f.companies.c1.detailedCredits === 10);
ok("the same payment reported again adds nothing", !(await addPurchased(f.db, { sessionId: "cs_1", companyId: "c1", credits: 10 })) && f.companies.c1.detailedCredits === 10);
ok("silly amounts are refused", !(await addPurchased(f.db, { sessionId: "cs_2", companyId: "c1", credits: 0 })) && !(await addPurchased(f.db, { sessionId: "cs_3", companyId: "c1", credits: 5000 })) && !(await addPurchased(f.db, { sessionId: "", companyId: "c1", credits: 5 })) && f.companies.c1.detailedCredits === 10);
ok("the pack size is 10 unless set to something sensible", packSize({}) === 10 && packSize({ DETAILED_PACK_SIZE: "25" }) === 25 && packSize({ DETAILED_PACK_SIZE: "0" }) === 10 && packSize({ DETAILED_PACK_SIZE: "abc" }) === 10 && packSize({ DETAILED_PACK_SIZE: "99999" }) === 10);

// ten parallel presses of the same run: charged once
f = fake({ c1: 3 });
const par = await Promise.all(Array.from({ length: 6 }, () => startRun(f.db, { companyId: "c1", runId: RID(7), photos: 10 }).catch(() => null)));
ok("six presses of the same run at once cost exactly one credit", f.companies.c1.detailedCredits === 2 && f.runs.length === 1, [f.companies, f.runs.length, par.length]);

// wiring
const route = rd("app/api/ai/analyze-photo/route.ts"), act = rd("lib/actions/detailedAnalysis.ts"), btn = rd("components/AnalyzePhotoButton.tsx"), hook = rd("app/api/webhooks/stripe/route.ts"), bill = rd("app/dashboard/settings/billing/page.tsx");
ok("the route refuses the strong analysis (402, before any AI call) unless the account is unlimited or the batch belongs to a paid run — for deep as well as detailed", /if \(deep\) \{\s*\/\/ The strong, costly analysis[\s\S]{0,900}isUnlimited\(u\.email, co\.subscriptionStatus\) \|\| \(await useRun\(/.test(route) && /status: 402/.test(route) && route.indexOf("useRun(") < route.indexOf("aiRateLimit(session, detailed"));
ok("only a signed-in member of a company can start or end a run, and only an Admin can buy", /async function who\(\)[\s\S]{0,300}u\.role === "CLIENT" \|\| !u\.companyId\) return null/.test(act) && /u\.role !== "ADMIN"\) return \{ error: "Only an Admin/.test(act));
ok("the owner's account is never charged", /isUnlimited\(u\.email, co\.subscriptionStatus\)\) return \{ ok: true/.test(act));
ok("the button starts as Quick, becomes Detailed only for an unlimited account, asks before using a credit, and never sends a batch before the run is paid", /useState<"standard" \| "detailed">\("standard"\)/.test(btn) && /if \(a\.unlimited\) setDepth\("detailed"\)/.test(btn) && /uses 1 of your \$\{access\.left\} detailed/.test(btn) && btn.indexOf("startDetailedAnalysis(runId") < btn.indexOf("runBatches<BatchData>"));
ok("a run that gave nothing is given back, and a carried-on run keeps its id", /finishDetailedAnalysis\(state\.runId, false\)/.test(btn) && /resuming && prev!\.runId \? prev!\.runId : newPhotoId\(\)/.test(btn) && /runId: state\.runId/.test(btn));
ok("the webhook adds a pack once, only when paid, and does not treat it as a subscription", /kind === "detailed_pack"[\s\S]{0,400}payment_status === "paid"[\s\S]{0,300}addPurchased\([\s\S]{0,300}break;/.test(hook));
ok("billing shows the balance and the buy button, and says the owner is unlimited", /data-testid="detailed-balance"/.test(bill) && /BuyDetailed/.test(bill) && /Unlimited on this account/.test(bill));
console.log(`\ndetailedCredits: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
