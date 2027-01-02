import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { stockContext } from "../../stock-data";
import { ItemForm, MoveForm, ParForm } from "@/components/stock/StockForms";
import { archiveItem } from "@/lib/actions/stock";

export const metadata = { title: "Stock item" };
const LABEL: Record<string, string> = { receive: "Received", issue: "Used", fit: "Fitted", return: "Returned", adjust: "Adjusted", count: "Counted", transfer_out: "Moved out", transfer_in: "Moved in" };

export default async function ItemPage({ params }: { params: Promise<{ id: string }> }) {
  const c = await stockContext();
  if (!c.access.on) notFound();
  const { id } = await params;
  const item = await prisma.stockItem.findFirst({ where: { id, companyId: c.companyId } });
  if (!item) notFound();
  const [stores, levels, moves, props] = await Promise.all([
    prisma.stockStore.findMany({ where: { companyId: c.companyId, archivedAt: null }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.stockLevel.findMany({ where: { companyId: c.companyId, itemId: id }, select: { storeId: true, qty: true } }),
    prisma.stockMovement.findMany({ where: { companyId: c.companyId, itemId: id }, orderBy: { createdAt: "desc" }, take: 50 }),
    prisma.property.findMany({ where: { companyId: c.companyId }, orderBy: { address: "asc" }, take: 500, select: { id: true, address: true, city: true, postcode: true, landlordName: true } }),
  ]);
  const pars = new Map((await prisma.stockPar.findMany({ where: { companyId: c.companyId, itemId: id }, select: { storeId: true, par: true } })).map((x) => [x.storeId, x.par]));
  const at = new Map(levels.map((l) => [l.storeId, l.qty]));
  const total = levels.reduce((a, l) => a + l.qty, 0);
  const names = new Map((await prisma.stockStore.findMany({ where: { companyId: c.companyId }, select: { id: true, name: true } })).map((s) => [s.id, s.name]));
  return (
    <div className="max-w-4xl">
      <Link href="/dashboard/stock" className="text-sm text-ink/70">← Stock</Link>
      <h1 className="mt-2 font-display text-3xl font-700 text-ink">{item.name}</h1>
      <p className="text-ink/70">{total} {item.unit} in total{item.reorderLevel != null ? ` · reorder at ${item.reorderLevel}` : ""}{item.archivedAt ? " · archived" : ""}</p>
      <div className="mt-5 grid gap-5 md:grid-cols-2">
        <section className="rounded-2xl border border-line bg-white p-5">
          <h2 className="font-display text-lg font-700 text-ink">Where it is</h2>
          {stores.length === 0 ? <p className="mt-2 text-sm text-ink/70">Add a store first, on the Stores page.</p> : <ul className="mt-2 divide-y divide-line">{stores.map((s) => <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-ink"><span>{s.name}</span><span className="flex items-center gap-3"><span>{at.get(s.id) ?? 0}</span>{c.manager ? <span className="flex items-center gap-1 text-xs text-ink/60">par <ParForm itemId={item.id} storeId={s.id} par={pars.get(s.id) ?? 0} /></span> : pars.get(s.id) ? <span className="text-xs text-ink/60">par {pars.get(s.id)}</span> : null}</span></li>)}</ul>}
        </section>
        {!item.archivedAt && stores.length > 0 && <section className="rounded-2xl border border-line bg-white p-5"><h2 className="font-display text-lg font-700 text-ink">Record a movement</h2><div className="mt-3"><MoveForm itemId={item.id} stores={stores} properties={props} manager={c.manager} /></div></section>}
      </div>
      <section className="mt-5 rounded-2xl border border-line bg-white p-5">
        <h2 className="font-display text-lg font-700 text-ink">History</h2>
        {moves.length === 0 ? <p className="mt-2 text-sm text-ink/70">Nothing recorded yet.</p> : <ul className="mt-2 divide-y divide-line text-sm">{moves.map((m) => <li key={m.id} className="flex flex-wrap justify-between gap-2 py-2 text-ink"><span>{LABEL[m.kind] ?? m.kind} {m.qty > 0 ? "+" : ""}{m.qty} · {names.get(m.storeId) ?? "store"}{m.reason ? ` · ${m.reason}` : ""}</span><span className="text-ink/60">{m.byEmail ?? ""} · {m.createdAt.toLocaleDateString("en-GB")}</span></li>)}</ul>}
      </section>
      {c.manager && <details className="mt-5 rounded-2xl border border-line bg-white p-5"><summary className="cursor-pointer text-ink font-medium">Edit item</summary><div className="mt-4"><ItemForm item={item} /></div>{!item.archivedAt && <form action={archiveItem} className="mt-4"><input type="hidden" name="id" value={item.id} /><button className="text-sm text-red-700 underline">Archive this item</button></form>}</details>}
    </div>
  );
}
