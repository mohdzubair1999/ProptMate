import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { stockContext } from "../stock-data";
import { ToolOutForm } from "@/components/stock/StockForms";
import { returnTool } from "@/lib/actions/stock";

export const metadata = { title: "Tool board" };

export default async function ToolsPage() {
  const c = await stockContext();
  if (!c.access.on) notFound();
  const [loans, tools, stores, people] = await Promise.all([
    prisma.stockLoan.findMany({ where: { companyId: c.companyId, returnedAt: null }, orderBy: { outAt: "asc" }, take: 500, include: { item: { select: { name: true } } } }),
    prisma.stockItem.findMany({ where: { companyId: c.companyId, archivedAt: null, kind: "tool" }, orderBy: { name: "asc" }, take: 2000, select: { id: true, name: true } }),
    prisma.stockStore.findMany({ where: { companyId: c.companyId, archivedAt: null }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.user.findMany({ where: { companyId: c.companyId, role: { not: "CLIENT" } }, take: 200, orderBy: { email: "asc" }, select: { id: true, email: true } }),
  ]);
  const now = new Date();
  return (
    <div className="max-w-4xl">
      <Link href="/dashboard/stock" className="text-sm text-ink/70">← Stock</Link>
      <h1 className="mt-2 font-display text-3xl font-700 text-ink">Tool board</h1>
      <p className="text-ink/70">Who has which tool right now, and when it is due back. Tools are items of type Tool.</p>
      <section className="mt-5 rounded-2xl border border-line bg-white p-5">
        <h2 className="font-display text-lg font-700 text-ink">Out now</h2>
        {loans.length === 0 ? <p className="mt-2 text-sm text-ink/70">Everything is in.</p> : <ul className="mt-2 divide-y divide-line text-sm">{loans.map((l) => { const late = !!l.dueAt && l.dueAt < now; return (
          <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-ink">
            <span><span className="font-medium">{l.item.name}</span>{l.qty !== 1 ? ` × ${l.qty}` : ""} · {l.borrowerEmail ?? "a team member"}{l.note ? ` · ${l.note}` : ""}<br /><span className={late ? "text-amber-800" : "text-ink/60"}>Out since {l.outAt.toLocaleDateString("en-GB")}{l.dueAt ? `, due ${l.dueAt.toLocaleDateString("en-GB")}${late ? " (past due)" : ""}` : ""}</span></span>
            <form action={returnTool}><input type="hidden" name="id" value={l.id} /><button className="rounded-xl border border-line px-4 py-2 text-ink">Mark returned</button></form>
          </li>); })}</ul>}
      </section>
      {tools.length > 0 && stores.length > 0 ? <section className="mt-5 rounded-2xl border border-line bg-white p-5"><h2 className="font-display text-lg font-700 text-ink">Check a tool out</h2><div className="mt-3"><ToolOutForm tools={tools} stores={stores} people={people.map((p) => ({ id: p.id, name: p.email }))} /></div></section> : <p className="mt-5 rounded-2xl bg-paper p-5 text-ink">Add a store, and an item of type Tool, to start checking tools out.</p>}
    </div>
  );
}
