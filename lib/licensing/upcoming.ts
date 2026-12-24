// Licensing schemes a council has announced, entered by the company from the council's own pages (there is no national list, so none is assumed).
// This only decides which entered schemes touch an address and how to word them. Wording is calm and factual; it is guidance, not legal advice.

export const PLAN_KINDS = ["additional", "selective", "mandatory", "other"] as const;
export const PLAN_STATUSES = ["proposed", "consulting", "approved", "in_force"] as const;
export type PlanKind = (typeof PLAN_KINDS)[number];
export type PlanStatus = (typeof PLAN_STATUSES)[number];
export type Plan = { id: string; councilCode: string | null; councilName: string; kind: string; status: string; wards: string; startDate: Date | null; endDate: Date | null; url: string | null; note: string | null };

export const KIND_LABELS: Record<string, string> = { additional: "additional HMO licensing", selective: "selective licensing", mandatory: "mandatory licensing", other: "licensing" };
export const STATUS_LABELS: Record<string, string> = { proposed: "Proposed", consulting: "Out for consultation", approved: "Approved, not started", in_force: "In force" };

export const norm = (s: string | null | undefined) => String(s ?? "").toLowerCase().replace(/&/g, " and ").replace(/\b(ward|the|borough|council|london|city|of|royal|county|district)\b/g, " ").replace(/[^a-z0-9]+/g, " ").trim();
export const splitWards = (s: string | null | undefined) => String(s ?? "").split(/[\n,;]+/).map((w) => w.trim()).filter(Boolean).slice(0, 80);

export type Covered = "whole_council" | "this_ward";
export function covers(plan: Plan, where: { councilCode: string | null; council: string | null; ward: string | null }): Covered | null {
  const sameCouncil = (plan.councilCode && where.councilCode && plan.councilCode === where.councilCode) || (!!norm(plan.councilName) && norm(plan.councilName) === norm(where.council));
  if (!sameCouncil) return null;
  const wards = splitWards(plan.wards).map(norm).filter(Boolean);
  if (wards.length === 0) return "whole_council";
  return where.ward && wards.includes(norm(where.ward)) ? "this_ward" : null; // other wards of the same council: not this address
}

export type Notice = { plan: Plan; covered: Covered; phase: "in_force" | "coming" | "ending"; days: number | null; text: string };
const DAY = 86_400_000;
const fmt = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

export function noticesFor(plans: Plan[], where: { councilCode: string | null; council: string | null; ward: string | null }, now = new Date()): Notice[] {
  const out: Notice[] = [];
  for (const plan of plans) {
    const cov = covers(plan, where); if (!cov) continue;
    if (plan.endDate && plan.endDate.getTime() < now.getTime()) continue; // finished
    const kind = KIND_LABELS[plan.kind] ?? "licensing";
    const place = cov === "this_ward" ? `${where.ward}${/ward/i.test(where.ward ?? "") ? "" : " ward"}` : (plan.councilName || where.council || "this council");
    const startsLater = !!plan.startDate && plan.startDate.getTime() > now.getTime();
    const started = plan.status === "in_force" || (!!plan.startDate && !startsLater);
    if (started) {
      const left = plan.endDate ? Math.ceil((plan.endDate.getTime() - now.getTime()) / DAY) : null;
      if (left != null && left <= 366) out.push({ plan, covered: cov, phase: "ending", days: left, text: `A ${kind} scheme covering ${place} is due to end on ${fmt(plan.endDate!)}. The council may replace it, so look at its page for what comes next.` });
      else out.push({ plan, covered: cov, phase: "in_force", days: null, text: `A ${kind} scheme is in force for ${place}${plan.startDate ? ` (since ${fmt(plan.startDate)})` : ""}. A property like this will usually need that licence.` });
      continue;
    }
    const days = startsLater ? Math.ceil((plan.startDate!.getTime() - now.getTime()) / DAY) : null;
    const when = startsLater ? `due to start on ${fmt(plan.startDate!)}${days != null ? ` (in ${days} day${days === 1 ? "" : "s"})` : ""}` : plan.status === "consulting" ? "out for consultation, with no start date yet" : plan.status === "approved" ? "approved, with no start date yet" : "proposed, with no start date yet";
    out.push({ plan, covered: cov, phase: "coming", days, text: `A ${kind} scheme covering ${place} is ${when}. Licences are usually applied for before a scheme starts, so it is worth checking the council's page early.` });
  }
  // coming first (soonest first), then in force, then ending
  const rank = { coming: 0, in_force: 1, ending: 2 } as const;
  return out.sort((a, b) => rank[a.phase] - rank[b.phase] || (a.days ?? 1e9) - (b.days ?? 1e9));
}
