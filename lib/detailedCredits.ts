// Detailed photo analysis is the expensive kind (it sends every photo and its close-up crops to the strongest AI model), so it is rationed:
//   - a company starts with 5 of them (the schema default) and buys more in packs;
//   - the owner's own accounts are unlimited (DETAILED_UNLIMITED_EMAILS, or a company with complimentary access);
//   - one "detailed analysis" is one press of the button, however many photos it holds (up to MAX_PHOTOS_PER_RUN), so it is charged ONCE at the start, before any photo is sent;
//   - a run that produces nothing (every batch failed) gives its credit back.
// Everyone else gets the quick analysis, which has no limit of this kind.
export const FREE_DETAILED = 5;
export const MAX_PHOTOS_PER_RUN = 40;
export const RUN_LIFE_MS = 3 * 60 * 60 * 1000; // a run's batches must arrive within three hours of its start
export const RUN_ID = /^[A-Za-z0-9-]{8,64}$/;

export function isUnlimited(email: string | null | undefined, subscriptionStatus: string | null | undefined, env: Record<string, string | undefined> = process.env): boolean {
  if (subscriptionStatus === "complimentary") return true;
  const e = String(email ?? "").trim().toLowerCase();
  if (!e) return false;
  return String(env.DETAILED_UNLIMITED_EMAILS ?? "").toLowerCase().split(/[,\s;]+/).filter(Boolean).includes(e);
}

export const packSize = (env: Record<string, string | undefined> = process.env) => { const n = parseInt(env.DETAILED_PACK_SIZE ?? "", 10); return Number.isFinite(n) && n >= 1 && n <= 1000 ? n : 10; };
// photos a run may send: what it was started with, plus some room for a batch that has to be sent again
export const allowanceFor = (photos: number) => Math.ceil(photos * 1.5) + 4;

// The few database calls this needs, so it can be tested with a small stand-in.
export type Db = {
  $transaction: <T>(fn: (tx: any) => Promise<T>) => Promise<T>;
  company: { findUnique: (a: any) => Promise<any>; updateMany: (a: any) => Promise<{ count: number }>; update: (a: any) => Promise<any> };
  detailedRun: { findUnique: (a: any) => Promise<any>; create: (a: any) => Promise<any>; updateMany: (a: any) => Promise<{ count: number }> };
  detailedPurchase: { create: (a: any) => Promise<any> };
};

export type Start = { ok: true; charged: boolean; left: number } | { ok: false; code: "no_credits" | "too_many_photos" | "bad_run"; left: number };

export async function startRun(db: Db, input: { companyId: string; runId: string; photos: number; now?: number }): Promise<Start> {
  const n = Math.floor(Number(input.photos));
  const co = await db.company.findUnique({ where: { id: input.companyId }, select: { detailedCredits: true } });
  const left = co?.detailedCredits ?? 0;
  if (!RUN_ID.test(String(input.runId ?? "")) || !Number.isFinite(n) || n < 1) return { ok: false, code: "bad_run", left };
  if (n > MAX_PHOTOS_PER_RUN) return { ok: false, code: "too_many_photos", left };
  const key = { companyId_runId: { companyId: input.companyId, runId: input.runId } };
  const have = await db.detailedRun.findUnique({ where: key });
  if (have) {
    // carrying on an unfinished run: already paid for. A run that was given back is paid for again.
    if (!have.refunded) return { ok: true, charged: false, left };
    return db.$transaction(async (tx) => {
      const c = await tx.company.updateMany({ where: { id: input.companyId, detailedCredits: { gt: 0 } }, data: { detailedCredits: { decrement: 1 } } });
      if (c.count !== 1) return { ok: false as const, code: "no_credits" as const, left: 0 };
      await tx.detailedRun.updateMany({ where: { id: have.id, refunded: true }, data: { refunded: false, used: 0, allowed: allowanceFor(n) } });
      return { ok: true as const, charged: true, left: left - 1 };
    });
  }
  // the credit and the run are created together or not at all
  try {
    return await db.$transaction(async (tx) => {
      const c = await tx.company.updateMany({ where: { id: input.companyId, detailedCredits: { gt: 0 } }, data: { detailedCredits: { decrement: 1 } } });
      if (c.count !== 1) return { ok: false as const, code: "no_credits" as const, left: 0 };
      await tx.detailedRun.create({ data: { companyId: input.companyId, runId: input.runId, allowed: allowanceFor(n), used: 0 } });
      return { ok: true as const, charged: true, left: left - 1 };
    });
  } catch (e: any) {
    // the same run was started a moment ago by another press: that one has paid, and this charge was rolled back
    if (e?.code === "P2002") return { ok: true, charged: false, left };
    throw e;
  }
}

// Called by every batch of a run, before the AI is asked: is this photo count covered by a run this company has paid for?
export async function useRun(db: Db, input: { companyId: string; runId: string; photos: number; now?: number }): Promise<boolean> {
  const n = Math.floor(Number(input.photos));
  if (!RUN_ID.test(String(input.runId ?? "")) || !Number.isFinite(n) || n < 1) return false;
  const run = await db.detailedRun.findUnique({ where: { companyId_runId: { companyId: input.companyId, runId: input.runId } } });
  if (!run || run.refunded) return false;
  if ((input.now ?? Date.now()) - new Date(run.createdAt).getTime() > RUN_LIFE_MS) return false;
  const r = await db.detailedRun.updateMany({ where: { id: run.id, refunded: false, used: { lte: run.allowed - n } }, data: { used: { increment: n } } });
  return r.count === 1;
}

// A run that produced nothing gives its credit back, once.
export async function refundRun(db: Db, input: { companyId: string; runId: string }): Promise<boolean> {
  if (!RUN_ID.test(String(input.runId ?? ""))) return false;
  return db.$transaction(async (tx) => {
    const r = await tx.detailedRun.updateMany({ where: { companyId: input.companyId, runId: input.runId, refunded: false }, data: { refunded: true } });
    if (r.count !== 1) return false;
    await tx.company.updateMany({ where: { id: input.companyId }, data: { detailedCredits: { increment: 1 } } });
    return true;
  });
}

// A payment adds its analyses once, however many times the payment is reported.
export async function addPurchased(db: Db, input: { sessionId: string; companyId: string; credits: number }): Promise<boolean> {
  const credits = Math.floor(Number(input.credits));
  if (!input.sessionId || !input.companyId || !Number.isFinite(credits) || credits < 1 || credits > 1000) return false;
  try {
    return await db.$transaction(async (tx) => {
      await tx.detailedPurchase.create({ data: { sessionId: input.sessionId, companyId: input.companyId, credits } });
      await tx.company.update({ where: { id: input.companyId }, data: { detailedCredits: { increment: credits } } });
      return true;
    });
  } catch (e: any) {
    if (e?.code === "P2002") return false; // already added
    throw e;
  }
}
