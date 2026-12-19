"use client";

import { useState, useTransition } from "react";
import { checkLookups, type CheckLine } from "@/lib/actions/licenceRegisters";

// Tries each outside service once with a well-known address, so nobody has to wonder whether the address lookup is set up.
export default function CheckButton() {
  const [lines, setLines] = useState<CheckLine[] | null>(null);
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  return (
    <div className="bg-white border border-line rounded-xl p-5" data-testid="lookup-check">
      <p className="text-sm font-medium text-ink">Check the address lookup</p>
      <p className="text-sm text-slate mt-1">Tries each service once with a public address (10 Downing Street) and tells you which ones are answering. Nothing is saved.</p>
      <button type="button" disabled={pending} onClick={() => start(async () => { setErr(""); const r = await checkLookups(); if ("error" in r) { setErr(r.error); setLines(null); } else setLines(r.lines); })} className="mt-3 bg-signal text-white px-4 py-2 rounded-full text-sm font-medium disabled:opacity-60">{pending ? "Checking..." : "Check now"}</button>
      {err && <p className="text-sm text-rose-700 mt-2" role="alert">{err}</p>}
      {lines && (
        <ul className="mt-3 space-y-1.5" role="status">
          {lines.map((l) => (
            <li key={l.name} className="text-sm flex gap-2"><span aria-hidden className={l.ok && !/not recognised|could not be read|not accepted|not set up/.test(l.note) ? "text-verified" : "text-amber-700"}>●</span><span className="text-ink">{l.name}</span><span className="text-slate">· {l.note}</span></li>
          ))}
        </ul>
      )}
    </div>
  );
}
