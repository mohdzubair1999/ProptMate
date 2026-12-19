// The content security policy. Three directives are ALWAYS enforced (nothing can frame the app, change its base address or load plug-ins).
// The full policy below is sent in REPORT-ONLY mode by default: browsers do not block anything, they only report what it would have
// blocked to /api/csp-report. After a week of clean reports, set CSP_ENFORCE=1 in Vercel to enforce it with no code change.
// 'unsafe-inline' stays on scripts and styles because Next.js writes inline scripts and styles; a nonce-based policy would make every page
// render per request, which is not worth it here. Even so, this policy blocks scripts from other sites, injected frames, plug-ins and data leaving to unknown hosts.

export const ALWAYS_ENFORCED = "frame-ancestors 'self'; base-uri 'self'; object-src 'none'";

export function fullPolicy() {
  return [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' https://js.stripe.com https://*.sentry.io https://va.vercel-scripts.com",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "media-src 'self' blob: https:",
    "font-src 'self' data:",
    "connect-src 'self' https://*.sentry.io https://*.ingest.sentry.io https://*.public.blob.vercel-storage.com https://*.blob.vercel-storage.com https://blob.vercel-storage.com https://vercel.com/api/blob https://api.stripe.com https://vitals.vercel-insights.com",
    "worker-src 'self' blob:",
    "frame-src 'self' https://js.stripe.com https://hooks.stripe.com https://checkout.stripe.com",
    "manifest-src 'self'",
    "frame-ancestors 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "report-uri /api/csp-report",
  ].join("; ");
}

export function cspHeaders(env = process.env) {
  const enforce = env.CSP_ENFORCE === "1";
  const full = fullPolicy();
  return enforce
    ? [{ key: "Content-Security-Policy", value: full }]
    : [
        { key: "Content-Security-Policy", value: ALWAYS_ENFORCED },
        { key: "Content-Security-Policy-Report-Only", value: full },
      ];
}
