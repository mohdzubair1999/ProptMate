"use server";

import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { getStripe } from "@/lib/stripe";
import { isUnlimited, startRun, refundRun, packSize, MAX_PHOTOS_PER_RUN, type Db } from "@/lib/detailedCredits";

const db = prisma as unknown as Db;

async function who() {
  const session = await getSession();
  if (!session?.user) redirect("/login");
  const u = session.user as any;
  if (u.role === "CLIENT" || !u.companyId) return null;
  return { id: u.id as string, email: u.email as string, role: u.role as string, companyId: u.companyId as string };
}

export type DetailedAccess = { unlimited: boolean; left: number; maxPhotos: number; canBuy: boolean; packSize: number };

// What this person may do: unlimited (the owner), or a number of detailed analyses left.
export async function getDetailedAccess(): Promise<DetailedAccess> {
  const u = await who();
  const none = { unlimited: false, left: 0, maxPhotos: MAX_PHOTOS_PER_RUN, canBuy: false, packSize: packSize() };
  if (!u) return none;
  const co = await prisma.company.findUnique({ where: { id: u.companyId }, select: { detailedCredits: true, subscriptionStatus: true } });
  if (!co) return none;
  return { unlimited: isUnlimited(u.email, co.subscriptionStatus), left: co.detailedCredits, maxPhotos: MAX_PHOTOS_PER_RUN, canBuy: u.role === "ADMIN" && !!process.env.STRIPE_PRICE_DETAILED_PACK && !!process.env.STRIPE_SECRET_KEY, packSize: packSize() };
}

export type StartAnswer = { ok: true; left: number; unlimited: boolean } | { ok: false; error: string; code: string; left: number };

// Called once when the button is pressed, before any photo is sent. Takes one of the company's detailed analyses (unless the account is unlimited).
export async function startDetailedAnalysis(runId: string, photos: number): Promise<StartAnswer> {
  const u = await who();
  if (!u) return { ok: false, error: "Your account isn't linked to a company yet.", code: "no_company", left: 0 };
  const co = await prisma.company.findUnique({ where: { id: u.companyId }, select: { subscriptionStatus: true, detailedCredits: true } });
  if (!co) return { ok: false, error: "Company not found", code: "no_company", left: 0 };
  if (isUnlimited(u.email, co.subscriptionStatus)) return { ok: true, left: co.detailedCredits, unlimited: true };
  const r = await startRun(db, { companyId: u.companyId, runId, photos });
  if (r.ok) return { ok: true, left: r.left, unlimited: false };
  const error = r.code === "no_credits" ? "You have used all your detailed analyses. Use the quick analysis, or buy more under Settings, Billing." : r.code === "too_many_photos" ? `A detailed analysis takes up to ${MAX_PHOTOS_PER_RUN} photos. Choose fewer photos, or use the quick analysis.` : "That could not be started. Please try again.";
  return { ok: false, error, code: r.code, left: r.left };
}

// A detailed analysis that gave nothing back (every batch failed) is not charged.
export async function finishDetailedAnalysis(runId: string, gotResults: boolean): Promise<{ refunded: boolean }> {
  const u = await who();
  if (!u || gotResults) return { refunded: false };
  return { refunded: await refundRun(db, { companyId: u.companyId, runId }) };
}

// More detailed analyses, bought as a pack through Stripe. Only an Admin of the company.
export async function buyDetailedPack(): Promise<{ url?: string; error?: string }> {
  const u = await who();
  if (!u || u.role !== "ADMIN") return { error: "Only an Admin can buy more." };
  const price = process.env.STRIPE_PRICE_DETAILED_PACK;
  if (!price || !process.env.STRIPE_SECRET_KEY) return { error: "Buying more is not switched on yet." };
  const co = await prisma.company.findUnique({ where: { id: u.companyId }, select: { stripeCustomerId: true } });
  const base = process.env.NEXT_PUBLIC_APP_URL || "";
  const credits = packSize();
  try {
    const s = await getStripe().checkout.sessions.create({
      mode: "payment",
      line_items: [{ price, quantity: 1 }],
      ...(co?.stripeCustomerId ? { customer: co.stripeCustomerId } : { customer_email: u.email || undefined }),
      metadata: { companyId: u.companyId, kind: "detailed_pack", credits: String(credits) },
      success_url: `${base}/dashboard/settings/billing?detailed=paid`,
      cancel_url: `${base}/dashboard/settings/billing`,
    });
    return s.url ? { url: s.url } : { error: "Could not start the payment." };
  } catch {
    return { error: "Could not start the payment. Please try again." };
  }
}
