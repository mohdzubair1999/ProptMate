import { getSession } from "@/lib/session";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import NewInspectionForm from "./new-inspection-form";
import { assess } from "@/lib/licensing/assess";
import { tenancyHeadsUp } from "@/lib/licensing/advanced";

export default async function NewInspectionPage({ searchParams }: { searchParams: Promise<{ propertyId?: string }> }) {
  const params = await searchParams;
  const session = await getSession();
  const companyId = (session?.user as any)?.companyId as string | null;

  // only what the picker needs (and can search by): address, city, postcode, landlord and type
  const properties = companyId ? await prisma.property.findMany({ where: { companyId, archivedAt: null }, orderBy: { address: "asc" }, select: { id: true, address: true, city: true, postcode: true, landlordName: true, type: true } }) : [];
  // A gentle heads-up per property if its licence needs attention (only used for a check-in, when a new tenancy is starting).
  const licenceRows = companyId ? await prisma.property.findMany({ where: { companyId, archivedAt: null }, select: { id: true, type: true, country: true, occupants: true, households: true, sharedFacilities: true, storeys: true, convertedBuilding: true, councilAdditionalScheme: true, councilSelectiveScheme: true, licenceType: true, licenceNumber: true, licenceStart: true, licenceExpiry: true, licenceApplicationDate: true }, take: 1000 }) : [];
  const licenceNotes: Record<string, string> = {};
  for (const r of licenceRows) { const a = assess(r); const n = tenancyHeadsUp(a.status.status, a.status.daysLeft); if (n) licenceNotes[r.id] = n; }
  const templates = companyId ? await prisma.template.findMany({ where: { companyId }, orderBy: { name: "asc" } }) : [];

  return (
    <main className="max-w-lg">
      <Link href="/dashboard/inspections" className="text-sm text-slate hover:text-ink">
        ← Back to inspections
      </Link>
      <h1 className="font-display font-700 text-2xl text-ink mt-4">New inspection</h1>

      {properties.length === 0 ? (
        <section className="mt-8 bg-white border border-line rounded-xl p-8 text-center">
          <p className="text-slate text-sm">You need a property before you can create an inspection.</p>
          <Link href="/dashboard/properties/new" className="inline-block mt-4 text-sm text-ink underline">
            Add a property
          </Link>
        </section>
      ) : (
        <NewInspectionForm properties={properties} templates={templates} initialPropertyId={params.propertyId || ""} licenceNotes={licenceNotes} />
      )}
    </main>
  );
}
