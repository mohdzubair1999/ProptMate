// Pure helpers for the Stock reports, so the sums can be tested without a database.
import { q3 } from "./ledger";

export type NeedRow = { itemId: string; name: string; sku: string | null; unit: string; supplier: string | null; have: number; target: number; need: number };

// What a store must be topped up with: for each par level, the gap between par and what is there.
export function restockNeeds(pars: { itemId: string; par: number }[], levels: Map<string, number>, items: Map<string, { name: string; sku: string | null; unit: string; supplier: string | null }>): NeedRow[] {
  const out: NeedRow[] = [];
  for (const p of pars) {
    const it = items.get(p.itemId); if (!it || !(p.par > 0)) continue;
    const have = levels.get(p.itemId) ?? 0, need = q3(p.par - have);
    if (need > 0) out.push({ itemId: p.itemId, ...it, have, target: p.par, need });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

// How much can really be moved: never more than the source holds, and never a negative or empty move.
export function plannedMoves(needs: NeedRow[], source: Map<string, number>) {
  return needs.map((n) => ({ itemId: n.itemId, qty: q3(Math.min(n.need, Math.max(0, source.get(n.itemId) ?? 0))) })).filter((m) => m.qty > 0);
}

// Items at or under their reorder level, grouped by supplier, each with a suggested amount to buy: enough to reach twice the reorder level.
export function reorderBySupplier(items: { id: string; name: string; sku: string | null; unit: string; supplier: string | null; reorderLevel: number | null; avgCost: number }[], totals: Map<string, number>) {
  const groups = new Map<string, { supplier: string; lines: { id: string; name: string; sku: string | null; unit: string; have: number; buy: number; cost: number }[] }>();
  for (const i of items) {
    if (i.reorderLevel == null) continue;
    const have = totals.get(i.id) ?? 0;
    if (have > i.reorderLevel) continue;
    const buy = Math.max(1, Math.ceil(i.reorderLevel * 2 - have));
    const key = (i.supplier ?? "").trim().toLowerCase();
    const g = groups.get(key) ?? { supplier: i.supplier?.trim() || "No supplier set", lines: [] };
    g.lines.push({ id: i.id, name: i.name, sku: i.sku, unit: i.unit, have, buy, cost: q3(buy * i.avgCost) });
    groups.set(key, g);
  }
  return [...groups.values()].sort((a, b) => (a.supplier === "No supplier set" ? 1 : b.supplier === "No supplier set" ? -1 : a.supplier.localeCompare(b.supplier)));
}

export function orderText(g: { supplier: string; lines: { name: string; sku: string | null; unit: string; buy: number }[] }) {
  return `Hello,\n\nPlease can we order:\n\n${g.lines.map((l) => `- ${l.buy} x ${l.name}${l.sku ? ` (${l.sku})` : ""}`).join("\n")}\n\nThank you.`;
}

// Parts fitted to properties: cost is what the stock was worth when it was fitted. Returns of a fitted part come back as 'return' with the property, so they reduce the cost.
export function partsByProperty(moves: { propertyId: string | null; kind: string; qty: number; unitCost: number | null }[]) {
  const m = new Map<string, { cost: number; lines: number }>();
  for (const x of moves) {
    if (!x.propertyId || (x.kind !== "fit" && x.kind !== "return")) continue;
    const e = m.get(x.propertyId) ?? { cost: 0, lines: 0 };
    e.cost += -x.qty * (x.unitCost ?? 0); e.lines += x.kind === "fit" ? 1 : 0;
    m.set(x.propertyId, e);
  }
  for (const e of m.values()) e.cost = Math.round(e.cost * 100) / 100;
  return m;
}

export const overdue = (loans: { dueAt: Date | null; returnedAt: Date | null }[], now = new Date()) => loans.filter((l) => !l.returnedAt && l.dueAt && l.dueAt < now).length;
export const money = (n: number) => `£${n.toFixed(2)}`;
