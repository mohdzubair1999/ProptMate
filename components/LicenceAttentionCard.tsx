import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { assess } from "@/lib/licensing/assess";
import { statusView } from "@/lib/licensing/calm";

// A quiet summary on the dashboard. When nothing needs attention it says so, which is the point: no news is calm news.
export default async function LicenceAttentionCard({ companyId }: { companyId: string | null | undefined }) {
  if (!companyId) return null;
  const rows = await prisma.property.findMany({
    where: { companyId, archivedAt: null },
    select: { id: true, address: true, type: true, country: true, occupants: true, households: true, sharedFacilities: true, storeys: true, convertedBuilding: true, councilAdditionalScheme: true, councilSelectiveScheme: true, licenceType: true, licenceNumber: true, licenceStart: true, licenceExpiry: true, licenceApplicationDate: true },
    take: 500,
  });
  const flagged = rows.map((p) => ({ p, a: assess(p) })).filter((x) => ["expired", "expiring", "missing"].includes(x.a.status.status))
    .sort((x, y) => (x.a.status.daysLeft ?? -9999) - (y.a.status.daysLeft ?? -9999));
  const tracked = rows.filter((p) => p.licenceExpiry).length;
  return (
    <div className="mb-6 bg-white border border-line rounded-2xl p-6" data-testid="licence-card">
      <div className="flex items-center justify-between gap-3"><h2 className="font-display font-600 text-lg text-ink">Licences</h2><Link href="/dashboard/licensing" className="text-sm text-signal hover:underline" data-testid="licence-card-link">See all licences →</Link></div>
      {flagged.length === 0 ? (
        <p className="text-sm text-slate mt-1" data-testid="licence-card-calm">{tracked > 0 ? `All ${tracked} tracked licence${tracked === 1 ? " is" : "s are"} in order. Nothing needs your attention.` : "No licences are being tracked yet. Add one on a property's page when you are ready."}</p>
      ) : (
        <>
          <p className="text-sm text-slate mt-1">{flagged.length} propert{flagged.length === 1 ? "y has" : "ies have"} a licence worth a look. There is no rush on most of these.</p>
          <ul className="mt-3 space-y-2">
            {flagged.slice(0, 5).map(({ p, a }) => <li key={p.id} className="text-sm"><Link href={`/dashboard/properties/${p.id}`} className="text-ink hover:underline">{p.address}</Link> <span className="text-slate">· {statusView(a.status.status, a.status.daysLeft).label}</span></li>)}
          </ul>
          {flagged.length > 5 && <p className="text-xs text-slate mt-2">and {flagged.length - 5} more</p>}
        </>
      )}
    </div>
  );
}
