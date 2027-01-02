import Link from "next/link";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { prisma } from "@/lib/prisma";
import { stockContext } from "../stock-data";

export const metadata = { title: "Stock labels" };
const PER = 24;

// Sticker sheet: one QR code per item. Scanning it with a phone camera opens the item, ready to record a movement.
export default async function LabelsPage({ searchParams }: { searchParams: Promise<{ page?: string; q?: string }> }) {
  const c = await stockContext();
  if (!c.access.on) notFound();
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 60);
  const page = Math.max(1, Math.min(1000, parseInt(sp.page ?? "1", 10) || 1));
  const where = { companyId: c.companyId, archivedAt: null, ...(q ? { name: { contains: q, mode: "insensitive" as const } } : {}) };
  const [items, total] = await Promise.all([
    prisma.stockItem.findMany({ where, orderBy: { name: "asc" }, skip: (page - 1) * PER, take: PER, select: { id: true, name: true, sku: true } }),
    prisma.stockItem.count({ where }),
  ]);
  const base = (process.env.NEXT_PUBLIC_APP_URL || "").replace(/\/$/, "");
  const labels = await Promise.all(items.map(async (i) => ({ ...i, svg: await QRCode.toString(`${base}/dashboard/stock/items/${i.id}`, { type: "svg", margin: 0, errorCorrectionLevel: "M" }) })));
  const pages = Math.max(1, Math.ceil(total / PER));
  return (
    <div className="max-w-5xl">
      <div className="print:hidden">
        <Link href="/dashboard/stock" className="text-sm text-ink/70">← Stock</Link>
        <h1 className="mt-2 font-display text-3xl font-700 text-ink">Labels</h1>
        <p className="text-ink/70">Print this page on sticker paper and stick one on each shelf, box or tool. A phone camera opens the item straight away. Signed-in team members only.</p>
        <form className="mt-3 flex gap-2"><input name="q" defaultValue={q} placeholder="Filter by name" className="flex-1 rounded-xl border border-line bg-white px-4 py-2.5" aria-label="Filter items" /><button className="rounded-xl bg-signal px-5 py-2.5 text-white">Filter</button></form>
        <p className="mt-3 text-sm text-ink/70">Page {page} of {pages} · <span>use your browser's Print (Ctrl+P or Cmd+P)</span>{page > 1 && <> · <Link className="underline" href={`/dashboard/stock/labels?q=${encodeURIComponent(q)}&page=${page - 1}`}>Previous</Link></>}{page < pages && <> · <Link className="underline" href={`/dashboard/stock/labels?q=${encodeURIComponent(q)}&page=${page + 1}`}>Next</Link></>}</p>
      </div>
      {labels.length === 0 && <p className="mt-5 rounded-2xl bg-paper p-5 text-ink">No items to label yet.</p>}
      <div className="mt-5 grid grid-cols-2 sm:grid-cols-3 gap-2 print:grid-cols-3 print:gap-1">
        {labels.map((l) => (
          <div key={l.id} className="break-inside-avoid flex items-center gap-3 rounded-lg border border-line bg-white p-3">
            <div className="h-20 w-20 shrink-0" dangerouslySetInnerHTML={{ __html: l.svg }} />
            <div className="min-w-0"><p className="text-sm font-medium text-ink leading-tight break-words">{l.name}</p>{l.sku && <p className="mt-1 text-xs text-ink/60">{l.sku}</p>}</div>
          </div>))}
      </div>
    </div>
  );
}
