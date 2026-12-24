import type { LicenceStatus } from "./rules";
import { appliedText } from "./advanced";

// How licence news is worded. The aim is a person who feels informed and in control, not alarmed: plain words, what it means, and ONE next
// step. Red is kept for a licence that has actually run out; everything earlier is a quiet heads-up.
export type Tone = "calm" | "notice" | "attention" | "neutral";
export type StatusView = { label: string; tone: Tone; headline: string; next: string };

export function statusView(status: LicenceStatus, daysLeft: number | null): StatusView {
  switch (status) {
    case "valid": return { label: "In order", tone: "calm", headline: daysLeft !== null ? `Licence is valid for another ${plural(daysLeft, "day")}.` : "Licence is valid.", next: "Nothing to do. We will remind you well before it ends." };
    case "expiring": return { label: "Renew soon", tone: "notice", headline: `Licence ends in ${plural(daysLeft ?? 0, "day")}.`, next: "Start the renewal with the council when you can. Renewing early avoids a gap." };
    case "expired": return { label: "Needs renewing", tone: "attention", headline: daysLeft !== null ? `Licence ended ${plural(-daysLeft, "day")} ago.` : "Licence has ended.", next: "Contact the council about renewing it. Check you are allowed to let the property in the meantime." };
    case "missing": return { label: "Check needed", tone: "attention", headline: "A licence looks to be needed, and none is recorded.", next: "If you hold one, add it below. If not, ask the council whether this property needs one." };
    case "applied": { const t = appliedText(daysLeft); return { label: "Application sent", tone: "notice", headline: t.headline, next: t.next }; }
    case "not_required": return { label: "None needed", tone: "calm", headline: "No licence is indicated for this property.", next: "Nothing to do. Update the details if the number of people changes." };
    default: return { label: "Worth checking", tone: "neutral", headline: "We can't tell yet whether a licence applies.", next: "Add the number of people and households, and ask the council about local schemes." };
  }
}
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

export const TONE_CLASSES: Record<Tone, string> = {
  calm: "bg-verified/10 text-verified border-verified/20",
  notice: "bg-amber-50 text-amber-800 border-amber-200",
  attention: "bg-rose-50 text-rose-800 border-rose-200",
  neutral: "bg-slate/10 text-slate border-line",
};

export function occupancyNote(occupants: number | null, max: number | null): string | null {
  if (occupants === null || max === null) return null;
  return occupants > max ? `${occupants} people are recorded but the licence allows up to ${max}. Worth checking before the next tenancy.` : null;
}

// Gentle reminder emails: one per stage, no capital letters or urgency words, and what to do.
export function reminderEmail(address: string, stage: number, days: number | null, licence: string): { subject: string; lines: string[] } {
  const when = stage === 3 ? "has now ended" : stage === 2 ? `ends in ${plural(days ?? 30, "day")}` : `ends in ${plural(days ?? 90, "day")}`;
  return {
    subject: stage === 3 ? `Licence update: ${address}` : `A licence to renew: ${address}`,
    lines: [`A quick note about ${address}.`, "", `Its ${licence} ${when}.`, "", stage === 3 ? "When you have a moment, contact the council about renewing it." : "There is time, but it is worth starting the renewal with the council soon.", "", "You can see the details and update them in ProptMate, on the property's page under Licensing.", "", "The ProptMate team"],
  };
}
