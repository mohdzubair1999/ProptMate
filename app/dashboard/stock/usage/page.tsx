import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { stockContext } from "../stock-data";
import { partsByProperty, money } from "@/lib/stock/reports";

export const metadata = { title: "Stock usage" };

export default async function UsagePage() {
  const c = await stockContext();
  if (!c.access.on) notFound();
  const since = new Date(); since.setFullYear(since.getFullYear() - 1);
  const [moves, items] = await Promise.all([
    prisma.stockMovement.findMany({ where: { companyId: c.companyId, createdAt: { gte: since }, kind: { in: ["fit", "return", "issue"] } }, take: 50000, select: { propertyId: true, itemId: true, kind: true, qty: true, unitCost: true } }),
    prisma.stockItem.findMany({ where: { companyId: c.companyId }, select: { id: true, name: true, unit: true } }),
  ]);
  const byProp = partsByProperty(moves);
  const props = await prisma.property.findMany({ where: { companyId: c.companyId, id: { in: [...byProp.keys()] } }, select: { id: true, address: true } });
  const rows = props.map((p) => ({ p, ...byProp.get(p.id)! })).sort((a, b) => b.cost - a.cost).slice(0, 100);
  const used = new Map<string, number>();
  for (const m of moves) if (m.kind === "issue" || m.kind === "fit") used.set(m.itemId, (used.get(m.itemId) ?? 0) - m.qty);
  const im = new Map(items.map((i) => [i.id, i]));
  const top = [...used.entries()].filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).slice(0, 15);
  const total = rows.reduce((a, r) => a + r.cost, 0);
  return (
    <div className="max-w-4xl">
      <Link href="/dashboard/stock" className="text-sm text-ink/70">← Stock</Link>
      <h1 className="mt-2 font-display text-3xl font-700 text-ink">Usage, last 12 months</h1>
      <section className="mt-5 rounded-2xl border border-line bg-white p-5">
        <h2 className="font-display text-lg font-700 text-ink">Parts cost by property</h2>
        <p className="text-sm text-ink/70">What was fitted to each property, at the stock's average cost when it was fitted. Total {money(total)}.</p>
        {rows.length === 0 ? <p className="mt-3 text-sm text-ink/70">Nothing has been fitted to a property yet. Use "Fit at a property" on an item.</p> : <ul className="mt-2 divide-y divide-line text-sm">{rows.map((r) => <li key={r.p.id} className="flex justify-between gap-3 py-2 text-ink"><Link className="underline" href={`/dashboard/properties/${r.p.id}`}>{r.p.address}</Link><span>{money(r.cost)} · {r.lines} fit{r.lines === 1 ? "" : "s"}</span></li>)}</ul>}
      </section>
      <section className="mt-5 rounded-2xl border border-line bg-white p-5">
        <h2 className="font-display text-lg font-700 text-ink">Most used items</h2>
        {top.length === 0 ? <p className="mt-3 text-sm text-ink/70">No use recorded yet.</p> : <ul className="mt-2 divide-y divide-line text-sm">{top.map(([id, n]) => <li key={id} className="flex justify-between gap-3 py-2 text-ink"><Link className="underline" href={`/dashboard/stock/items/${id}`}>{im.get(id)?.name ?? "Item"}</Link><span>{Math.round(n * 1000) / 1000} {im.get(id)?.unit}</span></li>)}</ul>}
      </section>
    </div>
  );
}
