import { COUNTRY_OPTIONS } from "./countries";

// The lookup result travels from the Add property form as hidden fields. They come from the browser, so they are checked again here:
// the country must be one we know, the council text is cut short, and the saved snapshot must be valid JSON of a sensible size.
export function parseLookupFields(fd: FormData): { country: string | null; localAuthority: string | null; localAuthorityCode: string | null; lookupData: string | null; lookupAt: Date | null; licenceNumber?: string | null; licenceStart?: Date | null; licenceExpiry?: Date | null; licenceMaxOccupants?: number | null; licenceSource?: string } {
  const c = String(fd.get("country") || "").trim();
  const country = COUNTRY_OPTIONS.some((o) => o.value === c) ? c : null;
  const clean = (v: FormDataEntryValue | null, n: number) => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, n) || null;
  const code = clean(fd.get("localAuthorityCode"), 12);
  let data: string | null = null;
  const raw = String(fd.get("lookupData") || "");
  if (raw && raw.length <= 20000) {
    try { const o = JSON.parse(raw); if (o && typeof o === "object" && !Array.isArray(o)) data = JSON.stringify({ epc: o.epc ?? null, sales: Array.isArray(o.sales) ? o.sales.slice(0, 10) : [], register: o.register ?? null, sources: Array.isArray(o.sources) ? o.sources.slice(0, 10) : [] }); } catch { data = null; }
  }
  const reg = data ? JSON.parse(data).register : null;
  const isoDate = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? new Date(v) : null);
  const fill = reg && typeof reg === "object" && isoDate(reg.expiryIso) ? { licenceNumber: clean(reg.number, 60), licenceStart: isoDate(reg.startIso), licenceExpiry: isoDate(reg.expiryIso), licenceMaxOccupants: Number.isInteger(reg.maxOccupants) && reg.maxOccupants > 0 && reg.maxOccupants < 500 ? reg.maxOccupants : null, licenceSource: "register" } : {};
  return { ...fill, country, localAuthority: clean(fd.get("localAuthority"), 120), localAuthorityCode: code && /^[A-Z]\d{8}$/.test(code) ? code : null, lookupData: data, lookupAt: data ? new Date() : null } as const;
}
