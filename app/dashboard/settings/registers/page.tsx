import Link from "next/link";
import { getSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { deleteRegister, refreshRegister } from "@/lib/actions/licenceRegisters";
import LicensingTabs from "@/components/licensing/LicensingTabs";
import RegisterForm from "./form";
import CheckButton from "./check-button";

export const metadata = { title: "Licence registers" };
// reading a PDF with the AI can take longer than an ordinary page
export const maxDuration = 60;

export default async function RegistersPage() {
  const u = (await getSession())?.user as any;
  const ok = (u?.role === "ADMIN" || u?.role === "MANAGER") && !!u?.companyId;
  const list = ok ? await prisma.licenceRegister.findMany({ where: { companyId: u.companyId }, select: { id: true, name: true, councilCode: true, sourceUrl: true, rowCount: true, updatedAt: true }, orderBy: { name: "asc" }, take: 25 }) : [];
  return (
    <main className="max-w-2xl">
      <h1 className="font-display font-700 text-2xl text-ink">Compliance</h1>
      <LicensingTabs active="registers" canManage={ok} />
      <h2 className="font-display font-600 text-xl text-ink mt-6">Licence registers</h2>
      <p className="text-sm text-slate mt-1">Many councils publish a list of licensed properties as a CSV, Excel or PDF file. Add the ones you use and ProptMate checks each address against them when you look it up. Find them by searching your council's name with "HMO register", or on <a className="text-signal hover:underline" href="https://www.data.gov.uk/search?q=hmo+register" target="_blank" rel="noreferrer">data.gov.uk</a>. Spreadsheets need saving as CSV first. This works for any country.</p>
      {!ok ? <p className="text-sm text-slate mt-4">Only an Admin or Manager can manage registers.</p> : (
        <div className="mt-5 space-y-5">
          <CheckButton />
          <RegisterForm />
          <ul className="space-y-2" data-testid="register-list">
            {list.length === 0 && <li className="text-sm text-slate">No registers added yet.</li>}
            {list.map((r) => (
              <li key={r.id} className="bg-white border border-line rounded-xl p-4 flex items-center gap-3">
                <div className="flex-1 min-w-0"><p className="text-sm font-medium text-ink">{r.name}</p><p className="text-xs text-slate">{r.rowCount.toLocaleString("en-GB")} entries{r.councilCode ? ` · ${r.councilCode}` : " · every property"} · updated {r.updatedAt.toLocaleDateString("en-GB")}</p></div>
                {r.sourceUrl && <form action={refreshRegister}><input type="hidden" name="id" value={r.id} /><button className="text-sm text-signal hover:underline">Refresh</button></form>}
                <form action={deleteRegister}><input type="hidden" name="id" value={r.id} /><button className="text-sm text-rose-700 hover:underline">Remove</button></form>
              </li>
            ))}
          </ul>
        </div>
      )}
    </main>
  );
}
