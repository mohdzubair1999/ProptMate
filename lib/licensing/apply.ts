// How to apply, and what to have ready. There is no national list of what each council asks for, so this is the usual set for each licence type,
// with a link that takes the person to their own council's application page. The council's own form always has the final list.
import type { LicenceType } from "./rules";

export type ApplyLink = { label: string; url: string; note: string; kind: "council" | "govuk" | "find" };
export type ApplyDoc = { label: string; note?: string };

const q = (s: string) => `https://www.google.com/search?q=${encodeURIComponent(s)}`;

// GOV.UK's own HMO licence page (England and Wales): its "Apply for this licence" step hands the person on to their council's application. Used first because it is official and does not go out of date.
export const GOVUK_HMO_APPLY = "https://www.gov.uk/house-in-multiple-occupation-licence";

export function applyLinks(council: string | null, type: LicenceType | string, nation: string): ApplyLink[] {
  const name = (council ?? "").trim();
  const what = type === "selective" ? "selective licence" : type === "additional_hmo" ? "additional HMO licence" : "HMO licence";
  const out: ApplyLink[] = [];
  // The council that licenses the property comes FIRST: it runs the application. GOV.UK stays as the second way in.
  if (name) out.push({ kind: "council", label: `${name}: apply for a ${what}`, url: q(`${name} council apply ${what}`), note: "Goes to the council's own application page, form and fee." });
  else out.push({ kind: "find", label: "Find your council", url: "https://www.gov.uk/find-local-council", note: "Enter the postcode to find the council that licenses this property." });
  if ((type === "mandatory_hmo" || type === "additional_hmo" || type === "s257_hmo") && (nation === "england" || nation === "wales")) {
    out.push({ kind: "govuk", label: "Or apply through GOV.UK", url: GOVUK_HMO_APPLY, note: "Choose your council and it takes you to their application." });
  }
  return out;
}

const COMMON: ApplyDoc[] = [
  { label: "Completed, signed and dated application form", note: "From the council. Many now use an online form." },
  { label: "The application fee", note: "Set by each council. Some take it in two parts." },
  { label: "Gas Safety Certificate", note: "Dated within the last 12 months, if the property has gas." },
  { label: "Electrical report (EICR)", note: "Dated within the last 5 years, with no outstanding urgent faults." },
  { label: "Energy certificate (EPC)" },
  { label: "Fire alarm and emergency lighting certificates", note: "If the property has a fire alarm system. A fire risk assessment is often asked for too." },
  { label: "Smoke and carbon monoxide alarm records", note: "Where the alarms are and when they were tested." },
  { label: "Floor plan with room sizes and what each room is used for", note: "Draw it in Floor Plans in ProptMate." },
  { label: "Proof of who owns the property and who the licence holder and manager are", note: "Names, addresses and contact details. Some councils ask for the title or a company number." },
  { label: "Fit and proper person declarations", note: "For the licence holder and manager. Some councils ask for a basic DBS certificate." },
  { label: "A copy of your tenancy agreement and house rules" },
  { label: "Waste and refuse arrangements", note: "Bins and collection days." },
];

const SELECTIVE: ApplyDoc[] = [
  { label: "Completed, signed and dated application form" },
  { label: "The application fee", note: "Set by each council." },
  { label: "Gas Safety Certificate", note: "Dated within the last 12 months, if the property has gas." },
  { label: "Electrical report (EICR)", note: "Dated within the last 5 years." },
  { label: "Energy certificate (EPC)" },
  { label: "Smoke and carbon monoxide alarm records" },
  { label: "Proof of who owns the property and who the licence holder and manager are" },
  { label: "Fit and proper person declaration" },
  { label: "A copy of your tenancy agreement" },
  { label: "Proof of landlord accreditation", note: "Only if the council offers a reduced fee for accredited landlords." },
];

export function applyDocuments(type: LicenceType | string): ApplyDoc[] {
  return type === "selective" ? SELECTIVE : COMMON;
}

// The licence worth showing an application guide for: the first one that looks required, else the first that may apply. Null when none, or outside the UK.
export function primaryApplyType(needs: { type: string; level: string }[], nation: string): string | null {
  if (nation === "other") return null;
  return (needs.find((n) => n.level === "required") ?? needs.find((n) => n.level === "may_apply"))?.type ?? null;
}
