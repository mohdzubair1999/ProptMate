import { prisma } from "@/lib/prisma";
import type { SchemeCounts } from "./advanced";

// How many OTHER companies have reported each kind of scheme for a council. Only counts leave this function: never which companies.
export async function schemeCountsFor(councilCode: string | null | undefined, ownCompanyId: string): Promise<SchemeCounts | null> {
  if (!councilCode || typeof councilCode !== "string") return null;
  try {
    const rows = await prisma.councilSchemeReport.groupBy({ by: ["kind"], where: { councilCode, companyId: { not: ownCompanyId } }, _count: { _all: true } });
    const n = (k: string) => rows.find((r) => r.kind === k)?._count._all ?? 0;
    return { additional: n("additional"), selective: n("selective") };
  } catch {
    return null; // a missing table or a database blip must never break the page
  }
}

// Records (or withdraws) this company's own confirmation, one row per company, council and kind. Called when a person ticks or unticks the
// council-scheme boxes on a property. A person who unticks it withdraws their report, so a mistake never lingers.
export async function syncSchemeReports(companyId: string, councilCode: string | null | undefined, additional: boolean, selective: boolean): Promise<void> {
  if (!councilCode) return;
  try {
    for (const [kind, on] of [["additional", additional], ["selective", selective]] as const) {
      if (on) await prisma.councilSchemeReport.upsert({ where: { councilCode_kind_companyId: { councilCode, kind, companyId } }, update: {}, create: { councilCode, kind, companyId } });
      else {
        // withdrawn only if NO other property of this company in that council still says so
        const still = await prisma.property.count({ where: { companyId, localAuthorityCode: councilCode, ...(kind === "additional" ? { councilAdditionalScheme: true } : { councilSelectiveScheme: true }) } });
        if (still === 0) await prisma.councilSchemeReport.deleteMany({ where: { councilCode, kind, companyId } });
      }
    }
  } catch {
    /* best effort */
  }
}
