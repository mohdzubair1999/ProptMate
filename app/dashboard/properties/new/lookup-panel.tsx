"use client";

import { useState, useTransition } from "react";
import { lookupAddress } from "@/lib/actions/licensing";
import type { Lookup } from "@/lib/propertyLookup";
import { COUNTRY_OPTIONS } from "@/lib/licensing/countries";

// Type the address, press the button, and the details that are publicly known fill in. Everything stays editable, and nothing is saved until
// the person saves the property.
export default function LookupPanel({ address, postcode, country, setCountry, onFound }: { address: string; postcode: string; country: string; setCountry: (c: string) => void; onFound: (l: Lookup) => void }) {
  const [res, setRes] = useState<Lookup | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const run = () => start(async () => {
    setErr(null);
    const r = await lookupAddress(address, postcode, country);
    if (r.error || !r.data) { setErr(r.error ?? "Nothing came back. You can still fill the details in by hand."); return; }
    setRes(r.data); onFound(r.data);
  });
  return (
    <div className="bg-white border border-line rounded-xl p-4 space-y-3" data-testid="lookup-panel">
      <div className="flex items-end gap-3 flex-wrap">
        <div className="flex-1 min-w-[10rem]"><label className="text-sm text-slate">Country</label>
          <select value={country} onChange={(e) => setCountry(e.target.value)} className="mt-1 w-full border border-line rounded-lg px-3 py-2 text-sm">{COUNTRY_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></div>
        <button type="button" onClick={run} disabled={pending || address.trim().length < 3} className="border border-signal text-signal px-4 py-2 rounded-full text-sm font-medium disabled:opacity-50" data-testid="lookup-button">{pending ? "Looking..." : "Look up this address"}</button>
      </div>
      <p className="text-xs text-slate">Fills in the council, energy rating and more from public records. Add a postcode for the best result. You can change anything it fills in.</p>
      {err && <p className="text-sm text-rose-700" role="alert">{err}</p>}
      {res && (
        <div className="text-sm text-ink space-y-1" role="status" data-testid="lookup-result">
          {res.localAuthority && <p>Council: <span className="font-medium">{res.localAuthority}</span></p>}
          {res.epc?.rating && <p>Energy rating: <span className="font-medium">{res.epc.rating}</span>{res.epc.floorAreaM2 ? `, ${res.epc.floorAreaM2} m²` : ""}</p>}
          {res.sales[0] && <p>Last sold: <span className="font-medium">£{res.sales[0].price.toLocaleString("en-GB")}</span> in {res.sales[0].date.slice(0, 4)}</p>}
          {res.register && <p>Found on the council's licence register{res.register.number ? `: ${res.register.number}` : ""}.</p>}
          <p className="text-xs text-slate">{res.sources.filter((s) => !s.ok || s.note).map((s) => `${s.name}: ${s.note ?? "unavailable"}`).join(" · ") || "All sources answered."}</p>
        </div>
      )}
      <input type="hidden" name="country" value={country} />
      <input type="hidden" name="localAuthority" value={res?.localAuthority ?? ""} />
      <input type="hidden" name="localAuthorityCode" value={res?.localAuthorityCode ?? ""} />
      <input type="hidden" name="lookupData" value={res ? JSON.stringify({ epc: res.epc, sales: res.sales.slice(0, 10), register: res.register, sources: res.sources }) : ""} />
    </div>
  );
}
