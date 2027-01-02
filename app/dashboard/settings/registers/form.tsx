"use client";

import { useActionState } from "react";
import { saveRegister } from "@/lib/actions/licenceRegisters";

const inp = "mt-1 w-full border border-line rounded-lg px-3 py-2 text-sm";
export default function RegisterForm() {
  const [state, action, pending] = useActionState(saveRegister, undefined);
  return (
    <form action={action} className="bg-white border border-line rounded-xl p-5 space-y-3" data-testid="register-form">
      <div><label className="text-sm text-slate">Name</label><input name="name" required maxLength={80} placeholder="e.g. Camden HMO register" className={inp} /></div>
      <div><label className="text-sm text-slate">Council code (optional)</label><input name="councilCode" maxLength={9} placeholder="E09000007" className={inp} /></div>
      <div><label className="text-sm text-slate">Excel, CSV or PDF file</label><input name="file" type="file" accept=".csv,.xlsx,.pdf,application/pdf,text/csv,text/plain,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className={inp} /></div>
      <div><label className="text-sm text-slate">…or the web address of the file, or of the council's register page</label><input name="url" type="url" placeholder="https://" className={inp} /></div>
      <button disabled={pending} className="bg-signal text-white px-4 py-2 rounded-full text-sm font-medium disabled:opacity-60">{pending ? "Adding..." : "Add register"}</button>
      {state?.error && <p className="text-sm text-rose-700" role="alert">{state.error}</p>}
      {state?.saved && <p className="text-sm text-verified" role="status">{state.saved}</p>}
    </form>
  );
}
