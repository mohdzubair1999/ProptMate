// The stock ledger. A level is never typed in: it is moved by a movement, and every movement is kept.
// Moves run in one database transaction, and taking stock out only succeeds if enough is there at that moment, so two people issuing the last item cannot both succeed.
export const MAX_QTY = 1_000_000_000;
export const KINDS_STAFF = ["receive", "issue", "fit", "return", "transfer"] as const; // anyone on the team
export const KINDS_MANAGER = ["adjust", "count"] as const; // Admin or Manager
export type MoveKind = (typeof KINDS_STAFF)[number] | (typeof KINDS_MANAGER)[number];
export const ALL_KINDS: readonly string[] = [...KINDS_STAFF, ...KINDS_MANAGER];

export const q3 = (n: number) => Math.round(n * 1000) / 1000;
export function cleanQty(v: unknown): number | null {
  const n = typeof v === "number" ? v : Number(String(v ?? "").replace(/,/g, "").trim());
  if (!Number.isFinite(n)) return null;
  const r = q3(n);
  return Math.abs(r) > MAX_QTY ? null : r;
}
export function cleanCost(v: unknown): number | null {
  const s = String(v ?? "").replace(/[£,\s]/g, "");
  if (s === "") return null;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 && n < 10_000_000 ? Math.round(n * 10000) / 10000 : null;
}

export type Db = { $transaction: <T>(fn: (tx: any) => Promise<T>) => Promise<T> } & Record<string, any>;
export type MoveInput = {
  companyId: string; itemId: string; storeId: string; kind: string;
  qty: number; // always the amount, positive. For "count" it is the number counted. For "adjust" it may be negative.
  toStoreId?: string | null; unitCost?: number | null; propertyId?: string | null; reason?: string | null;
  user: { id: string; email?: string | null }; allowNegative?: boolean;
};
export type MoveResult = { ok: true; level: number; toLevel?: number; delta: number } | { ok: false; error: string; code: "bad_qty" | "bad_kind" | "not_found" | "short" | "needs_property" | "same_store" | "needs_reason" };

const cut = (s: unknown, n: number) => { const t = String(s ?? "").trim().slice(0, n); return t || null; };

export async function applyMovement(db: Db, input: MoveInput): Promise<MoveResult> {
  const kind = String(input.kind);
  if (!ALL_KINDS.includes(kind) && kind !== "transfer") return { ok: false, code: "bad_kind", error: "That kind of move is not recognised." };
  const q = cleanQty(input.qty);
  if (q === null || (kind === "adjust" ? q === 0 : kind === "count" ? q < 0 : q <= 0)) return { ok: false, code: "bad_qty", error: kind === "count" ? "Enter the amount you counted (0 or more)." : "Enter a quantity above 0." };
  const reason = cut(input.reason, 200);
  if ((kind === "adjust" || kind === "count") && !reason) return { ok: false, code: "needs_reason", error: "Say why, so the change can be explained later." };
  if (kind === "fit" && !input.propertyId) return { ok: false, code: "needs_property", error: "Choose the property it was fitted to." };
  if (kind === "transfer" && (!input.toStoreId || input.toStoreId === input.storeId)) return { ok: false, code: "same_store", error: "Choose a different store to move it to." };

  return db.$transaction(async (tx: any) => {
    const item = await tx.stockItem.findFirst({ where: { id: input.itemId, companyId: input.companyId, archivedAt: null }, select: { id: true, avgCost: true } });
    const store = await tx.stockStore.findFirst({ where: { id: input.storeId, companyId: input.companyId, archivedAt: null }, select: { id: true } });
    const to = kind === "transfer" ? await tx.stockStore.findFirst({ where: { id: String(input.toStoreId), companyId: input.companyId, archivedAt: null }, select: { id: true } }) : null;
    if (!item || !store || (kind === "transfer" && !to)) return { ok: false, code: "not_found", error: "That item or store could not be found." } as MoveResult;
    let propertyId: string | null = null;
    if (input.propertyId) {
      const p = await tx.property.findFirst({ where: { id: input.propertyId, companyId: input.companyId }, select: { id: true } });
      if (!p) return { ok: false, code: "not_found", error: "That property could not be found." } as MoveResult;
      propertyId = p.id;
    }
    // make sure a level row exists for each store involved (a second creator is simply ignored)
    for (const sid of [store.id, ...(to ? [to.id] : [])]) await tx.stockLevel.createMany({ data: [{ companyId: input.companyId, itemId: item.id, storeId: sid, qty: 0 }], skipDuplicates: true });

    const key = (sid: string) => ({ itemId_storeId: { itemId: item.id, storeId: sid } });
    const write = async (storeId: string, delta: number, k: string, extra: Record<string, unknown> = {}) => {
      await tx.stockMovement.create({ data: { companyId: input.companyId, itemId: item.id, storeId, kind: k, qty: delta, unitCost: input.unitCost ?? (k === "issue" || k === "fit" || k === "return" ? item.avgCost ?? null : null), propertyId, reason, byUserId: input.user.id, byEmail: input.user.email ?? null, ...extra } });
    };
    const take = async (sid: string, n: number): Promise<boolean> => {
      if (input.allowNegative) { await tx.stockLevel.updateMany({ where: { itemId: item.id, storeId: sid }, data: { qty: { decrement: n } } }); return true; }
      const r = await tx.stockLevel.updateMany({ where: { itemId: item.id, storeId: sid, qty: { gte: n } }, data: { qty: { decrement: n } } });
      return r.count === 1;
    };
    const give = (sid: string, n: number) => tx.stockLevel.updateMany({ where: { itemId: item.id, storeId: sid }, data: { qty: { increment: n } } });
    const levelOf = async (sid: string) => (await tx.stockLevel.findUnique({ where: key(sid), select: { qty: true } }))?.qty ?? 0;
    const short = async () => ({ ok: false, code: "short", error: `Only ${q3(await levelOf(store.id))} in that store.` } as MoveResult);

    if (kind === "receive" || kind === "return") {
      // average cost follows what was paid for what came in
      if (kind === "receive" && input.unitCost != null) {
        const agg = await tx.stockLevel.aggregate({ where: { itemId: item.id }, _sum: { qty: true } });
        const have = Math.max(0, agg?._sum?.qty ?? 0);
        const avg = have + q > 0 ? (have * (item.avgCost ?? 0) + q * input.unitCost) / (have + q) : input.unitCost;
        await tx.stockItem.update({ where: { id: item.id }, data: { avgCost: Math.round(avg * 10000) / 10000 } });
      }
      await give(store.id, q); await write(store.id, q, kind);
      return { ok: true, level: await levelOf(store.id), delta: q } as MoveResult;
    }
    if (kind === "issue" || kind === "fit") {
      if (!(await take(store.id, q))) return short();
      await write(store.id, -q, kind);
      return { ok: true, level: await levelOf(store.id), delta: -q } as MoveResult;
    }
    if (kind === "transfer") {
      if (!(await take(store.id, q))) return short();
      await give(to!.id, q);
      const transferId = `${item.id}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
      await write(store.id, -q, "transfer_out", { transferId, propertyId: null });
      await write(to!.id, q, "transfer_in", { transferId, propertyId: null });
      return { ok: true, level: await levelOf(store.id), toLevel: await levelOf(to!.id), delta: -q } as MoveResult;
    }
    // adjust: a signed change. count: set the level to what was counted, writing only the difference.
    const now = await levelOf(store.id);
    const delta = kind === "count" ? q3(q - now) : q;
    if (delta === 0) return { ok: true, level: now, delta: 0 } as MoveResult;
    if (delta < 0) { if (!(await take(store.id, -delta))) return short(); } else await give(store.id, delta);
    await write(store.id, delta, kind);
    return { ok: true, level: await levelOf(store.id), delta } as MoveResult;
  });
}

// Totals for the home page: what each item holds across stores, and which are at or under their reorder level.
export function lowStock(items: { id: string; reorderLevel: number | null }[], totals: Map<string, number>) {
  return items.filter((i) => i.reorderLevel != null && (totals.get(i.id) ?? 0) <= i.reorderLevel);
}
