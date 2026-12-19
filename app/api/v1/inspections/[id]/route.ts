import { authenticateApi, apiJson } from "@/lib/apiAuth";
import { prisma } from "@/lib/prisma";

// GET /api/v1/inspections/<id>  - one inspection with its inventory items (condition and cleanliness only, plus notes).
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const a = await authenticateApi(req);
  if ("error" in a) return a.error;
  const { id } = await ctx.params;
  const row = await prisma.inspection.findFirst({
    where: { id, deletedAt: null, property: { companyId: a.companyId } },
    select: {
      id: true, type: true, status: true, scheduledDate: true, completedDate: true,
      property: { select: { id: true, address: true, postcode: true } },
      items: { select: { id: true, room: true, itemName: true, condition: true, cleanliness: true, notes: true }, orderBy: { id: "asc" }, take: 2000 },
    },
  });
  if (!row) return apiJson({ error: "Not found" }, 404);
  return apiJson({ data: row });
}
