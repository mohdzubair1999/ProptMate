"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";
import { isStaleAppError, mayReload } from "@/lib/resumeGuard";

// One calm screen for any page that fails to draw, so a failure is never a white screen. Used for the whole app and, separately, inside the
// dashboard (so the menu stays and only the page itself is replaced). A page that went stale loads itself again; anything else is reported.
export default function ErrorPanel({ error, reset, where }: { error: Error & { digest?: string }; reset: () => void; where: string }) {
  const stale = isStaleAppError(error);
  useEffect(() => {
    if (!stale) Sentry.captureException(error, { tags: { boundary: where } });
    if (stale) {
      let last: number | null = null;
      try { const v = sessionStorage.getItem("proptmate:lastAutoReload"); last = v ? Number(v) : null; } catch { /* ignore */ }
      if (mayReload(last, Date.now())) {
        try { sessionStorage.setItem("proptmate:lastAutoReload", String(Date.now())); } catch { /* ignore */ }
        window.location.reload();
      }
    }
  }, [error, stale, where]);
  return (
    <div className="min-h-[60vh] flex items-center justify-center p-6" role="alert" data-testid="route-error">
      <div className="max-w-md text-center">
        <h1 className="font-display font-600 text-xl text-ink">Let's try that again</h1>
        <p className="text-slate mt-2">Something stopped loading. Your work is safe.</p>
        <div className="mt-5 flex gap-3 justify-center">
          <button onClick={() => reset()} className="px-4 py-2 rounded-lg bg-signal text-white">Try again</button>
          <button onClick={() => window.location.reload()} className="px-4 py-2 rounded-lg border border-line text-ink">Reload the page</button>
        </div>
      </div>
    </div>
  );
}
