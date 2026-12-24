"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { MAX_KEYS_PER_COMPANY, makeKey } from "@/lib/apiKeys";

async function requireAdmin() {
  const session = await getSession();
  if (!session?.user) redirect("/login");
  const u = session.user as any;
  if (u.role !== "ADMIN") throw new Error("Only an Admin can manage API keys.");
  if (!u.companyId) throw new Error("Your account isn't linked to a company yet.");
  return { companyId: u.companyId as string, userId: u.id as string };
}

// The full key is returned ONCE, here. Only its hash is kept.
export async function createApiKey(_prev: { error?: string; key?: string } | undefined, formData: FormData): Promise<{ error?: string; key?: string }> {
  let ctx;
  try { ctx = await requireAdmin(); } catch (e: any) { return { error: e.message }; }
  const name = String(formData.get("name") || "").trim().slice(0, 60);
  if (!name) return { error: "Give the key a name, for example the system that will use it." };
  const live = await prisma.apiKey.count({ where: { companyId: ctx.companyId, revokedAt: null } });
  if (live >= MAX_KEYS_PER_COMPANY) return { error: `You can have ${MAX_KEYS_PER_COMPANY} active keys. Revoke one you no longer use.` };
  const k = makeKey();
  await prisma.apiKey.create({ data: { companyId: ctx.companyId, name, prefix: k.prefix, keyHash: k.keyHash, createdById: ctx.userId } });
  revalidatePath("/dashboard/settings/api");
  return { key: k.key };
}

export async function revokeApiKey(formData: FormData): Promise<void> {
  const ctx = await requireAdmin();
  const id = String(formData.get("id") || "");
  if (!id) return;
  await prisma.apiKey.updateMany({ where: { id, companyId: ctx.companyId, revokedAt: null }, data: { revokedAt: new Date() } });
  revalidatePath("/dashboard/settings/api");
}
