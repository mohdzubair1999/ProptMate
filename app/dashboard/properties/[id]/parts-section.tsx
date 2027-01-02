import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { partsByProperty, money } from "@/lib/stock/reports";

// Parts fitted to this property from Stock. Shows nothing when there are none, so companies without Stock never see it.
export default async function PartsSection({ propertyId, companyId }: { propertyId: string; companyId: string }) {
  const moves = await prisma.stockMovement.findMany({ where: { companyId, propertyId, kind: { in: ["fit", "return"] } }, orderBy: { createdAt: "desc" }, take: 100, include: { item: { select: { name: true, unit: true } } } });
  if (moves.length === 0) return null;
  const total = partsByProperty(moves).get(propertyId)?.cost ?? 0;
  return (
    <section className="mt-6 rounded-2xl border border-line bg-white p-5">
      <h2 className="font-display text-lg font-700 text-ink">Parts fitted</h2>
      <p className="text-sm text-ink/70">From Stock, at average cost. Total {money(total)}.</p>
      <ul className="mt-2 divide-y divide-line text-sm">{moves.slice(0, 20).map((m) => <li key={m.id} className="flex justify-between gap-3 py-2 text-ink"><Link className="underline" href={`/dashboard/stock/items/${m.itemId}`}>{m.item.name}</Link><span>{m.kind === "fit" ? "fitted" : "returned"} {Math.abs(m.qty)} {m.item.unit} · {m.createdAt.toLocaleDateString("en-GB")}</span></li>)}</ul>
    </section>
  );
}
