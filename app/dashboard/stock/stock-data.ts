import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { isUnlimited } from "@/lib/detailedCredits";
import { stockAccess } from "@/lib/stock/plans";

// Who is looking, and what Stock is switched on for their company.
export async function stockContext() {
  const session = await getSession();
  if (!session?.user) redirect("/login");
  const u = session.user as any;
  if (!u.companyId || u.role === "CLIENT") redirect("/dashboard");
  const co = await prisma.company.findUnique({ where: { id: u.companyId }, select: { subscriptionStatus: true, stockPlan: true, stockStatus: true } });
  const access = stockAccess({ plan: co?.stockPlan, status: co?.stockStatus, unlimited: isUnlimited(u.email, co?.subscriptionStatus) });
  return { companyId: u.companyId as string, role: u.role as string, manager: u.role === "ADMIN" || u.role === "MANAGER", admin: u.role === "ADMIN", access, status: co?.stockStatus ?? null };
}
