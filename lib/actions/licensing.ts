"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rateLimit";
import { logAuditEvent } from "@/lib/auditLog";
import { cleanBand } from "@/lib/licensing/landlordRegister";
import { lookupProperty, UK_POSTCODE, type Lookup } from "@/lib/propertyLookup";
import { findByPostcode, searchPlaces, narrow, postcodeIn, type Candidate, type Place } from "@/lib/addressFinder";
import { parseLicenceForm } from "@/lib/licensing/parse";
import { assessRequirements, LICENCE_LABELS, type LicenceType } from "@/lib/licensing/rules";
import { nationOf } from "@/lib/licensing/countries";
import { schemeCountsFor, syncSchemeReports } from "@/lib/licensing/schemeReports";
import type { SchemeCounts } from "@/lib/licensing/advanced";
import { buildCouncilGuide, type CouncilGuide } from "@/lib/licensing/councilGuide";
import { plansTouching } from "@/lib/licensing/plansTouching";
import type { Notice } from "@/lib/licensing/upcoming";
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

export type FinderAnswer = { error?: string; postcode?: string | null; candidates?: Candidate[]; places?: Place[]; sources?: { name: string; ok: boolean; note?: string }[]; complete?: boolean; total?: number; licensed?: number; note?: string };

// "Type a postcode or part of an address": a postcode gives every address on it (each with its licence and energy rating where known), anything else gives places to choose from.
export async function findAddresses(query: string): Promise<FinderAnswer> {
  let u;
  try { u = await requireStaff(); } catch (e: any) { return { error: e.message }; }
  const q = String(query ?? "").trim().slice(0, 160);
  if (q.length < 3) return {};
  const rl = await checkRateLimit(`finder:${u.id}`, 60, 60).catch(() => ({ allowed: true }));
  if (!rl.allowed) return { error: "That is a lot of searches. Try again in a little while." };
  const pc = postcodeIn(q);
  if (!pc) { const r = await searchPlaces(q); return { places: r.places, note: r.note }; }
  const [registers, own] = await Promise.all([
    prisma.licenceRegister.findMany({ where: { companyId: u.companyId }, select: { name: true, councilCode: true, csv: true }, take: 25 }),
    prisma.property.findMany({ where: { companyId: u.companyId, postcode: { contains: pc.split(" ")[0], mode: "insensitive" } }, select: { id: true, address: true, postcode: true, city: true }, take: 400 }),
  ]);
  const r = await findByPostcode({ postcode: pc, registers, own });
  const all = r.candidates;
  const shown = narrow(all, q, r.postcode).slice(0, 400);
  return { postcode: r.postcode, candidates: shown, sources: r.sources, complete: r.complete, total: all.length, licensed: all.filter((c) => c.licence).length };
}

const snapshot = (l: Lookup, miss: string | null = null) => JSON.stringify({ miss, epc: l.epc, area: l.area, sales: l.sales.slice(0, 10), register: l.register, sources: l.sources }).slice(0, 20000);

type Staff = { id: string; email: string; companyId: string };
type Registers = { name: string; councilCode: string | null; csv: string }[];

// Looks one saved property up and stores what was found; a licence is recorded only if the council's open register lists one and none is recorded yet.
async function refreshOne(u: Staff, p: { id: string; address: string; city: string | null; postcode: string | null; country: string | null; licenceType: string | null; licenceNumber: string | null; licenceExpiry: Date | null }, registers: Registers): Promise<boolean> {
  const l = await lookupProperty({ address: `${p.address}${p.city ? ", " + p.city : ""}`, postcode: p.postcode, country: p.country, registers });
  const fill = !p.licenceType && !p.licenceNumber && !p.licenceExpiry && l.register;
  const found = !!(l.localAuthority || l.epc || l.area);
  const hasPc = UK_POSTCODE.test((p.postcode ?? "").trim()) || /[A-Za-z]{1,2}\d[A-Za-z\d]?\s*\d[A-Za-z]{2}\s*$/.test(p.address.trim());
  // why nothing came back, so the list can say what to do: a missing postcode is the usual reason; otherwise the services did not know the address (or were busy)
  const miss = found ? null : (!p.country || p.country.startsWith("GB")) && !hasPc ? "no_postcode" : "not_found";
  await prisma.property.update({ where: { id: p.id }, data: {
    lookupData: snapshot(l, miss), lookupAt: new Date(),
    ...(l.country && !p.country ? { country: l.country } : {}),
    ...(l.localAuthority ? { localAuthority: l.localAuthority, localAuthorityCode: l.localAuthorityCode } : {}),
    ...(fill && l.register ? { licenceNumber: l.register.number, licenceStart: l.register.startIso ? new Date(l.register.startIso) : null, licenceExpiry: l.register.expiryIso ? new Date(l.register.expiryIso) : null, licenceMaxOccupants: l.register.maxOccupants, licenceSource: "register", licenceReminderStage: 0 } : {}),
  } });
  await logAuditEvent({ companyId: u.companyId, userId: u.id, userEmail: u.email, action: "property.lookup", entityType: "Property", entityId: p.id, description: `Looked up ${p.address}` });
  return found;
}

const LOOKUP_SELECT = { id: true, address: true, city: true, postcode: true, country: true, licenceType: true, licenceNumber: true, licenceExpiry: true } as const;
const registersOf = (u: Staff) => prisma.licenceRegister.findMany({ where: { companyId: u.companyId }, select: { name: true, councilCode: true, csv: true }, take: 25 });

// Looks the saved property up again, stores what was found and, if the council's open register lists a licence and none is recorded yet, records it.
export async function refreshLookup(formData: FormData): Promise<void> {
  const u = await requireStaff();
  const id = String(formData.get("propertyId") || "");
  const p = await prisma.property.findFirst({ where: { id, companyId: u.companyId }, select: LOOKUP_SELECT });
  if (!p) return;
  const rl = await checkRateLimit(`lookup:${u.id}`, 30, 60).catch(() => ({ allowed: true }));
  if (!rl.allowed) return;
  await refreshOne(u, p, await registersOf(u));
  revalidatePath(`/dashboard/properties/${p.id}`);
}

export type BulkLookup = { error?: string; done: number; found: number; remaining: number };

// "Look up all": works through the company's properties that have no saved look-up yet, a few at a time so each press stays quick.
// The button calls this again until nothing is left. Only the signed-in company's own properties are ever touched.
export async function lookupMissing(retryBefore?: string): Promise<BulkLookup> {
  let u: Staff;
  try { u = await requireStaff(); } catch (e: any) { return { error: e.message, done: 0, found: 0, remaining: 0 }; }
  const rl = await checkRateLimit(`bulklookup:${u.id}`, 40, 600).catch(() => ({ allowed: true }));
  if (!rl.allowed) return { error: "That is a lot of look-ups. Try again in a few minutes.", done: 0, found: 0, remaining: 0 };
  const cutoff = retryBefore && !Number.isNaN(Date.parse(retryBefore)) ? new Date(retryBefore) : null;
  // with a cutoff (the "Try again" press) the ones that found nothing are tried once more, each at most once per press
  const where = { companyId: u.companyId, archivedAt: null, OR: [...(cutoff ? [{ lookupData: { contains: '"miss":"' }, lookupAt: { lt: cutoff } }] : []), { lookupAt: null }, { lookupData: null }, { lookupData: { not: { contains: '"area":' } } }] };
  const batch = await prisma.property.findMany({ where, select: LOOKUP_SELECT, orderBy: { id: "asc" }, take: 3 });
  const registers = await registersOf(u);
  let firstError: string | null = null;
  const results = await Promise.all(batch.map((p) => refreshOne(u, p, registers).catch((e: any) => { firstError = firstError ?? String(e?.message ?? e).slice(0, 160); return false; })));
  const found = results.filter(Boolean).length;
  const remaining = await prisma.property.count({ where });
  revalidatePath("/dashboard/licensing");
  // if every property in the batch threw, say so, so the button can stop and show the reason instead of repeating
  if (batch.length > 0 && firstError && results.every((r) => r === false) && remaining >= batch.length) return { error: `The look-up could not run: ${firstError}`, done: 0, found: 0, remaining };
  return { done: batch.length, found, remaining };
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

// Saves the landlord-register entry and the council tax band noted for one property. Only the signed-in company's own property can be changed.
export async function saveRegisterInfo(_prev: { error?: string; saved?: boolean } | undefined, formData: FormData): Promise<{ error?: string; saved?: boolean }> {
  let u;
  try { u = await requireStaff(); } catch (e: any) { return { error: e.message }; }
  const id = String(formData.get("propertyId") || "");
  const p = await prisma.property.findFirst({ where: { id, companyId: u.companyId }, select: { id: true, address: true } });
  if (!p) return { error: "Property not found." };
  const rawBand = String(formData.get("councilTaxBand") || "").trim();
  const band = cleanBand(rawBand);
  if (rawBand && !band) return { error: "Council tax band must be a letter from A to I." };
  const rawDate = String(formData.get("prsRegisteredAt") || "").trim();
  let when: Date | null = null;
  if (rawDate) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) return { error: "Enter the registration date as a date." };
    when = new Date(`${rawDate}T00:00:00Z`);
    if (Number.isNaN(when.getTime()) || when.getUTCFullYear() < 2026 || when.getTime() > Date.now() + 86400000) return { error: "The registration date cannot be in the future or before December 2026." };
  }
  const ref = String(formData.get("prsReference") || "").trim().slice(0, 60) || null;
  await prisma.property.update({ where: { id: p.id }, data: { councilTaxBand: band, prsRegisteredAt: when, prsReference: when ? ref : null } });
  await logAuditEvent({ companyId: u.companyId, userId: u.id, userEmail: u.email, action: "property.register_updated", entityType: "Property", entityId: p.id, description: `Updated landlord register and council tax band for ${p.address}` });
  revalidatePath(`/dashboard/properties/${p.id}`);
  revalidatePath("/dashboard/licensing");
  return { saved: true };
}

export type QuickCheck = { lookup: Lookup; reports: SchemeCounts | null; notices: Notice[]; needs: { label: string; level: "required" | "may_apply" | "not_indicated"; reason: string }[]; nation: string };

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
  const notices = await plansTouching(u0.companyId, { councilCode: r.data.localAuthorityCode, council: r.data.localAuthority, ward: r.data.area?.ward ?? null });
  return { result: { lookup: r.data, reports, notices, nation, needs: reqs.map((q) => ({ label: LICENCE_LABELS[q.type as LicenceType] ?? q.type, level: q.level, reason: q.reason })) } };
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
