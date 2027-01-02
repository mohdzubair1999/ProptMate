"use client";
import { useActionState } from "react";
import { saveRegisterInfo } from "@/lib/actions/licensing";
import { COUNCIL_TAX_BANDS } from "@/lib/licensing/landlordRegister";

const inp = "mt-1 w-full border border-line rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-signal min-h-[44px]";
export default function RegisterAndTaxForm({ propertyId, registeredAt, reference, band, showRegister, canEdit }: { propertyId: string; registeredAt: string | null; reference: string | null; band: string | null; showRegister: boolean; canEdit: boolean }) {
  const [state, action, pending] = useActionState(saveRegisterInfo, undefined);
  return (
    <form action={action} className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-4 items-end" data-testid="register-tax-form">
      <input type="hidden" name="propertyId" value={propertyId} />
      <fieldset disabled={!canEdit} className="contents">
        {showRegister && <>
          <div><label className="text-sm text-slate">Date you registered it</label><input name="prsRegisteredAt" type="date" defaultValue={registeredAt ?? ""} className={inp} /></div>
          <div><label className="text-sm text-slate">Registration reference</label><input name="prsReference" maxLength={60} defaultValue={reference ?? ""} className={inp} /></div>
        </>}
        <div><label className="text-sm text-slate">Council tax band</label>
          <select name="councilTaxBand" defaultValue={band ?? ""} className={inp}><option value="">Not noted</option>{COUNCIL_TAX_BANDS.map((b) => <option key={b} value={b}>Band {b}</option>)}</select></div>
        <div className="sm:col-span-3 flex items-center gap-3">
          <button disabled={pending || !canEdit} className="bg-ink text-white px-4 py-2 rounded-full text-sm font-medium hover:opacity-90 disabled:opacity-60 min-h-[44px]">{pending ? "Saving…" : "Save"}</button>
          {state?.saved && <span className="text-sm text-emerald-700" role="status">Saved.</span>}
          {state?.error && <span className="text-sm text-rose-700" role="alert">{state.error}</span>}
        </div>
      </fieldset>
    </form>
  );
}
