import Link from "next/link";
import { notFound } from "next/navigation";
import { stockContext } from "../stock-data";
import { ImportForm } from "@/components/stock/StockForms";
import { IMPORT_TEMPLATE, MAX_IMPORT_ROWS } from "@/lib/stock/importCsv";

export const metadata = { title: "Import stock" };

export default async function ImportPage() {
  const c = await stockContext();
  if (!c.access.on || !c.manager) notFound();
  return (
    <div className="max-w-3xl">
      <Link href="/dashboard/stock" className="text-sm text-ink/70">← Stock</Link>
      <h1 className="mt-2 font-display text-3xl font-700 text-ink">Import from a spreadsheet</h1>
      <p className="text-ink/70">Save your sheet as CSV. One row per item, up to {MAX_IMPORT_ROWS} rows at a time. A quantity with a store name becomes opening stock. Items that already exist are matched by code or name and not duplicated.</p>
      <pre className="mt-4 overflow-x-auto rounded-2xl bg-paper p-4 text-xs text-ink">{IMPORT_TEMPLATE}</pre>
      <div className="mt-4 rounded-2xl border border-line bg-white p-5"><ImportForm /></div>
    </div>
  );
}
