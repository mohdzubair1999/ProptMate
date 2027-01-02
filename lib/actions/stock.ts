"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { getStripe } from "@/lib/stripe";
import { checkRateLimit } from "@/lib/rateLimit";
import { logAuditEvent } from "@/lib/auditLog";
import { isUnlimited } from "@/lib/detailedCredits";
import { applyMovement, cleanQty, cleanCost, KINDS_STAFF, KINDS_MANAGER, type Db } from "@/lib/stock/ledger";
import { stockAccess, isStockPlan, STOCK_PLANS, STOCK_TRIAL_DAYS, limitText, type StockPlanKey } from "@/lib/stock/plans";
import { parseStockCsv } from "@/lib/stock/importCsv";
import { restockNeeds, plannedMoves } from "@/lib/stock/reports";

export type StockState = { error?: string; message?: string; saved?: boolean } | undefined;

// Who is asking, what their company may do, and whether they may change the catalogue (Admin or Manager) or only move stock.
async function ctx() {
  const session = await getSession();
  if (!session?.user) redirect("/login");
  const u = session.user as any;
  if (u.role === "CLIENT" || !u.companyId) throw new Error("Not allowed");
  const co = await prisma.company.findUnique({ where: { id: u.companyId }, select: { subscriptionStatus: true, stockPlan: true, stockStatus: true, stripeCustomerId: true } });
  if (!co) throw new Error("Not allowed");
  const access = stockAccess({ plan: co.stockPlan, status: co.stockStatus, unlimited: isUnlimited(u.email, co.subscriptionStatus) });
  return { id: u.id as string, email: u.email as string, role: u.role as string, companyId: u.companyId as string, manager: u.role === "ADMIN" || u.role === "MANAGER", access, stripeCustomerId: co.stripeCustomerId };
}
const off = "Stock is not switched on for this company yet.";
const text = (fd: FormData, k: string, n: number) => String(fd.get(k) ?? "").trim().slice(0, n);
const touch = () => { revalidatePath("/dashboard/stock"); revalidatePath("/dashboard/stock/stores"); };
const upgrade = (what: string, max: number, plan: StockPlanKey | null) => `Your ${plan ? STOCK_PLANS[plan].label : "current"} plan holds up to ${limitText(max)} ${what}. Upgrade on the Stock page to add more.`;

export async function saveItem(_p: StockState, fd: FormData): Promise<StockState> {
  let u; try { u = await ctx(); } catch (e: any) { return { error: e.message }; }
  if (!u.access.on) return { error: off };
  if (!u.manager) return { error: "Only an Admin or Manager can change the item list." };
  const id = text(fd, "id", 40);
  const name = text(fd, "name", 120);
  if (!name) return { error: "Give the item a name." };
  const kindRaw = text(fd, "kind", 10); const kind = ["supply", "part", "tool"].includes(kindRaw) ? kindRaw : "supply";
  const reorderRaw = text(fd, "reorderLevel", 20); const reorderLevel = reorderRaw === "" ? null : cleanQty(reorderRaw);
  if (reorderRaw !== "" && (reorderLevel === null || reorderLevel < 0)) return { error: "The reorder level must be a number, 0 or more." };
  const data = { name, sku: text(fd, "sku", 60) || null, kind, unit: text(fd, "unit", 20) || "each", reorderLevel, supplier: text(fd, "supplier", 80) || null, notes: text(fd, "notes", 500) || null };
  try {
    if (id) {
      const r = await prisma.stockItem.updateMany({ where: { id, companyId: u.companyId }, data });
      if (r.count !== 1) return { error: "That item could not be found." };
      await logAuditEvent({ companyId: u.companyId, userId: u.id, userEmail: u.email, action: "stock.item_updated", entityType: "StockItem", entityId: id, description: `Updated stock item ${name}` });
    } else {
      if (Number.isFinite(u.access.maxItems) && (await prisma.stockItem.count({ where: { companyId: u.companyId, archivedAt: null } })) >= u.access.maxItems) return { error: upgrade("items", u.access.maxItems, u.access.plan) };
      const it = await prisma.stockItem.create({ data: { ...data, companyId: u.companyId } });
      await logAuditEvent({ companyId: u.companyId, userId: u.id, userEmail: u.email, action: "stock.item_created", entityType: "StockItem", entityId: it.id, description: `Added stock item ${name}` });
      touch();
      return { saved: true, message: it.id };
    }
  } catch (e: any) {
    if (e?.code === "P2002") return { error: "Another item already uses that SKU." };
    return { error: "Could not save the item. Please try again." };
  }
  touch(); revalidatePath(`/dashboard/stock/items/${id}`);
  return { saved: true, message: "Saved." };
}

export async function archiveItem(fd: FormData): Promise<void> {
  const u = await ctx().catch(() => null);
  if (!u || !u.access.on || !u.manager) return;
  const id = text(fd, "id", 40);
  const r = await prisma.stockItem.updateMany({ where: { id, companyId: u.companyId }, data: { archivedAt: new Date() } });
  if (r.count === 1) await logAuditEvent({ companyId: u.companyId, userId: u.id, userEmail: u.email, action: "stock.item_archived", entityType: "StockItem", entityId: id, description: "Archived a stock item" });
  touch();
  redirect("/dashboard/stock");
}

export async function saveStore(_p: StockState, fd: FormData): Promise<StockState> {
  let u; try { u = await ctx(); } catch (e: any) { return { error: e.message }; }
  if (!u.access.on) return { error: off };
  if (!u.manager) return { error: "Only an Admin or Manager can change the stores." };
  const name = text(fd, "name", 60);
  if (!name) return { error: "Give the store a name." };
  const kindRaw = text(fd, "kind", 12); const kind = ["warehouse", "van", "site", "office"].includes(kindRaw) ? kindRaw : "warehouse";
  if (Number.isFinite(u.access.maxStores) && (await prisma.stockStore.count({ where: { companyId: u.companyId, archivedAt: null } })) >= u.access.maxStores) return { error: upgrade("stores", u.access.maxStores, u.access.plan) };
  try {
    const s = await prisma.stockStore.create({ data: { companyId: u.companyId, name, kind } });
    await logAuditEvent({ companyId: u.companyId, userId: u.id, userEmail: u.email, action: "stock.store_created", entityType: "StockStore", entityId: s.id, description: `Added store ${name}` });
  } catch (e: any) { return { error: e?.code === "P2002" ? "A store with that name already exists." : "Could not save the store." }; }
  touch();
  return { saved: true, message: "Store added." };
}

export async function archiveStore(fd: FormData): Promise<void> {
  const u = await ctx().catch(() => null);
  if (!u || !u.access.on || !u.manager) return;
  const id = text(fd, "id", 40);
  const held = await prisma.stockLevel.count({ where: { storeId: id, companyId: u.companyId, qty: { not: 0 } } });
  if (held > 0) return; // stock has to be moved out first, so nothing is hidden
  await prisma.stockStore.updateMany({ where: { id, companyId: u.companyId }, data: { archivedAt: new Date() } });
  touch();
}

export async function moveStock(_p: StockState, fd: FormData): Promise<StockState> {
  let u; try { u = await ctx(); } catch (e: any) { return { error: e.message }; }
  if (!u.access.on) return { error: off };
  const kind = text(fd, "kind", 12);
  if (!(KINDS_STAFF as readonly string[]).includes(kind) && !(KINDS_MANAGER as readonly string[]).includes(kind)) return { error: "Choose what is happening to the stock." };
  if ((KINDS_MANAGER as readonly string[]).includes(kind) && !u.manager) return { error: "Only an Admin or Manager can adjust or count stock." };
  const rl = await checkRateLimit(`stockmove:${u.id}`, 120, 60).catch(() => ({ allowed: true }));
  if (!rl.allowed) return { error: "That is a lot of moves at once. Wait a moment and try again." };
  const qty = cleanQty(fd.get("qty"));
  if (qty === null) return { error: "Enter a quantity." };
  const unitCost = cleanCost(fd.get("unitCost"));
  const r = await applyMovement(prisma as unknown as Db, { companyId: u.companyId, itemId: text(fd, "itemId", 40), storeId: text(fd, "storeId", 40), toStoreId: text(fd, "toStoreId", 40) || null, kind, qty, unitCost, propertyId: text(fd, "propertyId", 40) || null, reason: text(fd, "reason", 200) || null, user: { id: u.id, email: u.email } });
  if (!r.ok) return { error: r.error };
  if (kind === "adjust" || kind === "count") await logAuditEvent({ companyId: u.companyId, userId: u.id, userEmail: u.email, action: `stock.${kind}`, entityType: "StockItem", entityId: text(fd, "itemId", 40), description: `Stock ${kind}: ${r.delta > 0 ? "+" : ""}${r.delta} (${text(fd, "reason", 200)})` });
  touch(); revalidatePath(`/dashboard/stock/items/${text(fd, "itemId", 40)}`);
  return { saved: true, message: r.delta === 0 ? "Nothing to change. The count matches." : `Done. ${r.level} now in that store.` };
}

export async function importStock(_p: StockState, fd: FormData): Promise<StockState> {
  let u; try { u = await ctx(); } catch (e: any) { return { error: e.message }; }
  if (!u.access.on) return { error: off };
  if (!u.manager) return { error: "Only an Admin or Manager can import." };
  const rl = await checkRateLimit(`stockimport:${u.id}`, 6, 600).catch(() => ({ allowed: true }));
  if (!rl.allowed) return { error: "Please wait a few minutes before importing again." };
  const f = fd.get("file");
  let raw = "";
  if (f && typeof f === "object" && "text" in f && (f as File).size > 0) { if ((f as File).size > 1_000_000) return { error: "That file is too large. Keep it under 1 MB, or split it." }; raw = await (f as File).text(); }
  else raw = text(fd, "paste", 1_000_000);
  const parsed = parseStockCsv(raw);
  if (parsed.rows.length === 0) return { error: parsed.problems[0] ?? "No items were found in that file." };
  const problems = [...parsed.problems];
  const existingItems = await prisma.stockItem.findMany({ where: { companyId: u.companyId, archivedAt: null }, select: { id: true, name: true, sku: true } });
  const stores = new Map((await prisma.stockStore.findMany({ where: { companyId: u.companyId, archivedAt: null }, select: { id: true, name: true } })).map((s) => [s.name.toLowerCase(), s.id]));
  const bySku = new Map(existingItems.filter((i) => i.sku).map((i) => [i.sku!.toLowerCase(), i.id]));
  const byName = new Map(existingItems.map((i) => [i.name.toLowerCase(), i.id]));
  let itemCount = existingItems.length, storeCount = stores.size, created = 0, updated = 0, received = 0;
  for (const r of parsed.rows) {
    try {
      let id = (r.sku && bySku.get(r.sku.toLowerCase())) || byName.get(r.name.toLowerCase());
      if (id) {
        await prisma.stockItem.updateMany({ where: { id, companyId: u.companyId }, data: { ...(r.reorderLevel != null ? { reorderLevel: r.reorderLevel } : {}), ...(r.supplier ? { supplier: r.supplier } : {}) } });
        updated++;
      } else {
        if (itemCount >= u.access.maxItems) { problems.push(`Line ${r.line} (${r.name}): ${upgrade("items", u.access.maxItems, u.access.plan)}`); continue; }
        const it = await prisma.stockItem.create({ data: { companyId: u.companyId, name: r.name, sku: r.sku, kind: r.kind, unit: r.unit, reorderLevel: r.reorderLevel, supplier: r.supplier } });
        id = it.id; itemCount++; created++;
        if (r.sku) bySku.set(r.sku.toLowerCase(), id); byName.set(r.name.toLowerCase(), id);
      }
      if (r.qty && r.qty > 0 && r.store) {
        let sid = stores.get(r.store.toLowerCase());
        if (!sid) {
          if (storeCount >= u.access.maxStores) { problems.push(`Line ${r.line} (${r.name}): ${upgrade("stores", u.access.maxStores, u.access.plan)}`); continue; }
          sid = (await prisma.stockStore.create({ data: { companyId: u.companyId, name: r.store, kind: "warehouse" } })).id; stores.set(r.store.toLowerCase(), sid); storeCount++;
        }
        const m = await applyMovement(prisma as unknown as Db, { companyId: u.companyId, itemId: id, storeId: sid, kind: "receive", qty: r.qty, unitCost: r.cost, reason: "Opening stock from import", user: { id: u.id, email: u.email } });
        if (m.ok) received++; else problems.push(`Line ${r.line} (${r.name}): ${m.error}`);
      }
    } catch (e: any) { problems.push(`Line ${r.line} (${r.name}): ${e?.code === "P2002" ? "that SKU is already used by another item" : "could not be saved"}.`); }
  }
  await logAuditEvent({ companyId: u.companyId, userId: u.id, userEmail: u.email, action: "stock.import", entityType: "StockItem", entityId: "import", description: `Imported stock: ${created} added, ${updated} updated, ${received} deliveries` });
  touch();
  const more = parsed.tooMany ? ` Only the first rows were read; the limit is one file at a time, so import the rest as another file.` : "";
  return { saved: true, message: `Added ${created} item${created === 1 ? "" : "s"}, updated ${updated}, received stock for ${received}.${more}${problems.length ? ` ${problems.length} line${problems.length === 1 ? "" : "s"} need a look: ${problems.slice(0, 6).join(" ")}` : ""}` };
}

// The add-on is a Stripe subscription with a free trial. Only an Admin can start it.
export async function buyStockPlan(plan: string): Promise<{ url?: string; error?: string }> {
  let u; try { u = await ctx(); } catch (e: any) { return { error: e.message }; }
  if (u.role !== "ADMIN") return { error: "Only an Admin can add Stock to the plan." };
  if (!isStockPlan(plan)) return { error: "Choose a plan." };
  const price = process.env[STOCK_PLANS[plan].env];
  if (!price || !process.env.STRIPE_SECRET_KEY) return { error: "Buying Stock is not switched on yet. Please contact us." };
  const base = process.env.NEXT_PUBLIC_APP_URL || "";
  const meta = { companyId: u.companyId, kind: "stock_plan", stockPlan: plan };
  try {
    const s = await getStripe().checkout.sessions.create({
      mode: "subscription",
      line_items: [{ price, quantity: 1 }],
      ...(u.stripeCustomerId ? { customer: u.stripeCustomerId } : { customer_email: u.email || undefined }),
      metadata: meta,
      subscription_data: { trial_period_days: STOCK_TRIAL_DAYS, metadata: meta },
      success_url: `${base}/dashboard/stock?bought=1`,
      cancel_url: `${base}/dashboard/stock`,
    });
    return s.url ? { url: s.url } : { error: "Could not start the payment." };
  } catch { return { error: "Could not start the payment. Please try again." }; }
}

// ---- par levels and van restock ----
export async function setPar(_p: StockState, fd: FormData): Promise<StockState> {
  let u; try { u = await ctx(); } catch (e: any) { return { error: e.message }; }
  if (!u.access.on) return { error: off };
  if (!u.manager) return { error: "Only an Admin or Manager can set par levels." };
  const itemId = text(fd, "itemId", 40), storeId = text(fd, "storeId", 40);
  const raw = text(fd, "par", 20);
  const par = raw === "" ? 0 : cleanQty(raw);
  if (par === null || par < 0) return { error: "Enter the amount this store should hold, or leave it empty to clear." };
  const [item, store] = await Promise.all([
    prisma.stockItem.findFirst({ where: { id: itemId, companyId: u.companyId, archivedAt: null }, select: { id: true } }),
    prisma.stockStore.findFirst({ where: { id: storeId, companyId: u.companyId, archivedAt: null }, select: { id: true } }),
  ]);
  if (!item || !store) return { error: "That item or store could not be found." };
  if (par === 0) await prisma.stockPar.deleteMany({ where: { itemId, storeId, companyId: u.companyId } });
  else await prisma.stockPar.upsert({ where: { itemId_storeId: { itemId, storeId } }, create: { companyId: u.companyId, itemId, storeId, par }, update: { par } });
  revalidatePath("/dashboard/stock/restock"); revalidatePath(`/dashboard/stock/items/${itemId}`);
  return { saved: true, message: par === 0 ? "Par level cleared." : "Par level saved." };
}

// Moves what a store is short of from a source store, never more than the source holds. Each line is its own safe move, so a short line is skipped and the rest still go.
export async function restockStore(_p: StockState, fd: FormData): Promise<StockState> {
  let u; try { u = await ctx(); } catch (e: any) { return { error: e.message }; }
  if (!u.access.on) return { error: off };
  const toId = text(fd, "storeId", 40), fromId = text(fd, "fromId", 40);
  if (!toId || !fromId || toId === fromId) return { error: "Choose a different store to take the stock from." };
  const rl = await checkRateLimit(`stockrestock:${u.id}`, 20, 60).catch(() => ({ allowed: true }));
  if (!rl.allowed) return { error: "Please wait a moment and try again." };
  const [to, from] = await Promise.all([
    prisma.stockStore.findFirst({ where: { id: toId, companyId: u.companyId, archivedAt: null }, select: { id: true, name: true } }),
    prisma.stockStore.findFirst({ where: { id: fromId, companyId: u.companyId, archivedAt: null }, select: { id: true, name: true } }),
  ]);
  if (!to || !from) return { error: "That store could not be found." };
  const pars = await prisma.stockPar.findMany({ where: { storeId: to.id, companyId: u.companyId }, take: 2000, select: { itemId: true, par: true } });
  const ids = pars.map((p) => p.itemId);
  const [items, lv, src] = await Promise.all([
    prisma.stockItem.findMany({ where: { id: { in: ids }, companyId: u.companyId, archivedAt: null }, select: { id: true, name: true, sku: true, unit: true, supplier: true } }),
    prisma.stockLevel.findMany({ where: { storeId: to.id, companyId: u.companyId, itemId: { in: ids } }, select: { itemId: true, qty: true } }),
    prisma.stockLevel.findMany({ where: { storeId: from.id, companyId: u.companyId, itemId: { in: ids } }, select: { itemId: true, qty: true } }),
  ]);
  const needs = restockNeeds(pars, new Map(lv.map((l) => [l.itemId, l.qty])), new Map(items.map((i) => [i.id, i])));
  const moves = plannedMoves(needs, new Map(src.map((l) => [l.itemId, l.qty])));
  if (moves.length === 0) return { saved: true, message: needs.length === 0 ? `${to.name} already holds its par levels.` : `${from.name} has none of what ${to.name} needs.` };
  let done = 0, failed = 0;
  for (const m of moves) {
    const r = await applyMovement(prisma as unknown as Db, { companyId: u.companyId, itemId: m.itemId, storeId: from.id, toStoreId: to.id, kind: "transfer", qty: m.qty, reason: "Restock to par level", user: { id: u.id, email: u.email } });
    if (r.ok) done++; else failed++;
  }
  await logAuditEvent({ companyId: u.companyId, userId: u.id, userEmail: u.email, action: "stock.restock", entityType: "StockStore", entityId: to.id, description: `Restocked ${to.name} from ${from.name}: ${done} lines` });
  touch(); revalidatePath("/dashboard/stock/restock");
  const left = needs.length - done;
  return { saved: true, message: `Moved ${done} line${done === 1 ? "" : "s"} from ${from.name} to ${to.name}.${left > 0 ? ` ${left} still short, as ${from.name} did not hold enough.` : ""}${failed ? ` ${failed} could not be moved.` : ""}` };
}

// ---- tools out on loan ----
export async function checkOutTool(_p: StockState, fd: FormData): Promise<StockState> {
  let u; try { u = await ctx(); } catch (e: any) { return { error: e.message }; }
  if (!u.access.on) return { error: off };
  const itemId = text(fd, "itemId", 40), storeId = text(fd, "storeId", 40);
  const qty = cleanQty(fd.get("qty") || 1);
  if (qty === null || qty <= 0) return { error: "Enter how many." };
  const dueRaw = text(fd, "dueAt", 10);
  let dueAt: Date | null = null;
  if (dueRaw) { dueAt = new Date(dueRaw + "T23:59:00Z"); if (Number.isNaN(dueAt.getTime())) return { error: "That date could not be read." }; }
  // the tool can be booked out to a teammate in the same company, or to the person pressing the button
  const who = text(fd, "borrowerId", 40) || u.id;
  const person = who === u.id ? { id: u.id, email: u.email } : await prisma.user.findFirst({ where: { id: who, companyId: u.companyId }, select: { id: true, email: true } });
  if (!person) return { error: "That person could not be found." };
  const item = await prisma.stockItem.findFirst({ where: { id: itemId, companyId: u.companyId, archivedAt: null, kind: "tool" }, select: { id: true } });
  if (!item) return { error: "That tool could not be found." };
  const r = await applyMovement(prisma as unknown as Db, { companyId: u.companyId, itemId, storeId, kind: "issue", qty, reason: `Checked out to ${person.email ?? "a team member"}`, user: { id: u.id, email: u.email } });
  if (!r.ok) return { error: r.error };
  await prisma.stockLoan.create({ data: { companyId: u.companyId, itemId, storeId, qty, borrowerId: person.id, borrowerEmail: person.email ?? null, note: text(fd, "note", 200) || null, dueAt } });
  revalidatePath("/dashboard/stock/tools"); touch();
  return { saved: true, message: "Checked out." };
}

export async function returnTool(fd: FormData): Promise<void> {
  const u = await ctx().catch(() => null);
  if (!u || !u.access.on) return;
  const id = text(fd, "id", 40), storeId = text(fd, "storeId", 40);
  const loan = await prisma.stockLoan.findFirst({ where: { id, companyId: u.companyId, returnedAt: null } });
  const store = loan ? await prisma.stockStore.findFirst({ where: { id: storeId || loan.storeId, companyId: u.companyId, archivedAt: null }, select: { id: true } }) : null;
  if (!loan || !store) return;
  // claim the loan first, so a double press cannot put the tool back twice
  const claim = await prisma.stockLoan.updateMany({ where: { id, companyId: u.companyId, returnedAt: null }, data: { returnedAt: new Date() } });
  if (claim.count !== 1) return;
  const r = await applyMovement(prisma as unknown as Db, { companyId: u.companyId, itemId: loan.itemId, storeId: store.id, kind: "return", qty: loan.qty, reason: "Tool returned", user: { id: u.id, email: u.email } });
  if (!r.ok) await prisma.stockLoan.updateMany({ where: { id, companyId: u.companyId }, data: { returnedAt: null } });
  revalidatePath("/dashboard/stock/tools"); touch();
}

// One-step add: the item, and (if they have some now) the stock they hold, in one go. A store is made on the spot when none exists yet.
export async function quickAddItem(_p: StockState, fd: FormData): Promise<StockState> {
  let u; try { u = await ctx(); } catch (e: any) { return { error: e.message }; }
  if (!u.access.on) return { error: off };
  if (!u.manager) return { error: "Only an Admin or Manager can add items." };
  const name = text(fd, "name", 120);
  if (!name) return { error: "Give the item a name." };
  const kindRaw = text(fd, "kind", 10); const kind = ["supply", "part", "tool"].includes(kindRaw) ? kindRaw : "supply";
  const qtyRaw = text(fd, "qty", 20); const qty = qtyRaw === "" ? 0 : cleanQty(qtyRaw);
  if (qty === null || qty < 0) return { error: "Enter how many you have now, or leave it empty." };
  const reorderRaw = text(fd, "reorderLevel", 20); const reorderLevel = reorderRaw === "" ? null : cleanQty(reorderRaw);
  if (reorderRaw !== "" && (reorderLevel === null || reorderLevel < 0)) return { error: "The reorder level must be a number, 0 or more." };
  const cost = cleanCost(fd.get("unitCost"));
  if (Number.isFinite(u.access.maxItems) && (await prisma.stockItem.count({ where: { companyId: u.companyId, archivedAt: null } })) >= u.access.maxItems) return { error: upgrade("items", u.access.maxItems, u.access.plan) };
  // work out the store before creating anything, so a store problem leaves nothing half-done
  let storeId = "";
  if (qty > 0) {
    const chosen = text(fd, "storeId", 40);
    if (chosen && chosen !== "new") {
      const s = await prisma.stockStore.findFirst({ where: { id: chosen, companyId: u.companyId, archivedAt: null }, select: { id: true } });
      if (!s) return { error: "That store could not be found." };
      storeId = s.id;
    } else {
      const sname = text(fd, "newStore", 60) || "Main store";
      const existing = await prisma.stockStore.findFirst({ where: { companyId: u.companyId, name: sname, archivedAt: null }, select: { id: true } });
      if (existing) storeId = existing.id;
      else {
        if (Number.isFinite(u.access.maxStores) && (await prisma.stockStore.count({ where: { companyId: u.companyId, archivedAt: null } })) >= u.access.maxStores) return { error: upgrade("stores", u.access.maxStores, u.access.plan) };
        try { storeId = (await prisma.stockStore.create({ data: { companyId: u.companyId, name: sname, kind: "warehouse" } })).id; }
        catch (e: any) { if (e?.code !== "P2002") return { error: "Could not create the store." }; const again = await prisma.stockStore.findFirst({ where: { companyId: u.companyId, name: sname }, select: { id: true } }); if (!again) return { error: "Could not create the store." }; storeId = again.id; }
      }
    }
  }
  let itemId: string;
  try {
    const it = await prisma.stockItem.create({ data: { companyId: u.companyId, name, kind, sku: text(fd, "sku", 60) || null, unit: text(fd, "unit", 20) || "each", reorderLevel, supplier: text(fd, "supplier", 80) || null } });
    itemId = it.id;
  } catch (e: any) { return { error: e?.code === "P2002" ? "Another item already uses that SKU." : "Could not save the item. Please try again." }; }
  await logAuditEvent({ companyId: u.companyId, userId: u.id, userEmail: u.email, action: "stock.item_created", entityType: "StockItem", entityId: itemId, description: `Added stock item ${name}` });
  let note = "";
  if (qty > 0) {
    const r = await applyMovement(prisma as unknown as Db, { companyId: u.companyId, itemId, storeId, kind: "receive", qty, unitCost: cost, reason: "Opening stock", user: { id: u.id, email: u.email } });
    note = r.ok ? ` with ${qty} in stock` : ". The item was added, but the stock could not be recorded: " + r.error;
  }
  touch();
  return { saved: true, message: `Added ${name}${note}.` };
}
