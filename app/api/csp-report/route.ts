import { NextResponse } from "next/server";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";

// Receives the browser's reports of what the content security policy would block. They are only written to the log (Vercel, Logs, search
// "csp-violation"), cut short and cleaned, and never stored or trusted. Always answers 204 so a page is never held up.
const clean = (v: unknown) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, 200) : "");

export async function POST(req: Request) {
  try {
    const ok = await checkRateLimit(`csp:${getClientIp(req)}`, 30, 1).catch(() => ({ allowed: true }));
    if (!ok.allowed) return new NextResponse(null, { status: 204 });
    const text = (await req.text()).slice(0, 8000);
    const j = JSON.parse(text);
    const r = j?.["csp-report"] ?? (Array.isArray(j) ? j[0]?.body : j?.body) ?? {};
    console.warn("csp-violation", JSON.stringify({
      directive: clean(r["violated-directive"] ?? r.effectiveDirective),
      blocked: clean(r["blocked-uri"] ?? r.blockedURL),
      page: clean(r["document-uri"] ?? r.documentURL).split("?")[0],
    }));
  } catch { /* a malformed report is ignored */ }
  return new NextResponse(null, { status: 204 });
}
