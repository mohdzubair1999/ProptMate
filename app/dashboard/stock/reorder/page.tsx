import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { stockContext } from "../stock-data";
import { reorderBySupplier, orderText, money } from "@/lib/stock/reports";

export const metadata = { title: "Stock reorder list" };

export default async function ReorderPage() {
  const c = await stockContext();
  if (!c.access.on) notFound();
  const [items, sums] = await Promise.all([
    prisma.stockItem.findMany({ where: { companyId: c.companyId, archivedAt: null, reorderLevel: { not: null } }, take: 5000, select: { id: true, name: true, sku: true, unit: true, supplier: true, reorderLevel: true, avgCost: true } }),
    prisma.stockLevel.groupBy({ by: ["itemId"], where: { companyId: c.companyId }, _sum: { qty: true } }),
  ]);
  const groups = reorderBySupplier(items, new Map(sums.map((s) => [s.itemId, s._sum.qty ?? 0])));
  return (
    <div className="max-w-4xl">
      <Link href="/dashboard/stock" className="text-sm text-ink/70">← Stock</Link>
      <h1 className="mt-2 font-display text-3xl font-700 text-ink">Reorder list</h1>
      <p className="text-ink/70">Everything at or under its reorder level, grouped by supplier. The suggested amount brings each item back up to twice its reorder level.</p>
      {groups.length === 0 && <p className="mt-5 rounded-2xl bg-paper p-5 text-ink">Nothing needs reordering. Set a reorder level on an item to have it appear here.</p>}
      {groups.map((g) => (
        <section key={g.supplier} className="mt-5 rounded-2xl border border-line bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-display text-lg font-700 text-ink">{g.supplier}</h2>
            <a className="text-sm text-signal underline" href={`mailto:?subject=${encodeURIComponent("Order request")}&body=${encodeURIComponent(orderText(g))}`}>Draft an email</a></div>
          <ul className="mt-2 divide-y divide-line text-sm">{g.lines.map((l) => <li key={l.id} className="flex justify-between gap-3 py-2 text-ink"><Link className="underline" href={`/dashboard/stock/items/${l.id}`}>{l.name}</Link><span>{l.have} in stock, buy {l.buy} {l.unit}{l.cost > 0 ? ` (about ${money(l.cost)})` : ""}</span></li>)}</ul>
        </section>))}
    </div>
  );
}
