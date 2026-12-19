// Fetching a web address a person typed in. Because the address is chosen by a user, it is checked so it cannot be used to reach anything
// inside our own network: https only, no numeric or local host names, a short timeout, a size cap, and every redirect re-checked.

export function checkPublicUrl(raw: string): URL | null {
  let u: URL;
  try { u = new URL(raw); } catch { return null; }
  if (u.protocol !== "https:" || u.username || u.password || (u.port && u.port !== "443")) return null;
  const h = u.hostname.toLowerCase();
  if (!h.includes(".") || /^\d+(\.\d+)*$/.test(h) || h.includes(":") || h.startsWith("[")) return null; // no IP addresses
  if (/(^|\.)(localhost|local|internal|intranet|lan|home|corp)$/.test(h) || h.endsWith(".arpa")) return null;
  return u;
}

export async function fetchPublicText(raw: string, f: typeof fetch = fetch, maxBytes = 6_000_000): Promise<{ ok: true; text: string; bytes?: Buffer } | { ok: false; error: string }> {
  let u: URL | null = checkPublicUrl(raw);
  if (!u) return { ok: false, error: "Use a normal https:// address of a public web page or file." };
  try {
    for (let hop = 0; hop < 4; hop++) {
      const cur: URL = u;
      const r: Response = await f(cur.toString(), { redirect: "manual", headers: { Accept: "text/csv,text/plain,*/*", "User-Agent": "ProptMate/1.0" }, signal: AbortSignal.timeout(15000) });
      if (r.status >= 300 && r.status < 400) {
        const next: string | null = r.headers.get("location");
        const n: URL | null = next ? checkPublicUrl(new URL(next, cur).toString()) : null;
        if (!n) return { ok: false, error: "The address redirects somewhere that is not allowed." };
        u = n; continue;
      }
      if (!r.ok) return { ok: false, error: `The site answered ${r.status}.` };
      if (Number(r.headers.get("content-length") ?? 0) > maxBytes) return { ok: false, error: "That file is too large (6 MB is the limit)." };
      // read as bytes so an Excel file survives; text is derived from the same bytes
      const bytes = Buffer.from(await r.arrayBuffer());
      if (bytes.length > maxBytes) return { ok: false, error: "That file is too large (6 MB is the limit)." };
      return { ok: true, text: bytes.toString("utf8"), bytes };
    }
    return { ok: false, error: "Too many redirects." };
  } catch { return { ok: false, error: "Could not reach that address." }; }
}
