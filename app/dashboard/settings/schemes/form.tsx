"use client";

import { useActionState } from "react";
import { saveLicencePlan } from "@/lib/actions/licencePlans";

const inp = "mt-1 w-full border border-line rounded-lg px-3 py-2 text-sm";
export default function SchemeForm() {
  const [state, action, pending] = useActionState(saveLicencePlan, undefined);
  return (
    <form action={action} className="bg-white border border-line rounded-xl p-5 space-y-3" data-testid="scheme-form">
      <div><label htmlFor="sc-council" className="text-sm text-slate">Council</label><input id="sc-council" name="councilName" required maxLength={120} placeholder="e.g. Watford" className={inp} /></div>
      <div className="grid sm:grid-cols-2 gap-3">
        <div><label htmlFor="sc-kind" className="text-sm text-slate">Kind of scheme</label><select id="sc-kind" name="kind" className={inp} defaultValue="selective"><option value="selective">Selective licensing</option><option value="additional">Additional HMO licensing</option><option value="mandatory">Mandatory licensing</option><option value="other">Other</option></select></div>
        <div><label htmlFor="sc-status" className="text-sm text-slate">Where it is up to</label><select id="sc-status" name="status" className={inp} defaultValue="proposed"><option value="proposed">Proposed</option><option value="consulting">Out for consultation</option><option value="approved">Approved, not started</option><option value="in_force">In force</option></select></div>
      </div>
      <div><label htmlFor="sc-wards" className="text-sm text-slate">Wards covered (leave empty if the whole council)</label><textarea id="sc-wards" name="wards" rows={2} maxLength={2000} placeholder="Callowland, Central, Holywell" className={inp} /></div>
      <div className="grid sm:grid-cols-2 gap-3">
        <div><label htmlFor="sc-start" className="text-sm text-slate">Starts (if known)</label><input id="sc-start" name="startDate" type="date" className={inp} /></div>
        <div><label htmlFor="sc-end" className="text-sm text-slate">Ends (if known)</label><input id="sc-end" name="endDate" type="date" className={inp} /></div>
      </div>
      <div><label htmlFor="sc-url" className="text-sm text-slate">Council page about it (optional)</label><input id="sc-url" name="url" type="url" placeholder="https://" className={inp} /></div>
      <div><label htmlFor="sc-note" className="text-sm text-slate">Note (optional)</label><input id="sc-note" name="note" maxLength={300} className={inp} /></div>
      <button disabled={pending} className="bg-signal text-white px-4 py-2 rounded-full text-sm font-medium disabled:opacity-60">{pending ? "Saving..." : "Add scheme"}</button>
      {state?.error && <p className="text-sm text-rose-700" role="alert">{state.error}</p>}
      {state?.saved && <p className="text-sm text-verified" role="status">Added. It will show on any property in that council or ward.</p>}
    </form>
  );
}
