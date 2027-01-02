import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { stockContext } from "../stock-data";
import { restockNeeds } from "@/lib/stock/reports";
import { RestockForm } from "@/components/stock/StockForms";

export const metadata = { title: "Restock vans and stores" };

export default async function RestockPage() {
  const c = await stockContext();
  if (!c.access.on) notFound();
  const [stores, pars] = await Promise.all([
    prisma.stockStore.findMany({ where: { companyId: c.companyId, archivedAt: null }, orderBy: { name: "asc" }, select: { id: true, name: true, kind: true } }),
    prisma.stockPar.findMany({ where: { companyId: c.companyId }, take: 20000, select: { itemId: true, storeId: true, par: true } }),
  ]);
  const itemIds = [...new Set(pars.map((p) => p.itemId))];
  const [items, levels] = await Promise.all([
    prisma.stockItem.findMany({ where: { id: { in: itemIds }, companyId: c.companyId, archivedAt: null }, select: { id: true, name: true, sku: true, unit: true, supplier: true } }),
    prisma.stockLevel.findMany({ where: { companyId: c.companyId, itemId: { in: itemIds } }, select: { itemId: true, storeId: true, qty: true } }),
  ]);
  const im = new Map(items.map((i) => [i.id, i]));
  const rows = stores.map((s) => ({ s, needs: restockNeeds(pars.filter((p) => p.storeId === s.id), new Map(levels.filter((l) => l.storeId === s.id).map((l) => [l.itemId, l.qty])), im) })).filter((r) => pars.some((p) => p.storeId === r.s.id));
  return (
    <div className="max-w-4xl">
      <Link href="/dashboard/stock" className="text-sm text-ink/70">← Stock</Link>
      <h1 className="mt-2 font-display text-3xl font-700 text-ink">Restock vans and stores</h1>
      <p className="text-ink/70">Set a par level for an item in a store (on the item page). This list shows what each store is short of, and tops it up from another store in one press.</p>
      {rows.length === 0 && <p className="mt-5 rounded-2xl bg-paper p-5 text-ink">No par levels set yet. Open an item and set one next to a store, for example 10 smoke alarms for Van 1.</p>}
      {rows.map(({ s, needs }) => (
        <section key={s.id} className="mt-5 rounded-2xl border border-line bg-white p-5">
          <h2 className="font-display text-lg font-700 text-ink">{s.name} <span className="text-sm font-normal text-ink/60">· {s.kind}</span></h2>
          {needs.length === 0 ? <p className="mt-2 text-sm text-ink/70">Fully stocked.</p> : <>
            <ul className="mt-2 divide-y divide-line text-sm">{needs.map((n) => <li key={n.itemId} className="flex justify-between gap-3 py-2 text-ink"><Link className="underline" href={`/dashboard/stock/items/${n.itemId}`}>{n.name}</Link><span>has {n.have} of {n.target}, needs {n.need} {n.unit}</span></li>)}</ul>
            <div className="mt-3"><RestockForm storeId={s.id} sources={stores.filter((x) => x.id !== s.id)} /></div></>}
        </section>))}
    </div>
  );
}
