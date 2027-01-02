"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { normaliseUkMobile } from "@/lib/sms";

// Each person sets their OWN number and switch. Nobody can set it for someone else.
export async function saveSmsSettings(_prev: { error?: string; saved?: boolean } | undefined, formData: FormData): Promise<{ error?: string; saved?: boolean }> {
  const session = await getSession();
  if (!session?.user) redirect("/login");
  const u = session.user as any;
  if (u.role === "CLIENT") return { error: "Not available for this account." };
  const on = formData.get("optIn") === "on";
  const raw = String(formData.get("phone") || "").trim();
  const phone = raw ? normaliseUkMobile(raw) : null;
  if (raw && !phone) return { error: "Enter a UK mobile number, for example 07700 900123." };
  if (on && !phone) return { error: "Add your mobile number to switch texts on." };
  await prisma.user.update({ where: { id: u.id }, data: { smsPhone: phone, smsOptIn: on && !!phone } });
  revalidatePath("/dashboard/settings/sms");
  return { saved: true };
}
