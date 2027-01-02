"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { lookupMissing } from "@/lib/actions/licensing";

// "Look up all": fills in council, ward and energy rating for every property that has not been looked up yet.
export default function LookupAllButton({ missing, failed = 0 }: { missing: number; failed?: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [left, setLeft] = useState(missing);
  const [msg, setMsg] = useState<string | null>(null);
  if (missing === 0 && failed === 0 && !msg) return null;
  async function run(retry = false) {
    setBusy(true); setMsg(null);
    const before = new Date().toISOString();
    let total = 0, guard = 0, remaining = retry ? Math.max(missing, failed) : missing;
    try {
      while (remaining > 0 && guard++ < 60) {
        const r = await lookupMissing(retry ? before : undefined);
        if (r.error) { setMsg(r.error); break; }
        total += r.done; remaining = r.done === 0 ? 0 : r.remaining; setLeft(remaining);
      }
      if (!msg) setMsg(`Looked up ${total} propert${total === 1 ? "y" : "ies"}.`);
    } catch { setMsg("That stopped part way. Press the button again to carry on."); }
    setBusy(false); router.refresh();
  }
  return (
    <div className="flex items-center gap-3 flex-wrap bg-paper border border-line rounded-xl px-5 py-3 mt-4" data-testid="lookup-all">
      <p className="text-sm text-slate flex-1 min-w-[14rem]">{left === 0 && failed > 0 && !msg ? `${failed} propert${failed === 1 ? "y" : "ies"} could not be matched. Each row says why: usually the postcode is missing or wrong.` : left > 0 ? `${left} propert${left === 1 ? "y has" : "ies have"} not been looked up yet, so the council, ward and energy rating are blank.` : msg}</p>
      {left > 0 && <button type="button" onClick={() => run(false)} disabled={busy} className="bg-signal text-white px-4 py-2 rounded-full text-sm font-medium hover:opacity-90 disabled:opacity-60 min-h-[44px]" data-testid="lookup-all-btn">{busy ? `Looking up… ${left} left` : "Look up all"}</button>}
      {left === 0 && failed > 0 && <button type="button" onClick={() => run(true)} disabled={busy} className="border border-line text-ink px-4 py-2 rounded-full text-sm font-medium hover:bg-paper disabled:opacity-60 min-h-[44px]" data-testid="lookup-retry-btn">{busy ? "Trying again…" : `Try the ${failed} not found again`}</button>}
      {left > 0 && msg && <p className="text-xs text-slate w-full">{msg}</p>}
    </div>
  );
}
