import { authenticateApi, apiJson } from "@/lib/apiAuth";
import { prisma } from "@/lib/prisma";
import { pageSize } from "@/lib/apiKeys";

// GET /api/v1/properties?limit=50&after=<id>  - the company's active properties, oldest first.
export async function GET(req: Request) {
  const a = await authenticateApi(req);
  if ("error" in a) return a.error;
  const url = new URL(req.url);
  const take = pageSize(url.searchParams.get("limit"));
  const after = url.searchParams.get("after");
  const rows = await prisma.property.findMany({
    where: { companyId: a.companyId, archivedAt: null },
    select: { id: true, address: true, city: true, postcode: true, bedrooms: true, type: true, createdAt: true, country: true, localAuthority: true, licenceType: true, licenceNumber: true, licenceStart: true, licenceExpiry: true, licenceMaxOccupants: true },
    orderBy: { id: "asc" }, take: take + 1, ...(after ? { cursor: { id: after }, skip: 1 } : {}),
  });
  const more = rows.length > take;
  const data = more ? rows.slice(0, take) : rows;
  return apiJson({ data, next: more ? data[data.length - 1].id : null });
}
