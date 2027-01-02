import { prisma } from "@/lib/prisma";
import { noticesFor, type Notice, type Plan } from "./upcoming";

// The company's own entered schemes that touch an address. Not a server action: it takes a company id, so it is only ever called from server code.
export async function plansTouching(companyId: string, where: { councilCode: string | null; council: string | null; ward: string | null }): Promise<Notice[]> {
  try {
    const plans = await prisma.councilLicencePlan.findMany({ where: { companyId }, take: 100 });
    return noticesFor(plans as unknown as Plan[], where);
  } catch { return []; } // a missing table must never break a page
}
