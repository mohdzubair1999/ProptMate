"use client";

import Link from "next/link";
import { schemeSignals } from "@/lib/licensing/advanced";
import { useState, useTransition } from "react";
import { quickLicenceCheck, type QuickCheck } from "@/lib/actions/licensing";
import { COUNTRY_OPTIONS } from "@/lib/licensing/countries";
import { registerSearchUrl, schemesSearchUrl } from "@/lib/registerLinks";
import { answerFirmness } from "@/lib/licensing/present";
import ApplyGuide from "@/components/licensing/ApplyGuide";
import { primaryApplyType } from "@/lib/licensing/apply";
import { LICENCE_LABELS, LICENCE_TYPES } from "@/lib/licensing/rules";
import AreaCard from "@/components/licensing/AreaCard";
import EpcCard from "@/components/licensing/EpcCard";
import LicenceNeeds from "@/components/licensing/LicenceNeeds";
import AddressFinder from "@/components/AddressFinder";

// Type any address, see what licence it is likely to need. A look-up only: nothing is saved unless the person chooses to save the property.
export default function QuickCheckPanel() {
  const [address, setAddress] = useState("");
  const [postcode, setPostcode] = useState("");
  const [country, setCountry] = useState("GB-ENG");
  const [occ, setOcc] = useState(""), [hh, setHh] = useState(""), [storeys, setStoreys] = useState("");
  const [shared, setShared] = useState(false), [converted, setConverted] = useState(false);
  const [addl, setAddl] = useState(false), [sel, setSel] = useState(false);
  const [more, setMore] = useState(false);
  const [res, setRes] = useState<QuickCheck | null>(null);
  const [err, setErr] = useState("");
  const [asked, setAsked] = useState("");
  const [pending, start] = useTransition();
  const go = (over?: { address: string; postcode: string }) => start(async () => {
    setErr("");
    const a = over?.address ?? address, pc = over?.postcode ?? postcode;
    const r = await quickLicenceCheck({ address: a, postcode: pc, country, occupants: occ, households: hh, shared, storeys, converted, additionalScheme: addl, selectiveScheme: sel });
    if (r.error || !r.result) { setErr(r.error ?? "Nothing came back."); setRes(null); return; }
    setRes(r.result);
    setAsked(a.trim());
  });
  const saveHref = `/dashboard/properties/new?${new URLSearchParams({ address, postcode: res?.lookup.postcode ?? postcode, country: res?.lookup.country ?? country }).toString()}`;
  const input = "mt-1 w-full border border-line rounded-lg px-3 py-2.5 text-sm bg-white";
  return (
    <section className="mt-8 bg-white border border-line rounded-2xl p-6 sm:p-7" data-testid="quick-check">
      <h2 className="font-display font-600 text-lg text-ink">Check any address</h2>
      <p className="text-sm text-slate mt-1">See which licence a property is likely to need. This is a look-up only: nothing is saved.</p>
      <div className="mt-4"><AddressFinder onPick={(p) => { setAddress(p.address ? `${p.address}${p.town ? ", " + p.town : ""}` : ""); setPostcode(p.postcode); if (p.address) go({ address: `${p.address}${p.town ? ", " + p.town : ""}`, postcode: p.postcode }); }} /></div>
      <p className="text-xs text-slate mt-3">Or type the full address yourself:</p>
      <form onSubmit={(e) => { e.preventDefault(); go(); }} className="mt-2 space-y-3">
        <div className="grid gap-3 md:grid-cols-[2fr_1fr_1fr]">
          <div><label className="text-sm text-slate" htmlFor="qc-address">Address</label><input id="qc-address" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="12 Baker Street, London" className={input} /></div>
          <div><label className="text-sm text-slate" htmlFor="qc-pc">Postcode</label><input id="qc-pc" value={postcode} onChange={(e) => setPostcode(e.target.value)} placeholder="NW1 6XE" className={input} /></div>
          <div><label className="text-sm text-slate" htmlFor="qc-country">Country</label><select id="qc-country" value={country} onChange={(e) => setCountry(e.target.value)} className={input}>{COUNTRY_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></div>
        </div>
        <button type="button" onClick={() => setMore(!more)} className="text-sm text-signal hover:underline" aria-expanded={more}>{more ? "Hide" : "Add"} who lives there for a firmer answer (optional)</button>
        {more && (
          <div className="grid gap-3 sm:grid-cols-4 items-end">
            <div><label className="text-sm text-slate" htmlFor="qc-occ">People</label><input id="qc-occ" inputMode="numeric" value={occ} onChange={(e) => setOcc(e.target.value)} className={input} /></div>
            <div><label className="text-sm text-slate" htmlFor="qc-hh">Households</label><input id="qc-hh" inputMode="numeric" value={hh} onChange={(e) => setHh(e.target.value)} className={input} /></div>
            <div><label className="text-sm text-slate" htmlFor="qc-st">Storeys</label><input id="qc-st" inputMode="numeric" value={storeys} onChange={(e) => setStoreys(e.target.value)} className={input} /></div>
            <div className="space-y-1.5 text-sm text-ink">
              <label className="flex items-center gap-2"><input type="checkbox" checked={shared} onChange={(e) => setShared(e.target.checked)} />Shared kitchen or bathroom</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={converted} onChange={(e) => setConverted(e.target.checked)} />Converted block of flats</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={addl} onChange={(e) => setAddl(e.target.checked)} />Council additional scheme covers it</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={sel} onChange={(e) => setSel(e.target.checked)} />Council selective scheme covers it</label>
            </div>
          </div>
        )}
        <button type="submit" disabled={pending || address.trim().length < 3} className="bg-signal text-white px-6 py-2.5 rounded-full text-sm font-medium disabled:opacity-50 hover:opacity-90 transition-opacity" data-testid="quick-check-button">{pending ? "Looking..." : "Look up"}</button>
      </form>
      {err && <p className="text-sm text-rose-700 mt-3" role="alert">{err}</p>}
      {res && <Result res={res} firm={answerFirmness({ occupants: occ, households: hh, storeys, shared, converted, scheme: addl || sel })} saveHref={saveHref} address={asked || address} />}
    </section>
  );
}

function Tile({ label, value, sub, testid }: { label: string; value: string; sub?: string; testid?: string }) {
  return (
    <div className="rounded-xl border border-line bg-white p-4" data-testid={testid}>
      <p className="text-xs text-slate">{label}</p>
      <p className="text-ink font-display font-600 text-base mt-1 break-words">{value}</p>
      {sub && <p className="text-xs text-slate mt-0.5">{sub}</p>}
    </div>
  );
}

// The result of a look-up, laid out as a short property report: the address and key facts, the licence verdict, the energy rating, the register, then next steps.
function Result({ res, firm, saveHref, address }: { res: QuickCheck; firm: { level: 0 | 1 | 2 | 3; label: string }; saveHref: string; address: string }) {
  const lk = res.lookup;
  const sale = lk.sales[0];
  const issues = lk.sources.filter((s) => !s.ok);
  const applyType = primaryApplyType(res.needs.map((n) => ({ type: LICENCE_TYPES.find((t) => LICENCE_LABELS[t] === n.label) ?? n.label, level: n.level })), res.nation);
  const nothingFound = !lk.localAuthority && !lk.epc && !sale;
  return (
    <div className="mt-6 border-t border-line pt-6 space-y-5" role="status" data-testid="quick-check-result">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="min-w-0">
          <p className="text-xs uppercase tracking-wide text-slate">Address report</p>
          <p className="font-display font-600 text-xl text-ink mt-0.5 break-words">{address}{lk.postcode ? `, ${lk.postcode}` : ""}</p>
        </div>
        <div className="text-right" data-testid="firmness">
          <p className="text-xs text-slate">How firm this answer is</p>
          <div className="flex gap-1 mt-1.5 justify-end" aria-hidden>{[1, 2, 3].map((i) => <span key={i} className={`h-1.5 w-8 rounded-full ${i <= firm.level ? "bg-signal" : "bg-line"}`} />)}</div>
          <p className="text-xs text-ink mt-1">{firm.label}</p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-4">
        <Tile label="Local council" value={lk.localAuthority ?? "Not found"} sub={lk.localAuthority ? undefined : "Add a postcode"} testid="tile-council" />
        <Tile label="Ward" value={lk.area?.ward ?? "Not found"} sub={lk.area?.constituency ?? undefined} testid="tile-ward" />
        <Tile label="Energy rating" value={lk.epc?.rating ? `Band ${String(lk.epc.rating).trim().toUpperCase()}` : "None found"} sub={lk.epc?.floorAreaM2 ? `${lk.epc.floorAreaM2} m² floor area` : undefined} testid="tile-epc" />
        <Tile label="Last sold" value={sale ? `£${sale.price.toLocaleString("en-GB")}` : "No sale found"} sub={sale ? String(sale.date).slice(0, 4) : undefined} testid="tile-sale" />
      </div>
      {nothingFound && <p className="text-sm text-slate">No public details were found for this address, but the licence guide below still applies.</p>}

      <LicenceNeeds needs={res.needs} />

      {schemeSignals(res.reports).map((t, i) => <p key={i} className="text-sm text-sky-900 bg-sky-50 border border-sky-200 rounded-lg px-3 py-2" data-testid="scheme-signal">{t}</p>)}

      {lk.register ? (
        <div className="rounded-xl border border-verified/25 bg-verified/10 p-4" data-testid="register-found">
          <p className="text-sm font-medium text-ink">Found on the council's licence register</p>
          <dl className="mt-2 grid grid-cols-2 sm:grid-cols-3 gap-3 text-sm">
            {lk.register.number && <div><dt className="text-xs text-slate">Licence number</dt><dd className="text-ink font-medium">{lk.register.number}</dd></div>}
            {lk.register.expiry && <div><dt className="text-xs text-slate">Ends</dt><dd className="text-ink font-medium">{lk.register.expiry}</dd></div>}
          </dl>
        </div>
      ) : (
        <p className="text-sm text-slate rounded-xl border border-line bg-paper p-4" data-testid="licence-held-unknown">Licence held: not known yet. Which licence a property already holds only comes from the council's own public register. Add {lk.localAuthority ? `${lk.localAuthority}'s` : "the council's"} register under Settings, Licence registers (many councils publish it as a PDF or spreadsheet) and it will show here.</p>
      )}

      {lk.epc && <EpcCard epc={lk.epc} />}

      <AreaCard area={lk.area} notices={res.notices} council={lk.localAuthority} />

      {applyType && <ApplyGuide council={lk.localAuthority} code={lk.localAuthorityCode} type={applyType} label={LICENCE_LABELS[applyType as keyof typeof LICENCE_LABELS] ?? applyType} nation={res.nation} />}

      {lk.localAuthority && (
        <div className="rounded-xl border border-line bg-white p-4 text-sm text-slate">
          <p className="font-medium text-ink">Next steps</p>
          <ol className="mt-2 space-y-1.5 list-decimal list-inside">
            <li>Open <span className="text-ink">{lk.localAuthority}</span>'s page for <a href={schemesSearchUrl(lk.localAuthority)} target="_blank" rel="noopener noreferrer" className="text-signal hover:underline" data-testid="schemes-link">its additional and selective licensing schemes</a>.</li>
            <li>Search <a href={registerSearchUrl(lk.localAuthority)} target="_blank" rel="noopener noreferrer" className="text-signal hover:underline" data-testid="register-link">its public register</a> to see whether a licence is already held.</li>
            <li>If a scheme covers this address, tick it under "who lives there" above and look up again.</li>
          </ol>
        </div>
      )}

      <p className="text-xs text-slate">Guidance only. The council has the final say, and it can have schemes this look-up cannot see.{issues.length ? ` ${issues.map((s) => `${s.name}: ${s.note ?? "unavailable"}`).join(" · ")}` : ""}</p>
      <Link href={saveHref} className="inline-block bg-ink text-white px-5 py-2.5 rounded-full text-sm font-medium hover:opacity-90 transition-opacity" data-testid="quick-check-save">Save as a property</Link>
    </div>
  );
}
