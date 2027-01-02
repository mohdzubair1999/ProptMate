import { readFileSync } from "node:fs";
import { restockNeeds, plannedMoves, reorderBySupplier, orderText, partsByProperty, overdue } from "../lib/stock/reports";
let pass = 0, fail = 0;
const ok = (c: boolean, m: string) => { if (c) pass++; else { fail++; console.log("FAIL", m); } };
const f = (p: string) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const it = (n: string, sup: string | null = null) => ({ name: n, sku: null, unit: "each", supplier: sup });

const items = new Map([["a", it("Alarm")], ["b", it("Bulb")], ["c", it("Cable")]]);
const needs = restockNeeds([{ itemId: "a", par: 10 }, { itemId: "b", par: 5 }, { itemId: "c", par: 0 }, { itemId: "zz", par: 3 }], new Map([["a", 4], ["b", 5]]), items);
ok(needs.length === 1 && needs[0].itemId === "a" && needs[0].need === 6, "restock needs are par minus what is there, full or zero-par or unknown items are left out");
ok(restockNeeds([{ itemId: "a", par: 2.5 }], new Map([["a", 1.1]]), items)[0].need === 1.4, "decimals are rounded cleanly");
const mv = plannedMoves([{ itemId: "a", need: 6 } as any, { itemId: "b", need: 3 } as any, { itemId: "c", need: 2 } as any], new Map([["a", 4], ["b", 0]]));
ok(mv.length === 1 && mv[0].itemId === "a" && mv[0].qty === 4, "a top-up never takes more than the source holds and skips what it has none of");
ok(plannedMoves([{ itemId: "a", need: 2 } as any], new Map([["a", -3]])).length === 0, "a negative source level moves nothing");

const g = reorderBySupplier([
  { id: "1", name: "Alarm", sku: "A1", unit: "each", supplier: "Acme", reorderLevel: 10, avgCost: 2 },
  { id: "2", name: "Bulb", sku: null, unit: "each", supplier: " acme ", reorderLevel: 5, avgCost: 1 },
  { id: "3", name: "Cable", sku: null, unit: "m", supplier: null, reorderLevel: 4, avgCost: 0 },
  { id: "4", name: "Plenty", sku: null, unit: "each", supplier: "Acme", reorderLevel: 2, avgCost: 1 },
  { id: "5", name: "No level", sku: null, unit: "each", supplier: "Acme", reorderLevel: null, avgCost: 1 },
], new Map([["1", 3], ["2", 5], ["3", 0], ["4", 50]]));
ok(g.length === 2 && g[0].supplier === "Acme" && g[1].supplier === "No supplier set", "grouped by supplier ignoring case and spaces, no-supplier last");
ok(g[0].lines.length === 2 && g[0].lines.find((l) => l.id === "1")!.buy === 17 && g[0].lines.find((l) => l.id === "1")!.cost === 34, "suggests enough to reach twice the reorder level");
ok(!g[0].lines.some((l) => l.id === "4" || l.id === "5"), "well-stocked items and items with no reorder level are not listed");
ok(g[1].lines[0].buy === 8, "an item at zero stock is suggested at twice its level");
ok(reorderBySupplier([{ id: "1", name: "x", sku: null, unit: "each", supplier: null, reorderLevel: 0, avgCost: 0 }], new Map([["1", 0]]))[0].lines[0].buy === 1, "the suggestion is never below 1");
ok(orderText(g[0]).includes("- 17 x Alarm (A1)") && orderText(g[0]).startsWith("Hello"), "order text lists each line");

const p = partsByProperty([
  { propertyId: "p1", kind: "fit", qty: -2, unitCost: 5 }, { propertyId: "p1", kind: "fit", qty: -1, unitCost: 3.333 },
  { propertyId: "p1", kind: "return", qty: 1, unitCost: 3.333 }, { propertyId: "p2", kind: "issue", qty: -4, unitCost: 9 },
  { propertyId: null, kind: "fit", qty: -1, unitCost: 100 }, { propertyId: "p3", kind: "fit", qty: -1, unitCost: null },
]);
ok(p.get("p1")!.cost === 10 && p.get("p1")!.lines === 2, "parts cost adds fits and takes off returns");
ok(!p.has("p2") && p.get("p3")!.cost === 0, "plain use is not charged to a property, a part with no cost counts as 0");
const now = new Date("2026-12-31T12:00:00Z");
ok(overdue([{ dueAt: new Date("2026-12-30"), returnedAt: null }, { dueAt: new Date("2026-12-30"), returnedAt: new Date() }, { dueAt: null, returnedAt: null }, { dueAt: new Date("2027-01-02"), returnedAt: null }], now) === 1, "only unreturned loans past their date are overdue");

// wiring
const act = f("lib/actions/stock.ts");
for (const fn of ["setPar", "restockStore", "checkOutTool", "returnTool"]) { const b = act.slice(act.indexOf(`export async function ${fn}`)); ok(b.slice(0, 400).includes("ctx()") && b.slice(0, 500).includes("access.on"), `${fn} checks who and whether Stock is on`); }
ok(act.slice(act.indexOf("export async function setPar")).slice(0, 700).includes("u.manager"), "only a manager sets par levels");
const co = act.slice(act.indexOf("export async function checkOutTool"), act.indexOf("export async function returnTool"));
ok(co.includes('kind: "tool"') && co.includes("companyId: u.companyId") && co.includes("kind: \"issue\""), "only tools can be checked out, inside the company, through the ledger");
ok(/user\.findFirst\(\{ where: \{ id: who, companyId: u\.companyId/.test(co), "a tool can only be lent to a teammate of the same company");
const rt = act.slice(act.indexOf("export async function returnTool"));
ok(rt.indexOf("updateMany") < rt.indexOf("applyMovement") && rt.includes("returnedAt: null"), "a double press on Return cannot return a tool twice");
const rs = act.slice(act.indexOf("export async function restockStore"), act.indexOf("// ---- tools"));
ok(rs.includes('kind: "transfer"') && rs.includes("plannedMoves") && (rs.match(/companyId: u\.companyId/g) ?? []).length >= 6, "restock moves stock through safe transfers and stays in the company");
const nav = f("app/dashboard/stock/page.tsx");
for (const h of ["reorder", "restock", "tools", "labels", "usage"]) ok(nav.includes(`"${h}"`) && f(`app/dashboard/stock/${h}/page.tsx`).includes("access.on"), `${h} page is linked and gated`);
ok(f("app/dashboard/properties/[id]/page.tsx").includes("<PartsSection") && f("app/dashboard/properties/[id]/parts-section.tsx").includes("companyId, propertyId"), "the property page shows parts fitted, scoped to the company");
ok(f("app/dashboard/stock/labels/page.tsx").includes("/dashboard/stock/items/${i.id}") && f("app/dashboard/stock/labels/page.tsx").includes("QRCode.toString"), "labels carry a link to the item");
ok(/model StockPar[\s\S]*@@unique\(\[itemId, storeId\]\)/.test(f("prisma/schema.prisma")) && !/model (Property|Inspection|User|Company) \{[^}]*@unique[^}]*\bStock/.test(f("prisma/schema.prisma")), "new tables only (safe for the build's db push)");
const qa = act.slice(act.indexOf("export async function quickAddItem"));
ok(qa.slice(0, 500).includes("ctx()") && qa.slice(0, 600).includes("access.on") && qa.includes("u.manager"), "quick add checks who and whether Stock is on, and is for managers");
ok(qa.indexOf("stockStore.create") < qa.indexOf("stockItem.create") && qa.indexOf("applyMovement") > qa.indexOf("stockItem.create"), "the store is settled before the item is made, and stock goes in through the ledger");
ok(qa.includes('"Main store"') && qa.includes("maxItems") && qa.includes("maxStores") && qa.includes('kind: "receive"'), "a first store is made for them, plan limits apply, opening stock is a delivery");
const ui = f("components/stock/StockForms.tsx"), home = f("app/dashboard/stock/page.tsx");
ok(ui.includes("export function QuickAddForm") && ui.includes("s?.saved") && ui.includes(".reset()"), "the quick form clears itself after a save, ready for the next item");
ok(home.includes("<QuickAddForm") && home.includes("open={all === 0}") && !home.includes("0 of unlimited"), "the add form is open when there are no items, and unlimited plans do not say 'of unlimited'");
console.log(`${pass} passed, ${fail} failed`); if (fail) process.exit(1);
