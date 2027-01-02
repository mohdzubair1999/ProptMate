// England's "Register your rental property" service (the old "PRS Database"), set up by the Renters' Rights Act 2025.
// Dates, fee and fines are from GOV.UK (gov.uk/register-your-rental-property), checked December 2026. Guidance only: the service and the council have the final say.
export const REGISTER_CHECKED = "December 2026";
export const REGISTER_URL = "https://www.gov.uk/register-your-rental-property";
export const REGISTER_FEE = "£65 per property, renewed every year";

// Registration opens on the start date and must be done before midnight on the deadline. The region is where the PROPERTY is, not where the landlord lives.
export const REGISTER_REGIONS: { name: string; opens: string; deadline: string }[] = [
  { name: "West Midlands", opens: "2026-12-15", deadline: "2027-03-14" },
  { name: "East of England", opens: "2027-01-15", deadline: "2027-04-14" },
  { name: "East Midlands", opens: "2027-02-15", deadline: "2027-05-14" },
  { name: "South East", opens: "2027-03-15", deadline: "2027-06-14" },
  { name: "Yorkshire and The Humber", opens: "2027-04-15", deadline: "2027-07-14" },
  { name: "North West", opens: "2027-05-15", deadline: "2027-08-14" },
  { name: "North East", opens: "2027-06-15", deadline: "2027-09-14" },
  { name: "London", opens: "2027-07-15", deadline: "2027-10-14" },
  { name: "South West", opens: "2027-08-15", deadline: "2027-11-14" },
];

const key = (s: string) => s.toLowerCase().replace(/&/g, "and").replace(/[^a-z]/g, "");
export function regionInfo(region: string | null | undefined) {
  if (!region) return null;
  const k = key(region);
  return REGISTER_REGIONS.find((r) => key(r.name) === k) ?? null;
}

export const OTHER_NATION_REGISTERS: Record<string, { name: string; url: string; note: string }> = {
  wales: { name: "Rent Smart Wales", url: "https://rentsmart.gov.wales", note: "Landlords must register, and landlords who let and manage must also be licensed." },
  scotland: { name: "Landlord Registration Scotland", url: "https://www.landlordregistrationscotland.gov.uk", note: "Every private landlord in Scotland must be on the register." },
  ni: { name: "Northern Ireland Landlord Registration Scheme", url: "https://www.nidirect.gov.uk/articles/landlord-registration-scheme", note: "Landlords in Northern Ireland must register with their council." },
};

export type RegisterState = "registered" | "not_open" | "open" | "overdue" | "unknown_region" | "other_nation";
export type RegisterStatus = { state: RegisterState; label: string; headline: string; next: string; opens: Date | null; deadline: Date | null; daysToDeadline: number | null; daysToOpen: number | null; region: string | null; tone: "good" | "calm" | "attention" };

const day = (iso: string) => new Date(`${iso}T00:00:00Z`);
const startOf = (d: Date) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
const diff = (a: Date, b: Date) => Math.round((startOf(a) - startOf(b)) / 86400000);
const fmt = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

export function registerStatus(input: { nation: string; region: string | null | undefined; registeredAt?: Date | null; now?: Date }): RegisterStatus {
  const now = input.now ?? new Date();
  const base = { opens: null, deadline: null, daysToDeadline: null, daysToOpen: null, region: input.region ?? null };
  if (input.nation !== "england") return { ...base, state: "other_nation", label: "Own register", tone: "calm", headline: "This country has its own landlord register.", next: "The England service does not cover it." };
  if (input.registeredAt) return { ...base, state: "registered", label: "Registered", tone: "good", headline: `Registered on the landlord register on ${fmt(input.registeredAt)}.`, next: "Renew it every year. Keep the reference somewhere handy." };
  const r = regionInfo(input.region);
  if (!r) return { ...base, state: "unknown_region", label: "Region unknown", tone: "calm", headline: "England's landlord register applies here, but the region is not known yet.", next: "Look the address up so the right deadline can be shown." };
  const opens = day(r.opens), deadline = day(r.deadline);
  const toDeadline = diff(deadline, now), toOpen = diff(opens, now);
  const common = { opens, deadline, daysToDeadline: toDeadline, daysToOpen: toOpen, region: r.name };
  if (toDeadline < 0) return { ...common, state: "overdue", label: "Deadline passed", tone: "attention", headline: `The ${r.name} deadline was ${fmt(deadline)}.`, next: "If this let is covered, register it as soon as you can. A council can issue a penalty if it is not registered." };
  if (toOpen > 0) return { ...common, state: "not_open", label: `Opens ${opens.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })}`, tone: "calm", headline: `Registration for ${r.name} opens on ${fmt(opens)}.`, next: `You can register early. The deadline is ${fmt(deadline)}.` };
  return { ...common, state: "open", label: toDeadline <= 30 ? `${toDeadline} days left` : `By ${deadline.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })}`, tone: toDeadline <= 30 ? "attention" : "calm", headline: `Registration for ${r.name} is open until ${fmt(deadline)}.`, next: `${toDeadline} days left. It costs ${REGISTER_FEE}.` };
}

export const COUNCIL_TAX_BANDS = ["A", "B", "C", "D", "E", "F", "G", "H", "I"] as const;
export function cleanBand(v: unknown): string | null {
  const s = String(v ?? "").trim().toUpperCase();
  return (COUNCIL_TAX_BANDS as readonly string[]).includes(s) ? s : null;
}
// There is no public lookup that can be called from an app, so the band is checked on the official service and noted here.
export function councilTaxCheck(nation: string): { url: string | null; name: string; note: string } {
  if (nation === "scotland") return { url: "https://www.saa.gov.uk", name: "Scottish Assessors", note: "Search the band on the Scottish Assessors website." };
  if (nation === "ni") return { url: null, name: "", note: "Northern Ireland uses domestic rates, not council tax bands." };
  if (nation === "england" || nation === "wales") return { url: "https://www.gov.uk/council-tax-bands", name: "GOV.UK", note: nation === "wales" ? "Wales has bands A to I." : "England has bands A to H." };
  return { url: null, name: "", note: "Council tax applies in Great Britain only." };
}
