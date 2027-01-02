import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { stockContext } from "./stock-data";
import { lowStock } from "@/lib/stock/ledger";
import { STOCK_PLANS, STOCK_TRIAL_DAYS, limitText, type StockPlanKey } from "@/lib/stock/plans";
import { BuyButton, QuickAddForm } from "@/components/stock/StockForms";

export const metadata = { title: "Stock" };
const PAGE = 50;
const KIND: Record<string, string> = { supply: "Supply", part: "Part", tool: "Tool" };

export default async function StockPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string; show?: string; bought?: string }> }) {
  const c = await stockContext();
  const sp = await searchParams;

  if (!c.access.on) {
    const configured = (k: StockPlanKey) => !!process.env[STOCK_PLANS[k].env] && !!process.env.STRIPE_SECRET_KEY;
    return (
      <div className="max-w-5xl">
        <h1 className="font-display text-3xl font-700 text-ink">Stock</h1>
        <p className="mt-2 text-ink/70 max-w-2xl">Keep track of supplies, parts and tools across your stores and vans. Every delivery, use and move is recorded, so you always know what is where and what is running low.</p>
        {sp.bought && <p className="mt-4 rounded-xl bg-paper p-4 text-sm text-ink">Thank you. Stock will switch on in a moment. Refresh this page if it has not yet.</p>}
        {c.access.reason === "ended" && <p className="mt-4 rounded-xl bg-paper p-4 text-sm text-ink">Your Stock plan has ended. Your records are kept and come back if you restart a plan.</p>}
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {(Object.keys(STOCK_PLANS) as StockPlanKey[]).map((k) => { const p = STOCK_PLANS[k]; return (
            <div key={k} className="rounded-2xl border border-line bg-white p-5 flex flex-col">
              <h2 className="font-display text-xl font-700 text-ink">{p.label}</h2>
              <p className="mt-1 text-2xl text-ink">£{p.price}<span className="text-sm text-ink/60"> / month</span></p>
              <p className="mt-2 text-sm text-ink/70 flex-1">{p.blurb}</p>
              <ul className="mt-3 text-sm text-ink/80 space-y-1"><li>Up to {limitText(p.items)} items</li><li>Up to {limitText(p.stores)} stores</li><li>{STOCK_TRIAL_DAYS}-day free trial</li></ul>
              <div className="mt-4">{c.admin ? <BuyButton plan={k} label={`Start free trial`} disabled={!configured(k)} /> : <p className="text-sm text-ink/60">Ask an Admin to switch this on.</p>}{c.admin && !configured(k) && <p className="mt-2 text-xs text-ink/60">Not available to buy yet.</p>}</div>
            </div>); })}
        </div>
      </div>
    );
  }

  const q = (sp.q ?? "").trim().slice(0, 60);
  const page = Math.max(1, Math.min(1000, parseInt(sp.page ?? "1", 10) || 1));
  const where = { companyId: c.companyId, archivedAt: null, ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" as const } }, { sku: { contains: q, mode: "insensitive" as const } }] } : {}) };
  const [items, total, storeList, sums, withLevels] = await Promise.all([
    prisma.stockItem.findMany({ where, orderBy: { name: "asc" }, skip: (page - 1) * PAGE, take: PAGE, select: { id: true, name: true, sku: true, kind: true, unit: true, reorderLevel: true, avgCost: true } }),
    prisma.stockItem.count({ where }),
    prisma.stockStore.findMany({ where: { companyId: c.companyId, archivedAt: null }, orderBy: { name: "asc" }, take: 500, select: { id: true, name: true } }),
    prisma.stockLevel.groupBy({ by: ["itemId"], where: { companyId: c.companyId }, _sum: { qty: true } }),
    prisma.stockItem.findMany({ where: { companyId: c.companyId, archivedAt: null, reorderLevel: { not: null } }, select: { id: true, name: true, reorderLevel: true, unit: true } }),
  ]);
  const totals = new Map(sums.map((s) => [s.itemId, s._sum.qty ?? 0]));
  const low = lowStock(withLevels, totals);
  const value = items.reduce((a, i) => a + (totals.get(i.id) ?? 0) * i.avgCost, 0);
  const all = await prisma.stockItem.count({ where: { companyId: c.companyId, archivedAt: null } });
  const pages = Math.max(1, Math.ceil(total / PAGE));

  return (
    <div className="max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-700 text-ink">Stock</h1>
        <div className="flex flex-wrap gap-2 text-sm">{[["Reorder", "reorder"], ["Restock", "restock"], ["Tools", "tools"], ["Labels", "labels"], ["Usage", "usage"], ["Stores", "stores"]].map(([l, h]) => <Link key={h} className="rounded-xl border border-line px-4 py-2 text-ink" href={`/dashboard/stock/${h}`}>{l}</Link>)}{c.manager && <Link className="rounded-xl border border-line px-4 py-2 text-ink" href="/dashboard/stock/import">Import</Link>}<a className="rounded-xl border border-line px-4 py-2 text-ink" href="/api/stock/export">Export</a></div>
      </div>
      <div className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-3">
        {[["Items", Number.isFinite(c.access.maxItems) ? `${all} of ${limitText(c.access.maxItems)}` : String(all)], ["Stores", Number.isFinite(c.access.maxStores) ? `${storeList.length} of ${limitText(c.access.maxStores)}` : String(storeList.length)], ["Running low", String(low.length)], ["Value on this page", `£${value.toFixed(2)}`]].map(([k, v]) => <div key={k} className="rounded-2xl border border-line bg-white p-4"><p className="text-xs text-ink/60">{k}</p><p className="mt-1 text-xl text-ink">{v}</p></div>)}
      </div>
      {low.length > 0 && <div className="mt-4 rounded-2xl bg-paper p-4"><p className="text-sm font-medium text-ink">Worth reordering</p><ul className="mt-2 text-sm text-ink/80 space-y-1">{low.slice(0, 8).map((i: any) => <li key={i.id}><Link className="underline" href={`/dashboard/stock/items/${i.id}`}>{i.name}</Link>: {totals.get(i.id) ?? 0} left, reorder at {i.reorderLevel}</li>)}{low.length > 8 && <li>and {low.length - 8} more</li>}</ul></div>}
      <form className="mt-6"><input name="q" defaultValue={q} placeholder="Search by name or code" className="w-full rounded-xl border border-line bg-white px-4 py-3 text-[15px]" aria-label="Search items" /></form>
      <div className="mt-3 rounded-2xl border border-line bg-white divide-y divide-line">
        {items.length === 0 && <p className="p-5 text-sm text-ink/70">{q ? "No items match that search." : "No items yet. Add your first one below, or import a spreadsheet."}</p>}
        {items.map((i) => { const n = totals.get(i.id) ?? 0; return (
          <Link key={i.id} href={`/dashboard/stock/items/${i.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-paper">
            <span className="min-w-0"><span className="block truncate text-ink">{i.name}</span><span className="text-xs text-ink/60">{KIND[i.kind] ?? i.kind}{i.sku ? ` · ${i.sku}` : ""}</span></span>
            <span className="text-right text-ink">{n} <span className="text-xs text-ink/60">{i.unit}</span></span>
          </Link>); })}
      </div>
      {pages > 1 && <div className="mt-3 flex items-center gap-4 text-sm text-ink">{page > 1 && <Link href={`/dashboard/stock?q=${encodeURIComponent(q)}&page=${page - 1}`}>Previous</Link>}<span>Page {page} of {pages}</span>{page < pages && <Link href={`/dashboard/stock?q=${encodeURIComponent(q)}&page=${page + 1}`}>Next</Link>}</div>}
      {c.manager && <details open={all === 0} className="mt-6 rounded-2xl border border-line bg-white p-5"><summary className="cursor-pointer text-ink font-medium">Add an item</summary><div className="mt-4"><QuickAddForm stores={storeList} /></div></details>}
    </div>
  );
}
