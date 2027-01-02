"use client";

import { useState } from "react";
import { extractImageUrls, inspectionPath } from "@/lib/offlineDay";

// Opens each of today's inspections once while there is signal, so the service worker keeps a copy of the page and its photos. Then the
// inspector can work in a basement with no signal; their entries are saved on the phone and sent when the signal returns (the sync
// indicator shows them).
export default function SaveDayOffline({ ids }: { ids: string[] }) {
  const [state, setState] = useState<"idle" | "working" | "done" | "failed">("idle");
  const [done, setDone] = useState(0);
  async function run() {
    setState("working"); setDone(0);
    try {
      if (!("serviceWorker" in navigator) || !navigator.serviceWorker.controller) throw new Error("no worker");
      let n = 0;
      for (const id of ids) {
        const path = inspectionPath(id);
        if (!path) continue;
        const res = await fetch(path, { credentials: "same-origin", cache: "no-store" });
        if (!res.ok) throw new Error("page");
        const html = await res.text();
        // loading the pictures as images is what lets the service worker keep them
        await Promise.all(extractImageUrls(html, location.origin).map((src) => new Promise<void>((resolve) => { const im = new Image(); im.onload = im.onerror = () => resolve(); im.src = src; })));
        setDone(++n);
      }
      setState("done");
    } catch { setState("failed"); }
  }
  if (ids.length === 0) return null;
  return (
    <div className="mt-4 bg-white border border-line rounded-xl p-4" data-testid="save-offline">
      <button onClick={run} disabled={state === "working"} className="bg-signal text-white px-4 py-2 rounded-full text-sm font-medium disabled:opacity-60">{state === "working" ? `Saving ${done}/${ids.length}...` : "Save my day for offline"}</button>
      <p className="text-xs text-slate mt-2">Do this while you have signal. The inspections and photos are kept on this phone so you can work with none; what you enter is sent when the signal comes back.</p>
      {state === "done" && <p className="text-sm text-green-700 mt-2" role="status">Saved {ids.length} inspection{ids.length === 1 ? "" : "s"} for offline use.</p>}
      {state === "failed" && <p className="text-sm text-red-600 mt-2" role="alert">Could not save everything. Check your signal and try again. If this keeps happening, reload the page once so offline saving can start.</p>}
    </div>
  );
}
