import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { stockContext } from "../stock-data";
import { StoreForm } from "@/components/stock/StockForms";
import { archiveStore } from "@/lib/actions/stock";

export const metadata = { title: "Stock stores" };

export default async function StoresPage() {
  const c = await stockContext();
  if (!c.access.on) notFound();
  const [stores, sums] = await Promise.all([
    prisma.stockStore.findMany({ where: { companyId: c.companyId, archivedAt: null }, orderBy: { name: "asc" } }),
    prisma.stockLevel.groupBy({ by: ["storeId"], where: { companyId: c.companyId, qty: { not: 0 } }, _count: { _all: true } }),
  ]);
  const held = new Map(sums.map((s) => [s.storeId, s._count._all]));
  return (
    <div className="max-w-3xl">
      <Link href="/dashboard/stock" className="text-sm text-ink/70">← Stock</Link>
      <h1 className="mt-2 font-display text-3xl font-700 text-ink">Stores</h1>
      <p className="text-ink/70">Warehouses, vans and sites that hold stock.</p>
      <div className="mt-4 rounded-2xl border border-line bg-white divide-y divide-line">
        {stores.length === 0 && <p className="p-5 text-sm text-ink/70">No stores yet. Add one to start recording stock.</p>}
        {stores.map((s) => <div key={s.id} className="flex items-center justify-between px-4 py-3 text-ink"><span>{s.name} <span className="text-xs text-ink/60">· {s.kind} · {held.get(s.id) ?? 0} items held</span></span>{c.manager && !(held.get(s.id) ?? 0) && <form action={archiveStore}><input type="hidden" name="id" value={s.id} /><button className="text-sm text-ink/60 underline">Remove</button></form>}</div>)}
      </div>
      {c.manager && <div className="mt-5 rounded-2xl border border-line bg-white p-5"><StoreForm /></div>}
    </div>
  );
}
