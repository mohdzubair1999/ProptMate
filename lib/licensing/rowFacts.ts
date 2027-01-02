import { epcValidity } from "./present";

// The small facts shown on each property row of the Licensing page (ward, energy band, certificate end), read from the saved address look-up.
// Anything missing or unreadable is simply left out; this never throws.
export type RowFacts = { ward: string | null; region: string | null; band: string | null; epcEnds: Date | null; epcExpired: boolean; floorArea: number | null; checked: boolean; miss: "no_postcode" | "not_found" | null };
export function rowFacts(lookupData: string | null | undefined, now = new Date()): RowFacts {
  const none: RowFacts = { ward: null, region: null, band: null, epcEnds: null, epcExpired: false, floorArea: null, checked: false, miss: null };
  if (!lookupData) return none;
  try {
    const d = JSON.parse(lookupData);
    const raw = typeof d?.epc?.rating === "string" ? d.epc.rating.trim().toUpperCase() : "";
    const band = /^[A-G]$/.test(raw) ? raw : null;
    const v = d?.epc?.date ? epcValidity(d.epc.date, now) : null;
    const ward = typeof d?.area?.ward === "string" && d.area.ward.trim() ? d.area.ward.trim().slice(0, 80) : null;
    const fa = Number(d?.epc?.floorAreaM2);
    const region = typeof d?.area?.region === "string" && d.area.region.trim() ? d.area.region.trim().slice(0, 40) : null;
    return { ward, region, band, epcEnds: v?.endsOn ?? null, epcExpired: !!v?.expired, floorArea: Number.isFinite(fa) && fa > 0 ? Math.round(fa) : null, checked: true, miss: d?.miss === "no_postcode" || d?.miss === "not_found" ? d.miss : null };
  } catch { return none; }
}
export const BAND_STYLE: Record<string, string> = { A: "bg-emerald-100 text-emerald-900 border-emerald-200", B: "bg-emerald-50 text-emerald-900 border-emerald-200", C: "bg-lime-50 text-lime-900 border-lime-200", D: "bg-yellow-50 text-yellow-900 border-yellow-200", E: "bg-amber-50 text-amber-900 border-amber-200", F: "bg-orange-50 text-orange-900 border-orange-200", G: "bg-rose-50 text-rose-900 border-rose-200" };
