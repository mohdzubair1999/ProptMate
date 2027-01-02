// "Save my day for offline": pure helpers. The page itself does the fetching (components/SaveDayOffline.tsx); the service worker (public/sw.js)
// keeps whatever those requests return.

const decode = (s: string) => s.replace(/&amp;/g, "&").replace(/&#x2F;/gi, "/").replace(/&quot;/g, '"');

// The image addresses a page's HTML refers to, as absolute https/same-site URLs, de-duplicated, at most `max`. Anything that is not an
// ordinary web address (data: pictures, javascript:, blob:) is skipped.
export function extractImageUrls(html: string, origin: string, max = 40): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const m of html.matchAll(/<img\b[^>]*?\ssrc=(["'])(.*?)\1/gi)) {
    let u: URL;
    try { u = new URL(decode(m[2]), origin); } catch { continue; }
    if (u.protocol !== "https:" && u.protocol !== "http:") continue;
    const href = u.toString();
    if (seen.has(href)) continue;
    seen.add(href);
    out.push(href);
    if (out.length >= max) break;
  }
  return out;
}

// only real inspection ids go into a URL
export function inspectionPath(id: string): string | null {
  return /^[a-z0-9]{10,40}$/i.test(id) ? `/dashboard/inspections/${id}` : null;
}
