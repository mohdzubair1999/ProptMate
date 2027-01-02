import { getSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { renewalsIcs } from "@/lib/licensing/advanced";

// A calendar file of when each licence ends (and a nudge 90 days before). Signed-in staff only, and only their own company's properties.
export async function GET() {
  const session = await getSession();
  if (!session?.user) return new Response("Not authenticated", { status: 401 });
  const u = session.user as any;
  if (u.role === "CLIENT" || !u.companyId) return new Response("Not allowed", { status: 403 });
  const rows = await prisma.property.findMany({ where: { companyId: u.companyId, archivedAt: null, licenceExpiry: { not: null } }, select: { id: true, address: true, licenceExpiry: true }, take: 2000 });
  const ics = renewalsIcs(rows.map((r) => ({ id: r.id, address: r.address, expiry: r.licenceExpiry })));
  return new Response(ics, { headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": 'attachment; filename="proptmate-licences.ics"', "Cache-Control": "no-store" } });
}
