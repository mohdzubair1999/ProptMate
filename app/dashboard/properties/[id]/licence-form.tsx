"use client";

import { useActionState } from "react";
import { saveLicence } from "@/lib/actions/licensing";
import { COUNTRY_OPTIONS } from "@/lib/licensing/countries";
import { LICENCE_LABELS, LICENCE_TYPES } from "@/lib/licensing/rules";

const inp = "mt-1 w-full border border-line rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-signal";
const iso = (d: string | null) => d ?? "";
export type LicenceInitial = { country: string | null; occupants: number | null; households: number | null; sharedFacilities: boolean; storeys: number | null; convertedBuilding: boolean; councilAdditionalScheme: boolean; councilSelectiveScheme: boolean; licenceType: string | null; licenceNumber: string | null; licenceAuthority: string | null; licenceStart: string | null; licenceExpiry: string | null; licenceMaxOccupants: number | null; licenceConditions: string | null; licenceApplicationDate: string | null; licenceApplicationRef: string | null };

export default function LicenceForm({ propertyId, v, canEdit }: { propertyId: string; v: LicenceInitial; canEdit: boolean }) {
  const [state, action, pending] = useActionState(saveLicence, undefined);
  return (
    <form action={action} className="space-y-5" data-testid="licence-form">
      <input type="hidden" name="propertyId" value={propertyId} />
      <fieldset disabled={!canEdit} className="space-y-4">
        <h4 className="font-display font-600 text-ink text-sm">About the property</h4>
        <div className="grid grid-cols-2 gap-4">
          <div className="col-span-2"><label className="text-sm text-slate">Country</label>
            <select name="country" defaultValue={v.country ?? "GB-ENG"} className={inp}>{COUNTRY_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></div>
          <div><label className="text-sm text-slate">People living there</label><input name="occupants" type="number" min="0" defaultValue={v.occupants ?? ""} className={inp} /></div>
          <div><label className="text-sm text-slate">Separate households</label><input name="households" type="number" min="1" defaultValue={v.households ?? ""} className={inp} /></div>
          <div><label className="text-sm text-slate">Storeys</label><input name="storeys" type="number" min="1" defaultValue={v.storeys ?? ""} className={inp} /></div>
        </div>
        <label className="flex items-center gap-2 text-sm text-ink"><input type="checkbox" name="sharedFacilities" defaultChecked={v.sharedFacilities} /> They share a kitchen, bathroom or toilet</label>
        <label className="flex items-center gap-2 text-sm text-ink"><input type="checkbox" name="convertedBuilding" defaultChecked={v.convertedBuilding} /> Flats in a building converted before 1991 (section 257)</label>
        <label className="flex items-center gap-2 text-sm text-ink"><input type="checkbox" name="councilAdditionalScheme" defaultChecked={v.councilAdditionalScheme} /> The council runs an additional licensing scheme covering this address</label>
        <label className="flex items-center gap-2 text-sm text-ink"><input type="checkbox" name="councilSelectiveScheme" defaultChecked={v.councilSelectiveScheme} /> The council runs a selective licensing scheme covering this address</label>
        <h4 className="font-display font-600 text-ink text-sm pt-2">The licence it holds</h4>
        <div className="grid grid-cols-2 gap-4">
          <div className="col-span-2"><label className="text-sm text-slate">Type</label>
            <select name="licenceType" defaultValue={v.licenceType ?? ""} className={inp}><option value="">None recorded</option>{LICENCE_TYPES.map((t) => <option key={t} value={t}>{LICENCE_LABELS[t]}</option>)}</select></div>
          <div><label className="text-sm text-slate">Licence number</label><input name="licenceNumber" maxLength={60} defaultValue={v.licenceNumber ?? ""} className={inp} /></div>
          <div><label className="text-sm text-slate">Issued by (council)</label><input name="licenceAuthority" maxLength={120} defaultValue={v.licenceAuthority ?? ""} className={inp} /></div>
          <div><label className="text-sm text-slate">Starts</label><input name="licenceStart" type="date" defaultValue={iso(v.licenceStart)} className={inp} /></div>
          <div><label className="text-sm text-slate">Ends</label><input name="licenceExpiry" type="date" defaultValue={iso(v.licenceExpiry)} className={inp} /></div>
          <div><label className="text-sm text-slate">Most people allowed</label><input name="licenceMaxOccupants" type="number" min="1" defaultValue={v.licenceMaxOccupants ?? ""} className={inp} /></div>
          <div className="col-span-2"><label className="text-sm text-slate">Conditions (optional)</label><textarea name="licenceConditions" rows={2} maxLength={1000} defaultValue={v.licenceConditions ?? ""} className={inp} /></div>
        </div>
        <h4 className="font-display font-600 text-ink text-sm pt-2">Applied but not licensed yet?</h4>
        <p className="text-xs text-slate -mt-2">If you have sent an application to the council, record it here. It calms the "check needed" alert while you wait, and we will nudge you to chase it after 12 weeks.</p>
        <div className="grid grid-cols-2 gap-4">
          <div><label className="text-sm text-slate">Date sent</label><input name="licenceApplicationDate" type="date" defaultValue={iso(v.licenceApplicationDate)} className={inp} /></div>
          <div><label className="text-sm text-slate">Council reference (optional)</label><input name="licenceApplicationRef" maxLength={60} defaultValue={v.licenceApplicationRef ?? ""} className={inp} /></div>
        </div>
      </fieldset>
      {canEdit && <button disabled={pending} className="bg-signal text-white px-5 py-2 rounded-full text-sm font-medium disabled:opacity-60">{pending ? "Saving..." : "Save licensing details"}</button>}
      {state?.error && <p className="text-sm text-rose-700" role="alert">{state.error}</p>}
      {state?.saved && <p className="text-sm text-verified" role="status" data-testid="licence-saved">Saved.</p>}
    </form>
  );
}
