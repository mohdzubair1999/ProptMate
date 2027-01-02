import { applyMovement, cleanQty, cleanCost, lowStock, q3 } from "../lib/stock/ledger";
import { stockAccess, planForPrice, STOCK_PLANS, isStockPlan } from "../lib/stock/plans";
let pass = 0, fail = 0;
const ok = (c: boolean, m: string) => { if (c) pass++; else { fail++; console.log("FAIL", m); } };

// a small stand-in database: transactions run one at a time, like row locks would make them
function fake() {
  const s: any = { items: [{ id: "i1", companyId: "c1", archivedAt: null, avgCost: 0 }, { id: "i2", companyId: "c2", archivedAt: null, avgCost: 0 }, { id: "i3", companyId: "c1", archivedAt: new Date(), avgCost: 0 }],
    stores: [{ id: "s1", companyId: "c1", archivedAt: null }, { id: "s2", companyId: "c1", archivedAt: null }, { id: "sx", companyId: "c2", archivedAt: null }],
    props: [{ id: "p1", companyId: "c1" }, { id: "p9", companyId: "c2" }], levels: [] as any[], moves: [] as any[] };
  let chain: Promise<any> = Promise.resolve();
  const match = (r: any, w: any) => Object.entries(w).every(([k, v]: any) => v && typeof v === "object" && "gte" in v ? r[k] >= v.gte : v === null ? r[k] == null : r[k] === v);
  const tx = {
    stockItem: { findFirst: async ({ where }: any) => s.items.find((r: any) => match(r, where)) ?? null, update: async ({ where, data }: any) => { Object.assign(s.items.find((r: any) => r.id === where.id), data); } },
    stockStore: { findFirst: async ({ where }: any) => s.stores.find((r: any) => match(r, where)) ?? null },
    property: { findFirst: async ({ where }: any) => s.props.find((r: any) => match(r, where)) ?? null },
    stockLevel: {
      createMany: async ({ data }: any) => { for (const d of data) if (!s.levels.some((l: any) => l.itemId === d.itemId && l.storeId === d.storeId)) s.levels.push({ ...d }); },
      findUnique: async ({ where }: any) => s.levels.find((l: any) => l.itemId === where.itemId_storeId.itemId && l.storeId === where.itemId_storeId.storeId) ?? null,
      updateMany: async ({ where, data }: any) => { const rows = s.levels.filter((r: any) => match(r, where)); for (const r of rows) { if (data.qty.decrement != null) r.qty -= data.qty.decrement; if (data.qty.increment != null) r.qty += data.qty.increment; } return { count: rows.length }; },
      aggregate: async ({ where }: any) => ({ _sum: { qty: s.levels.filter((r: any) => match(r, where)).reduce((a: number, r: any) => a + r.qty, 0) } }),
    },
    stockMovement: { create: async ({ data }: any) => { s.moves.push({ ...data }); } },
  };
  const db: any = { ...tx, $transaction: (fn: any) => { const run = chain.then(() => fn(tx)); chain = run.catch(() => {}); return run; } };
  return { db, s };
}
const U = { id: "u1", email: "a@b.co" };
const base = { companyId: "c1", itemId: "i1", storeId: "s1", user: U };
const lvl = (s: any, st: string) => s.levels.find((l: any) => l.itemId === "i1" && l.storeId === st)?.qty;

{ const { db, s } = fake();
  const r = await applyMovement(db, { ...base, kind: "receive", qty: 10, unitCost: 2 });
  ok(r.ok && lvl(s, "s1") === 10 && s.moves.length === 1 && s.moves[0].qty === 10 && s.moves[0].byUserId === "u1", "receiving adds to the store and is written to the ledger with who did it");
  await applyMovement(db, { ...base, kind: "receive", qty: 10, unitCost: 4 });
  ok(Math.abs(s.items[0].avgCost - 3) < 1e-9, "average cost follows what was paid (10 at 2 and 10 at 4 = 3)");
  const i = await applyMovement(db, { ...base, kind: "issue", qty: 5 });
  ok(i.ok && lvl(s, "s1") === 15 && s.moves.at(-1).qty === -5, "issuing takes stock out and records a negative movement");
  const big = await applyMovement(db, { ...base, kind: "issue", qty: 99 });
  ok(!big.ok && (big as any).code === "short" && lvl(s, "s1") === 15 && s.moves.length === 3, "issuing more than is there is refused and changes nothing");
  const f1 = await applyMovement(db, { ...base, kind: "fit", qty: 1 });
  ok(!f1.ok && (f1 as any).code === "needs_property", "a fit needs a property");
  const f2 = await applyMovement(db, { ...base, kind: "fit", qty: 2, propertyId: "p1" });
  ok(f2.ok && s.moves.at(-1).propertyId === "p1" && lvl(s, "s1") === 13, "a fit records the property");
  const f3 = await applyMovement(db, { ...base, kind: "fit", qty: 1, propertyId: "p9" });
  ok(!f3.ok && (f3 as any).code === "not_found", "another company's property cannot be used");
  const t = await applyMovement(db, { ...base, kind: "transfer", qty: 3, toStoreId: "s2" });
  ok(t.ok && lvl(s, "s1") === 10 && lvl(s, "s2") === 3 && s.moves.slice(-2).map((m: any) => m.kind).join() === "transfer_out,transfer_in" && s.moves.at(-1).transferId === s.moves.at(-2).transferId, "a transfer moves stock and writes two linked movements");
  const total = s.levels.filter((l: any) => l.itemId === "i1").reduce((a: number, l: any) => a + l.qty, 0);
  ok(total === 13, "a transfer never changes the total");
  const ts = await applyMovement(db, { ...base, kind: "transfer", qty: 1, toStoreId: "s1" });
  ok(!ts.ok && (ts as any).code === "same_store", "a transfer to the same store is refused");
  const tb = await applyMovement(db, { ...base, kind: "transfer", qty: 50, toStoreId: "s2" });
  ok(!tb.ok && lvl(s, "s2") === 3 && lvl(s, "s1") === 10, "a transfer of more than is there changes neither store");
  const tx2 = await applyMovement(db, { ...base, kind: "transfer", qty: 1, toStoreId: "sx" });
  ok(!tx2.ok && (tx2 as any).code === "not_found" && lvl(s, "s1") === 10, "a transfer to another company's store is refused");
  const c = await applyMovement(db, { ...base, kind: "count", qty: 7, reason: "stocktake" });
  ok(c.ok && (c as any).delta === -3 && lvl(s, "s1") === 7 && s.moves.at(-1).kind === "count" && s.moves.at(-1).qty === -3, "a count writes only the difference");
  const c0 = await applyMovement(db, { ...base, kind: "count", qty: 7, reason: "again" });
  const n = s.moves.length;
  ok(c0.ok && (c0 as any).delta === 0 && s.moves.length === n, "a count that matches writes nothing");
  const cn = await applyMovement(db, { ...base, kind: "count", qty: 7 });
  ok(!cn.ok && (cn as any).code === "needs_reason", "a count or adjustment needs a reason");
  const a1 = await applyMovement(db, { ...base, kind: "adjust", qty: -2, reason: "damaged" });
  ok(a1.ok && lvl(s, "s1") === 5, "an adjustment can be negative");
  const a2 = await applyMovement(db, { ...base, kind: "adjust", qty: -50, reason: "x" });
  ok(!a2.ok && lvl(s, "s1") === 5, "an adjustment cannot take a level below zero");
  const r2 = await applyMovement(db, { ...base, kind: "return", qty: 1 });
  ok(r2.ok && lvl(s, "s1") === 6, "a return adds stock back");
}
{ const { db, s } = fake();
  await applyMovement(db, { ...base, kind: "receive", qty: 1 });
  const res = await Promise.all(Array.from({ length: 6 }, () => applyMovement(db, { ...base, kind: "issue", qty: 1 })));
  ok(res.filter((r) => r.ok).length === 1 && lvl(s, "s1") === 0, "six people issuing the last one at once: exactly one succeeds");
  const neg = await applyMovement(db, { ...base, kind: "issue", qty: 2, allowNegative: true });
  ok(neg.ok && lvl(s, "s1") === -2, "a company that allows it can go negative");
}
{ const { db, s } = fake();
  for (const [name, i] of [["another company's item", { ...base, itemId: "i2", kind: "receive", qty: 1 }], ["an archived item", { ...base, itemId: "i3", kind: "receive", qty: 1 }], ["another company's store", { ...base, storeId: "sx", kind: "receive", qty: 1 }], ["a zero quantity", { ...base, kind: "receive", qty: 0 }], ["a negative issue", { ...base, kind: "issue", qty: -1 }], ["text as quantity", { ...base, kind: "receive", qty: "abc" as any }], ["a huge quantity", { ...base, kind: "receive", qty: 1e12 }], ["an unknown kind", { ...base, kind: "steal", qty: 1 }]] as const) {
    const r = await applyMovement(db, i as any);
    ok(!r.ok, `${name} is refused`);
  }
  ok(s.moves.length === 0 && s.levels.length === 0, "refused moves leave no trace");
}
ok(cleanQty("1,250.5") === 1250.5 && cleanQty("x") === null && cleanQty(0.1 + 0.2) === 0.3 && cleanQty(2e9) === null, "quantities are cleaned to 3 decimals and capped");
ok(cleanCost("£4.50") === 4.5 && cleanCost("") === null && cleanCost("-1") === null && cleanCost("abc") === null, "costs are cleaned");
ok(q3(1.0004) === 1, "rounding");
const items = [{ id: "a", reorderLevel: 5 }, { id: "b", reorderLevel: null }, { id: "c", reorderLevel: 2 }];
ok(lowStock(items, new Map([["a", 5], ["b", 0], ["c", 3]])).map((i) => i.id).join() === "a", "low stock is at or under the reorder level, and only where one is set");

// plans
ok(stockAccess({ plan: null, status: null, unlimited: false }).on === false, "no plan, no access");
ok(stockAccess({ plan: null, status: null, unlimited: true }).owner === true && stockAccess({ plan: null, status: null, unlimited: true }).maxItems === Infinity, "the owner's company is unlimited");
for (const st of ["active", "trialing", "past_due"]) ok(stockAccess({ plan: "business", status: st, unlimited: false }).on, `${st} has access`);
for (const st of ["canceled", "incomplete", null, "unpaid"]) ok(!stockAccess({ plan: "business", status: st as any, unlimited: false }).on, `${st} has none`);
ok(stockAccess({ plan: "starter", status: "active", unlimited: false }).maxItems === 200 && stockAccess({ plan: "business", status: "active", unlimited: false }).maxStores === 10, "limits follow the tier");
ok(!stockAccess({ plan: "gold", status: "active", unlimited: false }).on && !isStockPlan("__proto__") && !isStockPlan("toString"), "an unknown plan name gives nothing");
const env = { STRIPE_PRICE_STOCK_STARTER: "price_a", STRIPE_PRICE_STOCK_BUSINESS: "price_b", STRIPE_PRICE_STOCK_INDUSTRIAL: "price_c" };
ok(planForPrice("price_b", env) === "business" && planForPrice("price_z", env) === null && planForPrice(undefined, env) === null && planForPrice("", {}) === null, "a Stripe price maps to its tier");
ok(STOCK_PLANS.starter.price < STOCK_PLANS.business.price && STOCK_PLANS.business.price < STOCK_PLANS.industrial.price, "bigger tier costs more");
console.log(`${pass} passed, ${fail} failed`); if (fail) process.exit(1);
