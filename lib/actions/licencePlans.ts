"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { logAuditEvent } from "@/lib/auditLog";
import { PLAN_KINDS, PLAN_STATUSES, splitWards } from "@/lib/licensing/upcoming";

async function staff() {
  const session = await getSession();
  if (!session?.user) redirect("/login");
  const u = session.user as any;
  if (u.role === "CLIENT" || !u.companyId) return null;
  return { id: u.id as string, email: String(u.email ?? ""), role: u.role as string, companyId: u.companyId as string };
}

const dateOrNull = (v: FormDataEntryValue | null) => { const s = String(v ?? "").trim(); if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null; const d = new Date(s + "T00:00:00Z"); return Number.isNaN(d.getTime()) ? null : d; };
const safeUrl = (v: FormDataEntryValue | null) => { const s = String(v ?? "").trim().slice(0, 400); try { const u = new URL(s); return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null; } catch { return null; } };

export async function saveLicencePlan(_prev: { error?: string; saved?: boolean } | undefined, formData: FormData): Promise<{ error?: string; saved?: boolean }> {
  const u = await staff();
  if (!u || (u.role !== "ADMIN" && u.role !== "MANAGER")) return { error: "Only an Admin or Manager can add schemes." };
  const councilName = String(formData.get("councilName") ?? "").trim().slice(0, 120);
  const councilCode = String(formData.get("councilCode") ?? "").trim().slice(0, 20) || null;
  const kind = String(formData.get("kind") ?? ""), status = String(formData.get("status") ?? "");
  if (councilName.length < 2) return { error: "Type the council's name." };
  if (!(PLAN_KINDS as readonly string[]).includes(kind)) return { error: "Choose the kind of scheme." };
  if (!(PLAN_STATUSES as readonly string[]).includes(status)) return { error: "Choose where the scheme is up to." };
  const wards = splitWards(String(formData.get("wards") ?? "")).join(", ").slice(0, 2000);
  const startDate = dateOrNull(formData.get("startDate")), endDate = dateOrNull(formData.get("endDate"));
  if (startDate && endDate && endDate < startDate) return { error: "The end date is before the start date." };
  if (await prisma.councilLicencePlan.count({ where: { companyId: u.companyId } }) >= 100) return { error: "That is a lot of schemes. Remove some that have finished first." };
  const note = String(formData.get("note") ?? "").trim().slice(0, 300) || null;
  await prisma.councilLicencePlan.create({ data: { companyId: u.companyId, councilName, councilCode, kind, status, wards, startDate, endDate, url: safeUrl(formData.get("url")), note, createdById: u.id } });
  await logAuditEvent({ companyId: u.companyId, userId: u.id, userEmail: u.email, action: "licence_plan.create", entityType: "CouncilLicencePlan", entityId: councilName, description: `Added a ${kind} licensing scheme for ${councilName}` });
  revalidatePath("/dashboard/settings/schemes");
  return { saved: true };
}

export async function deleteLicencePlan(formData: FormData): Promise<void> {
  const u = await staff();
  if (!u || (u.role !== "ADMIN" && u.role !== "MANAGER")) return;
  const id = String(formData.get("id") ?? "");
  await prisma.councilLicencePlan.deleteMany({ where: { id, companyId: u.companyId } });
  revalidatePath("/dashboard/settings/schemes");
}
