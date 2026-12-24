"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { lookupMissing } from "@/lib/actions/licensing";

// "Look up all": fills in council, ward and energy rating for every property that has not been looked up yet.
export default function LookupAllButton({ missing }: { missing: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [left, setLeft] = useState(missing);
  const [msg, setMsg] = useState<string | null>(null);
  if (missing === 0 && !msg) return null;
  async function run() {
    setBusy(true); setMsg(null);
    let total = 0, guard = 0, remaining = missing;
    try {
      while (remaining > 0 && guard++ < 60) {
        const r = await lookupMissing();
        if (r.error) { setMsg(r.error); break; }
        total += r.done; remaining = r.done === 0 ? 0 : r.remaining; setLeft(remaining);
      }
      if (!msg) setMsg(`Looked up ${total} propert${total === 1 ? "y" : "ies"}.`);
    } catch { setMsg("That stopped part way. Press the button again to carry on."); }
    setBusy(false); router.refresh();
  }
  return (
    <div className="flex items-center gap-3 flex-wrap bg-white border border-line rounded-2xl px-5 py-3.5 mt-6" data-testid="lookup-all">
      <p className="text-sm text-slate flex-1 min-w-[14rem]">{left > 0 ? `${left} propert${left === 1 ? "y has" : "ies have"} not been looked up yet, so the council, ward and energy rating are blank.` : msg}</p>
      {left > 0 && <button type="button" onClick={run} disabled={busy} className="bg-signal text-white px-4 py-2 rounded-full text-sm font-medium hover:opacity-90 disabled:opacity-60 min-h-[44px]" data-testid="lookup-all-btn">{busy ? `Looking up… ${left} left` : "Look up all"}</button>}
      {left > 0 && msg && <p className="text-xs text-slate w-full">{msg}</p>}
    </div>
  );
}
