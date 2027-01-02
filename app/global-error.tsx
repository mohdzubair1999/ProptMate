"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";
import { isStaleAppError, mayReload } from "@/lib/resumeGuard";

// The last safety net, for a failure so early that nothing else could draw. A stale page reloads itself; otherwise one calm sentence and a button.
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    const stale = isStaleAppError(error);
    if (!stale) Sentry.captureException(error);
    if (stale) {
      let last: number | null = null;
      try { const v = sessionStorage.getItem("proptmate:lastAutoReload"); last = v ? Number(v) : null; } catch { /* ignore */ }
      if (mayReload(last, Date.now())) {
        try { sessionStorage.setItem("proptmate:lastAutoReload", String(Date.now())); } catch { /* ignore */ }
        window.location.reload();
      }
    }
  }, [error]);

  return (
    <html>
      <body style={{ fontFamily: "system-ui, sans-serif", display: "flex", minHeight: "100vh", alignItems: "center", justifyContent: "center", margin: 0, background: "#FBF8F4", color: "#25344A" }}>
        <div role="alert" style={{ maxWidth: 380, textAlign: "center", padding: 24 }}>
          <h1 style={{ fontSize: 20, margin: 0 }}>Let's try that again</h1>
          <p style={{ color: "#6B6A63" }}>Something stopped loading, most likely after the phone was asleep. Your work is safe.</p>
          <button onClick={() => window.location.reload()} style={{ marginTop: 12, padding: "10px 18px", borderRadius: 8, border: 0, background: "#D96B44", color: "#fff", fontSize: 16 }}>Reload the page</button>
        </div>
      </body>
    </html>
  );
}
