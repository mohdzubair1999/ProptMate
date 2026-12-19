"use client";

import { useActionState } from "react";
import { saveSmsSettings } from "@/lib/actions/sms";

export default function SmsForm({ phone, optIn }: { phone: string; optIn: boolean }) {
  const [state, action, pending] = useActionState(saveSmsSettings, undefined);
  return (
    <form action={action} className="bg-white border border-line rounded-xl p-5 space-y-3">
      <label className="block text-sm text-ink" htmlFor="sms-phone">Your mobile number</label>
      <input id="sms-phone" name="phone" defaultValue={phone} inputMode="tel" autoComplete="tel" placeholder="07700 900123" className="w-full border border-line rounded-lg px-3 py-2 text-sm" />
      <label className="flex items-center gap-2 text-sm text-ink"><input type="checkbox" name="optIn" defaultChecked={optIn} /> Text me the evening before a day with inspections, and when a check-out is coming up</label>
      <button disabled={pending} className="bg-signal text-white px-4 py-2 rounded-full text-sm font-medium disabled:opacity-60">{pending ? "Saving..." : "Save"}</button>
      {state?.error && <p className="text-sm text-red-600" role="alert">{state.error}</p>}
      {state?.saved && <p className="text-sm text-green-700" data-testid="sms-saved">Saved.</p>}
    </form>
  );
}
