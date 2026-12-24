import { authenticateApi, apiJson } from "@/lib/apiAuth";
import { prisma } from "@/lib/prisma";
import { pageSize } from "@/lib/apiKeys";

const TYPES = ["check-in", "check-out", "mid-term", "hmo", "legionella", "maintenance"];

// GET /api/v1/inspections?status=completed&type=check-out&propertyId=...&limit=50&after=<id>
export async function GET(req: Request) {
  const a = await authenticateApi(req);
  if ("error" in a) return a.error;
  const url = new URL(req.url);
  const take = pageSize(url.searchParams.get("limit"));
  const after = url.searchParams.get("after");
  const status = url.searchParams.get("status");
  const type = url.searchParams.get("type");
  const propertyId = url.searchParams.get("propertyId");
  if (status && status !== "draft" && status !== "completed") return apiJson({ error: "status must be draft or completed" }, 400);
  if (type && !TYPES.includes(type)) return apiJson({ error: `type must be one of ${TYPES.join(", ")}` }, 400);
  const rows = await prisma.inspection.findMany({
    where: { deletedAt: null, property: { companyId: a.companyId }, ...(status ? { status } : {}), ...(type ? { type } : {}), ...(propertyId ? { propertyId } : {}) },
    select: { id: true, type: true, status: true, scheduledDate: true, completedDate: true, createdAt: true, property: { select: { id: true, address: true, postcode: true } } },
    orderBy: { id: "asc" }, take: take + 1, ...(after ? { cursor: { id: after }, skip: 1 } : {}),
  });
  const more = rows.length > take;
  const data = more ? rows.slice(0, take) : rows;
  return apiJson({ data, next: more ? data[data.length - 1].id : null });
}
