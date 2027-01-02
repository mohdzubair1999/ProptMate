// Which property licences can apply, in plain words. GUIDANCE ONLY: the council that covers the property has the final say, and its own
// schemes (additional and selective licensing) change from place to place and year to year, so those two are marked "may apply" until the
// person confirms the council has such a scheme where the property is.

export type Nation = "england" | "wales" | "scotland" | "ni" | "other";
export type LicenceType = "mandatory_hmo" | "additional_hmo" | "selective" | "s257_hmo" | "scottish_hmo" | "ni_hmo" | "other";
export const LICENCE_LABELS: Record<LicenceType, string> = {
  mandatory_hmo: "Mandatory HMO licence",
  additional_hmo: "Additional HMO licence",
  selective: "Selective licence",
  s257_hmo: "Section 257 HMO (converted building)",
  scottish_hmo: "Scottish HMO licence",
  ni_hmo: "Northern Ireland HMO licence",
  other: "Other licence or registration",
};
export const LICENCE_TYPES = Object.keys(LICENCE_LABELS) as LicenceType[];

export type Facts = {
  nation: Nation;
  occupants: number | null; // people living there (or planned)
  households: number | null; // separate households sharing
  sharedFacilities: boolean; // share a kitchen, bathroom or toilet
  storeys: number | null;
  convertedBuilding: boolean; // flats in a building converted before 1991 that does not meet 1991 Building Regulations, under two-thirds owner-occupied
  councilAdditionalScheme: boolean; // the council has an additional licensing scheme covering this property (confirmed by a person)
  councilSelectiveScheme: boolean; // the council has a selective licensing scheme covering this property (confirmed by a person)
  isHmoType?: boolean;
};

export type Requirement = { type: LicenceType; level: "required" | "may_apply" | "not_indicated"; reason: string };

const n = (v: number | null) => (typeof v === "number" && Number.isFinite(v) ? v : null);

export function assessRequirements(f: Facts): Requirement[] {
  const occ = n(f.occupants), hh = n(f.households), st = n(f.storeys);
  const shared = f.sharedFacilities || f.isHmoType === true;
  const out: Requirement[] = [];
  const isHmoShape = shared && (hh === null ? true : hh >= 2);

  if (f.nation === "england") {
    // Mandatory: 5 or more people from 2 or more households sharing facilities (any number of storeys, since October 2018).
    if (occ !== null && hh !== null) {
      if (occ >= 5 && hh >= 2 && shared) out.push({ type: "mandatory_hmo", level: "required", reason: `${occ} people in ${hh} households sharing facilities: this is a large HMO, which needs a mandatory licence in England.` });
      else out.push({ type: "mandatory_hmo", level: "not_indicated", reason: "Fewer than 5 people, or fewer than 2 households, or no shared facilities: not a mandatory HMO on these figures." });
    } else out.push({ type: "mandatory_hmo", level: "may_apply", reason: "Add the number of people and households: 5 or more people from 2 or more households sharing facilities needs a mandatory licence." });
    // Additional: smaller HMOs, only where the council has chosen to cover them.
    if (f.councilAdditionalScheme && isHmoShape && !(occ !== null && occ >= 5 && hh !== null && hh >= 2)) out.push({ type: "additional_hmo", level: "required", reason: "The council has an additional licensing scheme here and this is a shared house of 3 or more people, which it normally covers." });
    else if (isHmoShape && (occ === null || occ >= 3)) out.push({ type: "additional_hmo", level: "may_apply", reason: "Smaller HMOs (often 3 or 4 people) need a licence only where the council runs an additional licensing scheme. Check the council." });
    else if (occ !== null && occ < 3) out.push({ type: "additional_hmo", level: "not_indicated", reason: "Additional licensing normally covers shared houses of 3 or more people; fewer are recorded here." });
    else out.push({ type: "additional_hmo", level: "may_apply", reason: "Some councils license smaller shared houses (often 3 or 4 people) under an additional licensing scheme. Check whether this council runs one, and add who lives here for a firmer answer." });
    // Selective: any privately rented home in a designated area (not HMOs that already need an HMO licence).
    if (f.councilSelectiveScheme) out.push({ type: "selective", level: shared && occ !== null && occ >= 5 ? "not_indicated" : "required", reason: shared && occ !== null && occ >= 5 ? "In a selective licensing area, but an HMO needing a mandatory licence is licensed under that instead." : "The council has a selective licensing scheme here: privately rented homes in the area need a licence." });
    else out.push({ type: "selective", level: "may_apply", reason: "Some councils license ALL private rentals in designated areas. Check whether this address is inside one." });
    // Section 257
    if (f.convertedBuilding) out.push({ type: "s257_hmo", level: "may_apply", reason: "Converted building (Housing Act 2004 section 257): the flats count as an HMO. They are not covered by mandatory licensing, but the council can include them in an additional licensing scheme, and the HMO management rules apply. Check the council." });
    else out.push({ type: "s257_hmo", level: "not_indicated", reason: "Only relevant to flats in a building converted before 1991 that does not meet the 1991 Building Regulations, with under two-thirds owner-occupied." });
  } else if (f.nation === "wales") {
    out.push({ type: "other", level: "required", reason: "Every landlord and agent in Wales must be registered, and licensed to let or manage, with Rent Smart Wales." });
    if (occ !== null && hh !== null && occ >= 5 && hh >= 2 && shared && (st === null || st >= 3)) out.push({ type: "mandatory_hmo", level: "required", reason: "5 or more people in 2 or more households over 3 or more storeys: a mandatory HMO licence from the council." });
    else out.push({ type: "mandatory_hmo", level: "may_apply", reason: "In Wales the mandatory HMO licence covers HMOs of 3 or more storeys with 5 or more people. Check the council for smaller HMOs." });
    out.push({ type: "additional_hmo", level: f.councilAdditionalScheme && isHmoShape ? "required" : "may_apply", reason: "Councils in Wales can run additional HMO and selective licensing schemes. Check the council." });
    out.push({ type: "selective", level: f.councilSelectiveScheme ? "required" : "may_apply", reason: "Check whether the council has a selective licensing area covering this address." });
    if (f.convertedBuilding) out.push({ type: "s257_hmo", level: "may_apply", reason: "Section 257 HMO (converted building): check the council's additional licensing scheme." });
  } else if (f.nation === "scotland") {
    out.push({ type: "other", level: "required", reason: "Every private landlord in Scotland must be on the landlord register of their council." });
    // Housing (Scotland) Act 2006: 3 or more people from MORE THAN TWO families (so 3 or more households) sharing
    if (occ !== null && hh !== null && occ >= 3 && hh >= 3) out.push({ type: "scottish_hmo", level: "required", reason: "3 or more people from 3 or more households sharing: an HMO licence from the council is needed in Scotland." });
    else if (occ === null || hh === null) out.push({ type: "scottish_hmo", level: "may_apply", reason: "Add the number of people and households: 3 or more people from more than two families sharing needs an HMO licence in Scotland." });
    else out.push({ type: "scottish_hmo", level: "not_indicated", reason: "An HMO licence is needed for 3 or more people from more than two families sharing; not indicated by these figures." });
  } else if (f.nation === "ni") {
    out.push({ type: "other", level: "required", reason: "Private landlords in Northern Ireland must be on the landlord registration scheme." });
    // Houses in Multiple Occupation Act (NI) 2016: 3 or more people from more than one household
    if (occ !== null && hh !== null && occ >= 3 && hh >= 2) out.push({ type: "ni_hmo", level: "required", reason: "3 or more people from more than one household sharing: an HMO licence from the council is needed in Northern Ireland." });
    else if (occ === null || hh === null) out.push({ type: "ni_hmo", level: "may_apply", reason: "Add the number of people and households: 3 or more people from more than one household sharing needs an HMO licence in Northern Ireland." });
    else out.push({ type: "ni_hmo", level: "not_indicated", reason: "Not indicated by these figures." });
  } else {
    out.push({ type: "other", level: "may_apply", reason: "Licensing rules differ in every country and often by city. See the country guidance and ask the local authority." });
  }
  return out;
}

export function requiredTypes(reqs: Requirement[]): LicenceType[] { return reqs.filter((r) => r.level === "required" && r.type !== "other").map((r) => r.type); }

// ---- the licence a property holds ----
export type Held = { type: string | null; number: string | null; start: Date | null; expiry: Date | null };
export type LicenceStatus = "valid" | "expiring" | "expired" | "missing" | "not_required" | "unknown" | "applied";
export const EXPIRING_DAYS = 90;
const DAY = 86400000;

// valid = in date; expiring = in date but ends within 90 days; expired = past its end date; missing = one is required and none is recorded;
// not_required = nothing is indicated and nothing held; unknown = something may apply but the rules cannot say.
export function licenceStatus(held: Held, reqs: Requirement[], now: Date = new Date()): { status: LicenceStatus; daysLeft: number | null; note: string } {
  const has = !!(held.type || held.number || held.expiry);
  const required = requiredTypes(reqs);
  if (has && held.expiry) {
    const days = Math.floor((startOfUtcDay(held.expiry) - startOfUtcDay(now)) / DAY);
    if (held.start && held.start.getTime() > now.getTime()) return { status: "unknown", daysLeft: days, note: "The licence starts in the future." };
    if (days < 0) return { status: "expired", daysLeft: days, note: `Expired ${-days} day${-days === 1 ? "" : "s"} ago.` };
    if (days <= EXPIRING_DAYS) return { status: "expiring", daysLeft: days, note: `Expires in ${days} day${days === 1 ? "" : "s"}. Renew early.` };
    return { status: "valid", daysLeft: days, note: `Valid for ${days} more days.` };
  }
  if (has) return { status: "unknown", daysLeft: null, note: "A licence is recorded but has no expiry date, so validity can't be checked." };
  if (required.length > 0) return { status: "missing", daysLeft: null, note: `${required.map((t) => LICENCE_LABELS[t]).join(", ")} appears to be required and none is recorded.` };
  if (reqs.some((r) => r.level === "may_apply")) return { status: "unknown", daysLeft: null, note: "No licence recorded. Something may apply: check the points below." };
  return { status: "not_required", daysLeft: null, note: "No licence indicated for this property." };
}
function startOfUtcDay(d: Date) { return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()); }

// A held licence of the wrong kind: the property needs one type and the recorded one is another.
export function typeMismatch(held: Held, reqs: Requirement[]): string | null {
  const required = requiredTypes(reqs);
  if (!held.type || required.length === 0) return null;
  return required.includes(held.type as LicenceType) ? null : `The recorded licence is "${LICENCE_LABELS[held.type as LicenceType] ?? held.type}" but the figures point to ${required.map((t) => LICENCE_LABELS[t]).join(" or ")}.`;
}

// the day a licence reminder is due: 90, 30 then 0 days (stage 1, 2, 3). Stage never goes backwards, so each is sent once.
export function reminderStage(daysLeft: number | null): number {
  if (daysLeft === null) return 0;
  if (daysLeft <= 0) return 3;
  if (daysLeft <= 30) return 2;
  if (daysLeft <= EXPIRING_DAYS) return 1;
  return 0;
}
