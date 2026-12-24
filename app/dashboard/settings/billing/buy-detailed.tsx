"use client";

import { useState } from "react";
import { buyDetailedPack } from "@/lib/actions/detailedAnalysis";

export default function BuyDetailed({ size }: { size: number }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  return (
    <div className="mt-3">
      <button type="button" disabled={busy} data-testid="buy-detailed" onClick={async () => { setBusy(true); setErr(""); const r = await buyDetailedPack().catch(() => ({ error: "Could not start the payment. Please try again." } as { url?: string; error?: string })); if (r.url) window.location.href = r.url; else { setErr(r.error || "Could not start the payment."); setBusy(false); } }} className="bg-signal text-white px-5 py-2 rounded-full text-sm font-medium hover:opacity-90 transition-opacity disabled:opacity-60">
        {busy ? "Opening payment…" : `Buy ${size} more detailed analyses`}
      </button>
      {err && <p className="text-xs text-red-600 mt-2" role="alert">{err}</p>}
    </div>
  );
}
