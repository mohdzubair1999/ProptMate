import Link from "next/link";
import { getSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { deleteLicencePlan } from "@/lib/actions/licencePlans";
import { KIND_LABELS, STATUS_LABELS } from "@/lib/licensing/upcoming";
import LicensingTabs from "@/components/licensing/LicensingTabs";
import SchemeForm from "./form";

export const metadata = { title: "Licensing schemes" };

export default async function SchemesPage() {
  const u = (await getSession())?.user as any;
  const ok = (u?.role === "ADMIN" || u?.role === "MANAGER") && !!u?.companyId;
  const list = ok ? await prisma.councilLicencePlan.findMany({ where: { companyId: u.companyId }, orderBy: [{ councilName: "asc" }, { startDate: "asc" }], take: 100 }) : [];
  return (
    <main className="max-w-2xl">
      <h1 className="font-display font-700 text-2xl text-ink">Compliance</h1>
      <LicensingTabs active="schemes" canManage={ok} />
      <h2 className="font-display font-600 text-xl text-ink mt-6">Licensing schemes</h2>
      <p className="text-sm text-slate mt-1">There is no national list of licensing schemes, so you note the ones you hear about from a council's own page. Add a scheme that is proposed, approved or already in force, with the wards it covers. Any property in that council or ward then shows a short notice, including schemes that have not started yet, so a licence can be applied for in good time. Only your company sees what you add.</p>
      {!ok ? <p className="text-sm text-slate mt-4">Only an Admin or Manager can manage schemes.</p> : (
        <div className="mt-5 space-y-5">
          <SchemeForm />
          <ul className="space-y-2" data-testid="scheme-list">
            {list.length === 0 && <li className="text-sm text-slate">No schemes added yet.</li>}
            {list.map((r) => (
              <li key={r.id} className="bg-white border border-line rounded-xl p-4 flex items-center gap-3">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-ink">{r.councilName} · {KIND_LABELS[r.kind] ?? r.kind}</p>
                  <p className="text-xs text-slate">{STATUS_LABELS[r.status] ?? r.status}{r.startDate ? ` · starts ${r.startDate.toLocaleDateString("en-GB", { timeZone: "UTC" })}` : ""}{r.endDate ? ` · ends ${r.endDate.toLocaleDateString("en-GB", { timeZone: "UTC" })}` : ""} · {r.wards ? r.wards : "whole council"}</p>
                </div>
                <form action={deleteLicencePlan}><input type="hidden" name="id" value={r.id} /><button className="text-sm text-rose-700 hover:underline">Remove</button></form>
              </li>
            ))}
          </ul>
        </div>
      )}
    </main>
  );
}
