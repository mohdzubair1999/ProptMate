import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { isUnlimited } from "@/lib/detailedCredits";
import { stockAccess } from "@/lib/stock/plans";

const cell = (v: unknown) => { let s = String(v ?? ""); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };

export async function GET() {
  const session = await getSession();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const u = session.user as any;
  if (!u.companyId || u.role === "CLIENT") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const co = await prisma.company.findUnique({ where: { id: u.companyId }, select: { subscriptionStatus: true, stockPlan: true, stockStatus: true } });
  if (!stockAccess({ plan: co?.stockPlan, status: co?.stockStatus, unlimited: isUnlimited(u.email, co?.subscriptionStatus) }).on) return NextResponse.json({ error: "Stock is not switched on" }, { status: 403 });
  const [items, levels, stores] = await Promise.all([
    prisma.stockItem.findMany({ where: { companyId: u.companyId, archivedAt: null }, orderBy: { name: "asc" }, take: 20000 }),
    prisma.stockLevel.findMany({ where: { companyId: u.companyId }, take: 100000 }),
    prisma.stockStore.findMany({ where: { companyId: u.companyId }, select: { id: true, name: true } }),
  ]);
  const sn = new Map(stores.map((s) => [s.id, s.name]));
  const by = new Map<string, { store: string; qty: number }[]>();
  for (const l of levels) { if (l.qty === 0) continue; const a = by.get(l.itemId) ?? []; a.push({ store: sn.get(l.storeId) ?? "", qty: l.qty }); by.set(l.itemId, a); }
  const lines = ["Name,SKU,Kind,Unit,Reorder level,Unit cost,Supplier,Store,Quantity"];
  for (const i of items) {
    const rows = by.get(i.id) ?? [{ store: "", qty: 0 }];
    for (const r of rows) lines.push([i.name, i.sku, i.kind, i.unit, i.reorderLevel, i.avgCost ? i.avgCost.toFixed(2) : "", i.supplier, r.store, r.qty].map(cell).join(","));
  }
  return new NextResponse(lines.join("\n") + "\n", { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="stock.csv"', "Cache-Control": "no-store" } });
}
