// Error reporting is loaded AFTER the page has settled, not during it: the reporting library is large, and loading it first slows the first thing a visitor
// sees and does. Anything that goes wrong before it has loaded is still caught by the browser's own handlers below and sent once it is ready.
type SentryModule = typeof import("@sentry/nextjs");
let sentry: SentryModule | null = null;
const early: unknown[] = [];

function remember(e: ErrorEvent | PromiseRejectionEvent) { if (early.length < 10) early.push("error" in e ? e.error : (e as PromiseRejectionEvent).reason); }

if (typeof window !== "undefined") {
  window.addEventListener("error", remember);
  window.addEventListener("unhandledrejection", remember);
  const start = () => {
    import("@sentry/nextjs").then((S) => {
      S.init({
        dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
        // sampled down in production to keep event volume within the plan's monthly quota; everything in development
        tracesSampleRate: process.env.NODE_ENV === "development" ? 1.0 : 0.1,
      });
      sentry = S;
      window.removeEventListener("error", remember);
      window.removeEventListener("unhandledrejection", remember);
      for (const e of early.splice(0)) S.captureException(e);
    }).catch(() => { /* reporting is best effort and must never break the page */ });
  };
  // Reporting starts on the first touch, key or scroll, or after 8 seconds, whichever comes first: never while the page is still being drawn.
  let started = false;
  const go = () => { if (started) return; started = true; for (const ev of ["pointerdown", "keydown", "scroll", "touchstart"]) window.removeEventListener(ev, go); start(); };
  for (const ev of ["pointerdown", "keydown", "scroll", "touchstart"]) window.addEventListener(ev, go, { once: true, passive: true });
  // Inside the signed-in app (not the public pages) reporting starts straight away: the white-screen safety net reports through it, and it must not miss the first seconds.
  const inApp = location.pathname.startsWith("/dashboard") || location.pathname.startsWith("/portal");
  if (inApp) go();
  else {
    window.addEventListener("load", () => setTimeout(go, 8000), { once: true });
    if (document.readyState === "complete") setTimeout(go, 8000);
  }
}

// Hooks into App Router navigation so route changes show up as their own tracing spans (once reporting has loaded).
export const onRouterTransitionStart: SentryModule["captureRouterTransitionStart"] = (...args) => { sentry?.captureRouterTransitionStart?.(...args); };
