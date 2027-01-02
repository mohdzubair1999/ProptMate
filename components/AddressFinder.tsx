"use client";

import { useEffect, useRef, useState } from "react";
import { findAddresses, type FinderAnswer } from "@/lib/actions/licensing";
import type { Candidate } from "@/lib/addressFinder";

export type Picked = { address: string; postcode: string; town: string | null; candidate: Candidate | null };

// A search box that works the way people expect: type a postcode and every address on it is listed; type part of an address and places are suggested;
// keep typing after a postcode ("HP2 4AA 14") to narrow the list. Each home shows its licence and energy rating where they are known.
export default function AddressFinder({ onPick, autoFocus = false }: { onPick: (p: Picked) => void; autoFocus?: boolean }) {
  const [q, setQ] = useState("");
  const [ans, setAns] = useState<FinderAnswer | null>(null);
  const [busy, setBusy] = useState(false);
  const [licensedOnly, setLicensedOnly] = useState(false);
  const seq = useRef(0);

  useEffect(() => {
    const text = q.trim();
    if (text.length < 3) { setAns(null); setBusy(false); return; }
    const mine = ++seq.current;
    setBusy(true);
    const t = setTimeout(async () => {
      try {
        const r = await findAddresses(text);
        if (mine === seq.current) setAns(r);
      } catch {
        if (mine === seq.current) setAns({ error: "The search could not be reached. You can still type the address by hand." });
      } finally {
        if (mine === seq.current) setBusy(false);
      }
    }, 450);
    return () => clearTimeout(t);
  }, [q]);

  const list = (ans?.candidates ?? []).filter((c) => !licensedOnly || c.licence);
  const todayIso = new Date().toISOString().slice(0, 10);
  return (
    <div className="space-y-2" data-testid="address-finder">
      <label className="text-sm text-slate" htmlFor="af-q">Find by postcode or address</label>
      <input id="af-q" value={q} onChange={(e) => setQ(e.target.value)} autoFocus={autoFocus} autoComplete="off" onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }} placeholder="HP2 4AA, or 14 High Street Hemel" className="w-full border border-line rounded-lg px-3 py-2.5 text-sm bg-white" aria-controls="af-results" />
      <div id="af-results" aria-live="polite">
        {busy && <p className="text-xs text-slate">Searching…</p>}
        {ans?.error && <p className="text-sm text-rose-700" role="alert">{ans.error}</p>}
        {ans?.note && !ans.places?.length && <p className="text-xs text-slate">{ans.note}</p>}

        {ans?.places && ans.places.length > 0 && (
          <ul className="border border-line rounded-lg divide-y divide-line bg-white max-h-64 overflow-auto" data-testid="af-places">
            {ans.places.map((p) => (
              <li key={p.label}>
                <button type="button" className="w-full text-left px-3 py-2 text-sm hover:bg-paper" onClick={() => (p.postcode ? setQ(p.postcode) : onPick({ address: p.label, postcode: "", town: null, candidate: null }))}>
                  {p.label}
                  {p.postcode && <span className="text-xs text-slate"> · show every address on {p.postcode}</span>}
                </button>
              </li>
            ))}
          </ul>
        )}

        {ans?.postcode && (
          <div className="space-y-2" data-testid="af-candidates">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <p className="text-sm text-ink" data-testid="af-summary">
                <span className="font-medium">{ans.total ?? 0} {ans.total === 1 ? "address" : "addresses"}</span> on {ans.postcode}
                {typeof ans.licensed === "number" && ans.licensed > 0 ? <span className="text-slate"> · {ans.licensed} on your licence registers</span> : null}
              </p>
              {(ans.licensed ?? 0) > 0 && (
                <label className="text-xs text-slate flex items-center gap-1.5"><input type="checkbox" checked={licensedOnly} onChange={(e) => setLicensedOnly(e.target.checked)} />Licensed only</label>
              )}
            </div>
            {list.length > 0 ? (
              <ul className="border border-line rounded-lg divide-y divide-line bg-white max-h-80 overflow-auto">
                {list.map((c) => {
                  const expired = c.licence?.expiryIso ? c.licence.expiryIso < todayIso : false;
                  return (
                    <li key={`${c.line}|${c.postcode}`}>
                      <button type="button" className="w-full text-left px-3 py-2 hover:bg-paper flex items-start justify-between gap-3" onClick={() => onPick({ address: c.line, postcode: c.postcode, town: c.town, candidate: c })} data-testid="af-row">
                        <span className="text-sm text-ink">{c.line}</span>
                        <span className="flex gap-1.5 flex-wrap justify-end shrink-0">
                          {c.licence && <span className={`text-[11px] rounded-full px-2 py-0.5 border whitespace-nowrap ${expired ? "border-amber-300 bg-amber-50 text-amber-800" : "border-green-300 bg-green-50 text-green-800"}`}>{expired ? "Licence ended" : "Licensed"}{c.licence.number ? ` · ${c.licence.number}` : ""}{c.licence.expiryIso ? ` · to ${c.licence.expiryIso.split("-").reverse().join("/")}` : ""}</span>}
                          {c.epcRating && <span className="text-[11px] rounded-full px-2 py-0.5 border border-line text-slate whitespace-nowrap">EPC {c.epcRating}</span>}
                          {c.propertyId && <span className="text-[11px] rounded-full px-2 py-0.5 border border-signal text-signal whitespace-nowrap">Saved</span>}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-sm text-slate">{(ans.total ?? 0) > 0 ? "Nothing matches that. Clear what you typed after the postcode to see them all." : "No addresses were listed for this postcode."}</p>
            )}
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <button type="button" className="text-xs text-signal hover:underline" onClick={() => onPick({ address: "", postcode: ans.postcode ?? "", town: null, candidate: null })}>My address isn't listed: use the postcode and type it</button>
            </div>
            {!ans.complete && <p className="text-xs text-slate">This list is built from energy certificates, sold prices and your own licence registers, so a home that has none of these may be missing.</p>}
            {ans.sources && ans.sources.some((s) => !s.ok || s.note) && <p className="text-xs text-slate">{ans.sources.filter((s) => !s.ok || s.note).map((s) => `${s.name}: ${s.note ?? "unavailable"}`).join(" · ")}</p>}
          </div>
        )}
      </div>
    </div>
  );
}
