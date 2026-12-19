"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rateLimit";
import { logAuditEvent } from "@/lib/auditLog";
import { lookupProperty, type Lookup } from "@/lib/propertyLookup";
import { parseLicenceForm } from "@/lib/licensing/parse";
import { assessRequirements, LICENCE_LABELS, type LicenceType } from "@/lib/licensing/rules";
import { nationOf } from "@/lib/licensing/countries";
import { schemeCountsFor, syncSchemeReports } from "@/lib/licensing/schemeReports";
import type { SchemeCounts } from "@/lib/licensing/advanced";
import { buildCouncilGuide, type CouncilGuide } from "@/lib/licensing/councilGuide";
import { recordAiUsage } from "@/lib/aiUsage";

async function requireStaff() {
  const session = await getSession();
  if (!session?.user) redirect("/login");
  const u = session.user as any;
  if (u.role === "CLIENT") throw new Error("Not allowed");
  if (!u.companyId) throw new Error("Your account isn't linked to a company yet.");
  return { id: u.id as string, email: u.email as string, companyId: u.companyId as string };
}

// For the "Add property" form: looks an address up and hands the result back. Nothing is saved here.
export async function lookupAddress(address: string, postcode: string, country: string): Promise<{ error?: string; data?: Lookup }> {
  let u;
  try { u = await requireStaff(); } catch (e: any) { return { error: e.message }; }
  if (typeof address !== "string" || address.trim().length < 3) return { error: "Type the address first." };
  const rl = await checkRateLimit(`lookup:${u.id}`, 30, 60).catch(() => ({ allowed: true }));
  if (!rl.allowed) return { error: "That is a lot of lookups. Try again in a little while." };
  const registers = await prisma.licenceRegister.findMany({ where: { companyId: u.companyId }, select: { name: true, councilCode: true, csv: true }, take: 25 });
  return { data: await lookupProperty({ address: String(address).slice(0, 200), postcode: String(postcode ?? "").slice(0, 12), country: String(country ?? "").slice(0, 10) || null, registers }) };
}

const snapshot = (l: Lookup) => JSON.stringify({ epc: l.epc, sales: l.sales.slice(0, 10), register: l.register, sources: l.sources }).slice(0, 20000);

// Looks the saved property up again, stores what was found and, if the council's open register lists a licence and none is recorded yet, records it.
export async function refreshLookup(formData: FormData): Promise<void> {
  const u = await requireStaff();
  const id = String(formData.get("propertyId") || "");
  const p = await prisma.property.findFirst({ where: { id, companyId: u.companyId } });
  if (!p) return;
  const rl = await checkRateLimit(`lookup:${u.id}`, 30, 60).catch(() => ({ allowed: true }));
  if (!rl.allowed) return;
  const registers = await prisma.licenceRegister.findMany({ where: { companyId: u.companyId }, select: { name: true, councilCode: true, csv: true }, take: 25 });
  const l = await lookupProperty({ address: `${p.address}${p.city ? ", " + p.city : ""}`, postcode: p.postcode, country: p.country, registers });
  const fill = !p.licenceType && !p.licenceNumber && !p.licenceExpiry && l.register;
  await prisma.property.update({ where: { id: p.id }, data: {
    lookupData: snapshot(l), lookupAt: new Date(),
    ...(l.country && !p.country ? { country: l.country } : {}),
    ...(l.localAuthority ? { localAuthority: l.localAuthority, localAuthorityCode: l.localAuthorityCode } : {}),
    ...(fill && l.register ? { licenceNumber: l.register.number, licenceStart: l.register.startIso ? new Date(l.register.startIso) : null, licenceExpiry: l.register.expiryIso ? new Date(l.register.expiryIso) : null, licenceMaxOccupants: l.register.maxOccupants, licenceSource: "register", licenceReminderStage: 0 } : {}),
  } });
  await logAuditEvent({ companyId: u.companyId, userId: u.id, userEmail: u.email, action: "property.lookup", entityType: "Property", entityId: p.id, description: `Looked up ${p.address}` });
  revalidatePath(`/dashboard/properties/${p.id}`);
}

export async function saveLicence(_prev: { error?: string; saved?: boolean } | undefined, formData: FormData): Promise<{ error?: string; saved?: boolean }> {
  let u;
  try { u = await requireStaff(); } catch (e: any) { return { error: e.message }; }
  const id = String(formData.get("propertyId") || "");
  const p = await prisma.property.findFirst({ where: { id, companyId: u.companyId }, select: { id: true, address: true, localAuthorityCode: true, licenceExpiry: true, licenceReminderStage: true, licenceType: true, licenceNumber: true, licenceSource: true } });
  if (!p) return { error: "Property not found." };
  const parsed = parseLicenceForm(formData);
  if (!parsed.ok) return { error: parsed.error };
  const d = parsed.data;
  // a changed expiry date starts the reminders again
  const sameExpiry = (p.licenceExpiry?.getTime() ?? null) === (d.licenceExpiry?.getTime() ?? null);
  await prisma.property.update({ where: { id: p.id }, data: { ...d, ...(sameExpiry && p.licenceNumber === d.licenceNumber && p.licenceType === d.licenceType ? {} : { licenceSource: "manual" }), ...(sameExpiry ? {} : { licenceReminderStage: 0 }) } });
  await syncSchemeReports(u.companyId, p.localAuthorityCode, d.councilAdditionalScheme, d.councilSelectiveScheme);
  await logAuditEvent({ companyId: u.companyId, userId: u.id, userEmail: u.email, action: "property.licence_updated", entityType: "Property", entityId: p.id, description: `Updated licence details for ${p.address}` });
  revalidatePath(`/dashboard/properties/${p.id}`);
  return { saved: true };
}

export type QuickCheck = { lookup: Lookup; reports: SchemeCounts | null; needs: { label: string; level: "required" | "may_apply" | "not_indicated"; reason: string }[]; nation: string };

// Looks any address up and says what licence it is likely to need. Nothing is saved. The household facts are optional: the more that is
// given, the firmer the answer, and where they are missing the answer says "may apply" and asks for them. A council's additional or selective
// scheme is only applied when the person confirms it: there is no national list of schemes, so none is ever assumed.
export async function quickLicenceCheck(input: { address: string; postcode: string; country: string; occupants?: string; households?: string; shared?: boolean; storeys?: string; converted?: boolean; additionalScheme?: boolean; selectiveScheme?: boolean }): Promise<{ error?: string; result?: QuickCheck }> {
  let u0;
  try { u0 = await requireStaff(); } catch (e: any) { return { error: e.message }; }
  const r = await lookupAddress(input.address, input.postcode, input.country);
  if (r.error || !r.data) return { error: r.error ?? "Nothing came back. Check the address and try again." };
  const num = (v?: string) => { const n = parseInt(String(v ?? "").trim(), 10); return Number.isFinite(n) && n >= 0 && n < 100 ? n : null; };
  const country = r.data.country ?? (String(input.country || "") || null);
  const nation = nationOf(country);
  const reqs = assessRequirements({ nation, occupants: num(input.occupants), households: num(input.households), sharedFacilities: !!input.shared, storeys: num(input.storeys), convertedBuilding: !!input.converted, councilAdditionalScheme: !!input.additionalScheme, councilSelectiveScheme: !!input.selectiveScheme });
  const reports = await schemeCountsFor(r.data.localAuthorityCode, u0.companyId);
  return { result: { lookup: r.data, reports, nation, needs: reqs.map((q) => ({ label: LICENCE_LABELS[q.type as LicenceType] ?? q.type, level: q.level, reason: q.reason })) } };
}

// The council's OWN list of what to send with an HMO licence application, read from the council's web page (see lib/licensing/councilGuide.ts).
// Public information, so it is kept once for everyone and re-read after 30 days; a council whose page could not be read is retried after 3 days.
// Only for HMO licences in England and Wales, where GOV.UK hands the application on to the council.
export async function getCouncilApplyGuide(input: { council: string | null; code: string | null; type: string; nation: string }): Promise<{ guide: CouncilGuide | null; checkedAt: string | null }> {
  let u;
  try { u = await requireStaff(); } catch { return { guide: null, checkedAt: null }; }
  const council = typeof input?.council === "string" ? input.council.trim().slice(0, 120) : "";
  const hmo = input?.type === "mandatory_hmo" || input?.type === "additional_hmo" || input?.type === "s257_hmo";
  if (!council || !hmo || (input.nation !== "england" && input.nation !== "wales")) return { guide: null, checkedAt: null };
  const code = typeof input.code === "string" && /^[A-Z]\d{8}$/.test(input.code) ? input.code : null;
  const key = (code ?? council.toLowerCase()).slice(0, 120);
  const row = await prisma.councilApplyGuide.findUnique({ where: { key_kind: { key, kind: "hmo" } } }).catch(() => null);
  const DAY = 86_400_000;
  if (row) {
    let docs: CouncilGuide["documents"] = [];
    try { const p = JSON.parse(row.documents); if (Array.isArray(p)) docs = p; } catch { docs = []; }
    const age = Date.now() - row.fetchedAt.getTime();
    if (docs.length >= 3 && age < 30 * DAY) return { guide: { pageUrl: row.pageUrl ?? "", applyUrl: row.applyUrl, fee: row.fee, documents: docs }, checkedAt: row.fetchedAt.toISOString() };
    if (docs.length < 3 && age < 3 * DAY) return { guide: null, checkedAt: null };
  }
  const rl = await checkRateLimit(`council-guide:${u.id}`, 10, 60).catch(() => ({ allowed: true }));
  if (!rl.allowed) return { guide: null, checkedAt: null };
  const r = await buildCouncilGuide(council);
  if (r.ok) await recordAiUsage(u.companyId, "council-apply-guide");
  const data = r.ok
    ? { pageUrl: r.guide.pageUrl, applyUrl: r.guide.applyUrl, fee: r.guide.fee, documents: JSON.stringify(r.guide.documents), fetchedAt: new Date() }
    : { pageUrl: null, applyUrl: null, fee: null, documents: "[]", fetchedAt: new Date() };
  await prisma.councilApplyGuide.upsert({ where: { key_kind: { key, kind: "hmo" } }, create: { key, kind: "hmo", ...data }, update: data }).catch(() => undefined);
  return r.ok ? { guide: r.guide, checkedAt: data.fetchedAt.toISOString() } : { guide: null, checkedAt: null };
}
