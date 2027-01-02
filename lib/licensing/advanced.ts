// The advanced licensing helpers: an application that has been sent, a gentle heads-up before a new tenancy, the renewal calendar, what is at
// stake, and what other companies have reported about a council's schemes. Pure functions, so every rule can be tested.
import type { LicenceStatus } from "./rules";

const DAY = 86400000;
const utcDay = (d: Date) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
export const CHASE_AFTER_DAYS = 84; // 12 weeks

// ---- an application sent to the council ----
// A licence that is missing or ended is NOT an alarm if an application is already with the council: the status becomes "applied".
// For "applied", daysLeft means days SINCE the application was sent.
export function applyApplication(
  s: { status: LicenceStatus; daysLeft: number | null; note: string },
  applicationDate: Date | null | undefined,
  now: Date = new Date(),
): { status: LicenceStatus; daysLeft: number | null; note: string } {
  if (!applicationDate || (s.status !== "missing" && s.status !== "expired")) return s;
  const days = Math.max(0, Math.floor((utcDay(now) - utcDay(applicationDate)) / DAY));
  return { status: "applied", daysLeft: days, note: `An application was sent ${days} day${days === 1 ? "" : "s"} ago.` };
}

export function appliedText(daysSince: number | null): { headline: string; next: string } {
  const n = daysSince ?? 0;
  const headline = n === 0 ? "Application sent today. Now the council decides." : `Application sent ${n} day${n === 1 ? "" : "s"} ago. The council is deciding.`;
  const next = n >= CHASE_AFTER_DAYS
    ? "It has been over 12 weeks. Worth asking the council how it is going. Keep your proof of sending."
    : "Keep your proof of sending. In England, a valid application that is still being decided can be a defence to having no licence, though the council has the final say.";
  return { headline, next };
}

// ---- a gentle heads-up before a new tenancy ----
export function tenancyHeadsUp(status: LicenceStatus, daysLeft: number | null): string | null {
  switch (status) {
    case "expired": return `The licence for this property ended ${Math.abs(daysLeft ?? 0)} day${Math.abs(daysLeft ?? 0) === 1 ? "" : "s"} ago. Worth sorting the renewal before a new tenancy starts.`;
    case "missing": return "A licence looks to be needed here and none is recorded. Worth checking before a new tenancy starts.";
    case "applied": return "An application is with the council. Keep your proof of sending handy.";
    case "expiring": return daysLeft !== null && daysLeft <= 30 ? `The licence ends in ${daysLeft} day${daysLeft === 1 ? "" : "s"}, soon after a new tenancy would begin. A renewal now avoids a gap.` : null;
    default: return null;
  }
}

// ---- renewal calendar ----
export type RenewalRow = { id: string; address: string; expiry: Date | null };
export type RenewalMonth = { key: string; label: string; items: { id: string; address: string; date: Date }[] };
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

// "Already ended" first, then each of the next `months` months that has something ending, soonest first.
export function renewalMonths(rows: RenewalRow[], now: Date = new Date(), months = 12): RenewalMonth[] {
  const today = utcDay(now);
  const end = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + months, 1);
  const out = new Map<string, RenewalMonth>();
  const sorted = rows.filter((r): r is RenewalRow & { expiry: Date } => !!r.expiry).sort((a, b) => a.expiry.getTime() - b.expiry.getTime());
  for (const r of sorted) {
    const t = utcDay(r.expiry);
    if (t >= end) continue;
    const key = t < today ? "ended" : `${r.expiry.getUTCFullYear()}-${String(r.expiry.getUTCMonth() + 1).padStart(2, "0")}`;
    const label = t < today ? "Already ended" : `${MONTHS[r.expiry.getUTCMonth()]} ${r.expiry.getUTCFullYear()}`;
    if (!out.has(key)) out.set(key, { key, label, items: [] });
    out.get(key)!.items.push({ id: r.id, address: r.address, date: r.expiry });
  }
  return [...out.values()];
}

// A calendar file (all-day events): "start the renewal" 90 days before and "licence ends" on the day. Opens in Apple, Google and Outlook calendars.
const icsText = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const icsDate = (t: number) => { const d = new Date(t); return `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, "0")}${String(d.getUTCDate()).padStart(2, "0")}`; };
export function renewalsIcs(rows: RenewalRow[], now: Date = new Date()): string {
  const stamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//ProptMate//Licences//EN", "CALSCALE:GREGORIAN"];
  for (const r of rows) {
    if (!r.expiry) continue;
    const end = utcDay(r.expiry);
    const events: [string, number, string][] = [
      ["start", end - 90 * DAY, `Start licence renewal: ${r.address}`],
      ["end", end, `Licence ends: ${r.address}`],
    ];
    for (const [kind, day, title] of events) {
      if (day < utcDay(now) - 1 * DAY && kind === "start") continue; // a start date already behind us is no use
      lines.push("BEGIN:VEVENT", `UID:${r.id}-${kind}@proptmate`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${icsDate(day)}`, `DTEND;VALUE=DATE:${icsDate(day + DAY)}`, `SUMMARY:${icsText(title)}`, "END:VEVENT");
    }
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}

// ---- what is at stake (England only; general guidance, not legal advice) ----
export function stakesNote(nation: string, status: LicenceStatus): string | null {
  if (nation !== "england" || (status !== "missing" && status !== "expired")) return null;
  return "Why it is worth sorting: in England, letting a property that needs a licence without one can mean a council fine of up to £30,000, and a tribunal can order back up to 12 months' rent. This is general guidance, not legal advice.";
}

// ---- what other companies have reported about a council's schemes ----
export const MIN_REPORTERS = 2;
export type SchemeCounts = { additional: number; selective: number };
// Only shown once at least two OTHER companies agree, and always worded as "reported", never as fact. It never ticks anything for you.
export function schemeSignals(c: SchemeCounts | null | undefined): string[] {
  if (!c) return [];
  const out: string[] = [];
  const one = (n: number, what: string) => `${n} other ProptMate ${n === 1 ? "company has" : "companies have"} reported a ${what} licensing scheme in this council area. Not checked by us: please confirm with the council.`;
  if (c.additional >= MIN_REPORTERS) out.push(one(c.additional, "additional"));
  if (c.selective >= MIN_REPORTERS) out.push(one(c.selective, "selective"));
  return out;
}
