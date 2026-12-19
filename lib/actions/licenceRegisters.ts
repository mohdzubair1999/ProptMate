"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { fetchPublicText } from "@/lib/safeFetch";
import { readCsv } from "@/lib/hmoRegister";
import { registerText } from "@/lib/xlsxRead";
import { isPdf, readRegisterPdf, PDF_SUFFIX } from "@/lib/registerFromPdf";
import { recordAiUsage } from "@/lib/aiUsage";
import { findRegisterLinks, looksLikeHtml } from "@/lib/registerLinks";
import { checkRateLimit } from "@/lib/rateLimit";
import { lookupProperty } from "@/lib/propertyLookup";
import { logAuditEvent } from "@/lib/auditLog";

const MAX = 6_000_000;
async function requireAdmin() {
  const session = await getSession();
  if (!session?.user) redirect("/login");
  const u = session.user as any;
  if (u.role !== "ADMIN" && u.role !== "MANAGER") throw new Error("Only an Admin or Manager can manage licence registers.");
  if (!u.companyId) throw new Error("Your account isn't linked to a company yet.");
  return { id: u.id as string, email: u.email as string, companyId: u.companyId as string };
}

// Turns what was uploaded or fetched into CSV text: a CSV or Excel file is read directly, and a PDF is read by the AI (rate limited and counted).
async function toRegisterText(bytes: Buffer, u: { id: string; companyId: string }): Promise<{ ok: true; text: string; fromPdf: boolean } | { ok: false; error: string }> {
  if (isPdf(bytes)) {
    const rl = await checkRateLimit(`register-pdf:${u.id}`, 6, 60).catch(() => ({ allowed: true }));
    if (!rl.allowed) return { ok: false, error: "Several PDFs were read just now. Try again in a little while." };
    const r = await readRegisterPdf(bytes);
    if (!r.ok) return r;
    await recordAiUsage(u.companyId, "read-register-pdf", 1);
    return { ok: true, text: r.csv, fromPdf: true };
  }
  const got = registerText(bytes);
  return got.ok ? { ok: true, text: got.text, fromPdf: false } : got;
}

// A web address can be the register file itself, or the council's PAGE that links to it. For a page, the most likely register link is found,
// downloaded and read; the next best is tried if the first does not turn out to be a register.
async function fetchRegisterFrom(url: string, u: { id: string; companyId: string }): Promise<{ ok: true; text: string; fromPdf: boolean } | { ok: false; error: string }> {
  const r = await fetchPublicText(url);
  if (!r.ok) return r;
  const bytes = r.bytes ?? Buffer.from(r.text);
  const isPageLike = !isPdf(bytes) && !(bytes.length > 4 && bytes.readUInt32LE(0) === 0x04034b50) && looksLikeHtml(r.text);
  if (!isPageLike) return toRegisterText(bytes, u);
  const links = findRegisterLinks(r.text, url);
  if (links.length === 0) return { ok: false, error: "That page has no register file I can read (a PDF, CSV or Excel link). Some councils only share the register on request or through an online search. Open the page, download the file yourself and upload it here." };
  let last = "That page's register link could not be read.";
  for (const l of links.slice(0, 3)) {
    const f = await fetchPublicText(l.url);
    if (!f.ok) { last = f.error; continue; }
    const got = await toRegisterText(f.bytes ?? Buffer.from(f.text), u);
    if (!got.ok) { last = got.error; continue; }
    const rows = readCsv(got.text);
    if (rows.length >= 2 && (rows[0] ?? []).some((h) => /address|premises|property/i.test(h))) return got;
    last = "The file on that page does not look like a register.";
  }
  return { ok: false, error: last };
}

// A register can come as an uploaded CSV file or as a web address to fetch it from. Either way it is read once to check it has an address column.
export async function saveRegister(_prev: { error?: string; saved?: string } | undefined, formData: FormData): Promise<{ error?: string; saved?: string }> {
  let u;
  try { u = await requireAdmin(); } catch (e: any) { return { error: e.message }; }
  const name = String(formData.get("name") || "").trim().slice(0, 80);
  if (!name) return { error: "Give the register a name, for example the council's name." };
  const code = String(formData.get("councilCode") || "").trim().toUpperCase();
  if (code && !/^[A-Z]\d{8}$/.test(code)) return { error: "A council code looks like E09000007. Leave it empty to check every property." };
  const url = String(formData.get("url") || "").trim();
  const file = formData.get("file");
  let text = "", fromPdf = false;
  if (file instanceof File && file.size > 0) {
    if (file.size > MAX) return { error: "That file is too large (6 MB is the limit)." };
    const got = await toRegisterText(Buffer.from(await file.arrayBuffer()), u);
    if (!got.ok) return { error: got.error };
    text = got.text; fromPdf = got.fromPdf;
  } else if (url) {
    const got = await fetchRegisterFrom(url, u);
    if (!got.ok) return { error: got.error };
    text = got.text; fromPdf = got.fromPdf;
  } else return { error: "Choose a CSV file or enter its web address." };
  const rows = readCsv(text);
  const header = (rows[0] ?? []).map((h) => h.toLowerCase());
  if (rows.length < 2 || !header.some((h) => /address|premises|property/.test(h))) return { error: "That doesn't look like a register: it needs a header row with an address column. Check the first row holds the column names." };
  if ((await prisma.licenceRegister.count({ where: { companyId: u.companyId } })) >= 25) return { error: "You have 25 registers. Remove one you no longer need." };
  await prisma.licenceRegister.create({ data: { companyId: u.companyId, name: fromPdf && !name.endsWith(PDF_SUFFIX) ? (name.slice(0, 80 - PDF_SUFFIX.length) + PDF_SUFFIX) : name, councilCode: code || null, sourceUrl: !(file instanceof File && file.size > 0) && url ? url : null, csv: text.slice(0, MAX), rowCount: rows.length - 1, createdById: u.id } });
  await logAuditEvent({ companyId: u.companyId, userId: u.id, userEmail: u.email, action: "licence_register.added", entityType: "LicenceRegister", entityId: name, description: `Added licence register "${name}" (${rows.length - 1} rows)` });
  revalidatePath("/dashboard/settings/registers");
  return { saved: fromPdf ? `Added "${name}" with ${rows.length - 1} entries read from the PDF. The AI copied the table, so please check a few lines against the original PDF.` : `Added "${name}" with ${rows.length - 1} entries.` };
}

export async function refreshRegister(formData: FormData): Promise<void> {
  const u = await requireAdmin();
  const r = await prisma.licenceRegister.findFirst({ where: { id: String(formData.get("id") || ""), companyId: u.companyId }, select: { id: true, sourceUrl: true } });
  if (!r?.sourceUrl) return;
  const conv = await fetchRegisterFrom(r.sourceUrl, u);
  if (!conv.ok) return;
  const rows = readCsv(conv.text);
  if (rows.length < 2) return;
  await prisma.licenceRegister.update({ where: { id: r.id }, data: { csv: conv.text.slice(0, MAX), rowCount: rows.length - 1 } });
  revalidatePath("/dashboard/settings/registers");
}

export async function deleteRegister(formData: FormData): Promise<void> {
  const u = await requireAdmin();
  await prisma.licenceRegister.deleteMany({ where: { id: String(formData.get("id") || ""), companyId: u.companyId } });
  revalidatePath("/dashboard/settings/registers");
}

// A one-click check that the outside services answer, run with a well-known public address. It changes nothing and saves nothing.
export type CheckLine = { name: string; ok: boolean; note: string };
export async function checkLookups(): Promise<{ lines: CheckLine[] } | { error: string }> {
  let u;
  try { u = await requireAdmin(); } catch (e: any) { return { error: e.message }; }
  const rl = await checkRateLimit(`lookup-check:${u.id}`, 6, 60).catch(() => ({ allowed: true }));
  if (!rl.allowed) return { error: "That was checked a moment ago. Try again in a minute." };
  const out = await lookupProperty({ address: "10 Downing Street", postcode: "SW1A 2AA", country: "GB-ENG" }, fetch, { EPC_API_KEY: process.env.EPC_API_KEY, EPC_API_EMAIL: process.env.EPC_API_EMAIL });
  const lines: CheckLine[] = out.sources.map((s) => ({ name: s.name, ok: s.ok, note: s.note ?? (s.ok ? "working" : "not answering") }));
  lines.push({ name: "Council register web addresses", ok: true, note: "checked when you add or refresh a register" });
  return { lines };
}
