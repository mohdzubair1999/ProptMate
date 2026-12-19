// The one date a report shows for when the inspection was done. It is the date the inspection was FIRST completed: amending a completed inspection (as many times
// as needed) never changes it, and a report does not carry a second "amended" date. (Who amended, why and when is kept in the audit log.)
// An inspection that was never amended has no separate first date, so its own completion date is used.
type D = Date | string | null | undefined;
const asDate = (v: D): Date | null => {
  if (v === null || v === undefined || v === "") return null;
  const d = v instanceof Date ? v : new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
};
export function reportCompletedDate(i: { firstCompletedDate?: D; completedDate?: D } | null | undefined): Date | null {
  if (!i || typeof i !== "object") return null;
  return asDate(i.firstCompletedDate) ?? asDate(i.completedDate);
}

// The date a report shows as the inspection date: the day it was CARRIED OUT, not the day it was marked complete. That is the date the person set
// (editable on the inspection); when none was set it is the day the inspection was started, and only then the first completion date.
export function reportInspectionDate(i: { inspectionDate?: D; createdAt?: D; firstCompletedDate?: D; completedDate?: D } | null | undefined): Date | null {
  if (!i || typeof i !== "object") return null;
  return asDate(i.inspectionDate) ?? asDate(i.createdAt) ?? reportCompletedDate(i);
}

// What the date box on an inspection holds: yyyy-mm-dd of the stored moment (UK local day), or "" when there is none.
export function dateInputValue(v: D): string {
  const d = asDate(v);
  if (!d) return "";
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

// Reads a yyyy-mm-dd from the date box. Stored at midday UTC so the same calendar day shows in every time zone. Returns an error text when it can't be used.
export function parseInspectionDay(raw: string, now: Date = new Date()): { date: Date | null } | { error: string } {
  const t = (raw ?? "").trim();
  if (!t) return { date: null };
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t);
  if (!m) return { error: "Please choose a valid date." };
  const y = +m[1], mo = +m[2], da = +m[3];
  const d = new Date(Date.UTC(y, mo - 1, da, 12, 0, 0));
  if (d.getUTCFullYear() !== y || d.getUTCMonth() !== mo - 1 || d.getUTCDate() !== da) return { error: "Please choose a valid date." };
  if (y < 2000) return { error: "That date is too far in the past." };
  if (d.getTime() > now.getTime() + 36 * 3600 * 1000) return { error: "An inspection carried out can not be dated in the future." };
  return { date: d };
}

const toValidDate = (v: unknown): Date | null => { const d = v instanceof Date ? v : typeof v === "string" || typeof v === "number" ? new Date(v) : null; return d && Number.isFinite(d.getTime()) ? d : null; };
// True when the inspection was completed AGAIN after the report was generated (it was edited and finished again), so the report does not show the latest changes yet.
export function reportIsStale(generatedAt: unknown, completedDate: unknown): boolean {
  const g = toValidDate(generatedAt), c = toValidDate(completedDate);
  return !!g && !!c && c.getTime() > g.getTime() + 1000;
}

// After an inspection has been edited and its report regenerated, the people who were sent the earlier report still hold the old one.
// True when: the inspection HAS been edited (amended at least once), the report is up to date with those edits (not stale), a report
// was sent before, and that last send was earlier than the current report was made. (Never sent at all: nothing to follow up.)
export function shouldPromptSendUpdated(i: { amendmentCount?: unknown; generatedAt?: unknown; completedDate?: unknown; lastSentAt?: unknown }): boolean {
  const edits = typeof i.amendmentCount === "number" && Number.isFinite(i.amendmentCount) ? i.amendmentCount : 0;
  const g = toValidDate(i.generatedAt), s = toValidDate(i.lastSentAt);
  if (edits < 1 || !g || !s) return false;
  if (reportIsStale(i.generatedAt, i.completedDate)) return false; // regenerate first
  return s.getTime() < g.getTime();
}
