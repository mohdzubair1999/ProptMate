// How licence and energy-rating facts are presented. Pure helpers, so the wording and the colours are the same wherever they are shown and can be tested.

export const EPC_BANDS = [
  { band: "A", range: "92+", color: "#008054" },
  { band: "B", range: "81-91", color: "#19b459" },
  { band: "C", range: "69-80", color: "#8dce46" },
  { band: "D", range: "55-68", color: "#ffd500" },
  { band: "E", range: "39-54", color: "#fcaa65" },
  { band: "F", range: "21-38", color: "#ef8023" },
  { band: "G", range: "1-20", color: "#e9153b" },
] as const;

export type EpcBand = (typeof EPC_BANDS)[number]["band"];

// "c", " C ", "C (72)" all read as band C. Anything that is not A to G is not a band.
export function epcBand(rating: unknown): EpcBand | null {
  if (typeof rating !== "string") return null;
  const m = /^\s*([A-Ga-g])\b/.exec(rating);
  return m ? (m[1].toUpperCase() as EpcBand) : null;
}

// Where the energy rating stands against the legal minimum for letting (E or better in England and Wales).
export function epcLettingNote(band: EpcBand | null): { tone: "ok" | "warn" | "none"; text: string } {
  if (!band) return { tone: "none", text: "No energy certificate was found for this address." };
  if (band === "F" || band === "G") return { tone: "warn", text: `Rated ${band}. A home rated below E generally can't be let unless an exemption is registered. Check the current rules before the next tenancy.` };
  return { tone: "ok", text: `Rated ${band}. This meets the current minimum of E for letting.` };
}

// An energy certificate lasts 10 years. Takes the certificate date, returns the end date and whether it has run out. Unreadable dates give null.
export function epcValidity(date: unknown, now: Date = new Date()): { endsOn: Date; expired: boolean; monthsLeft: number } | null {
  if (typeof date !== "string" && !(date instanceof Date)) return null;
  const d = date instanceof Date ? date : new Date(String(date).slice(0, 10));
  if (Number.isNaN(d.getTime())) return null;
  const endsOn = new Date(Date.UTC(d.getUTCFullYear() + 10, d.getUTCMonth(), d.getUTCDate()));
  const monthsLeft = (endsOn.getUTCFullYear() - now.getUTCFullYear()) * 12 + (endsOn.getUTCMonth() - now.getUTCMonth());
  return { endsOn, expired: endsOn.getTime() < now.getTime(), monthsLeft };
}

export type NeedLevel = "required" | "may_apply" | "not_indicated";

// The one-line verdict at the top of a look-up: what the strongest finding is.
export function licenceVerdict(needs: { label: string; level: NeedLevel }[]): { tone: "required" | "may_apply" | "none"; title: string; detail: string } {
  const req = needs.filter((n) => n.level === "required").map((n) => n.label);
  const may = needs.filter((n) => n.level === "may_apply").map((n) => n.label);
  if (req.length) return { tone: "required", title: req.length === 1 ? "A licence is likely needed" : `${req.length} licences are likely needed`, detail: req.join(" · ") };
  if (may.length) return { tone: "may_apply", title: "A licence may apply", detail: `${may.join(" · ")}. Add who lives there for a firmer answer.` };
  return { tone: "none", title: "No licence indicated", detail: "On the details given nothing is required. Check the council's own schemes before you let." };
}

// How firm an answer is: it rests on how many household facts were given. 0 = address only.
export function answerFirmness(facts: { occupants?: string; households?: string; storeys?: string; shared?: boolean; converted?: boolean; scheme?: boolean }): { level: 0 | 1 | 2 | 3; label: string } {
  let n = 0;
  if ((facts.occupants ?? "").trim()) n++;
  if ((facts.households ?? "").trim()) n++;
  if ((facts.storeys ?? "").trim() || facts.shared || facts.converted || facts.scheme) n++;
  const label = n === 0 ? "Address only" : n === 1 ? "Some details" : n === 2 ? "Good detail" : "Full detail";
  return { level: n as 0 | 1 | 2 | 3, label };
}

export const NEED_STYLE: Record<NeedLevel, { text: string; pill: string; bar: string }> = {
  required: { text: "Likely needed", pill: "bg-amber-50 text-amber-900 border-amber-200", bar: "bg-amber-400" },
  may_apply: { text: "May apply", pill: "bg-sky-50 text-sky-900 border-sky-200", bar: "bg-sky-400" },
  not_indicated: { text: "Not indicated", pill: "bg-paper text-slate border-line", bar: "bg-line" },
};
