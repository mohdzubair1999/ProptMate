// The stock add-on is sold in three sizes. Limits count items and stores; going over one shows a calm upgrade message and never removes anything.
export type StockPlanKey = "starter" | "business" | "industrial";
export const STOCK_PLANS: Record<StockPlanKey, { label: string; price: number; items: number; stores: number; blurb: string; env: string }> = {
  starter: { label: "Starter", price: 19, items: 200, stores: 2, blurb: "A small agency or one van", env: "STRIPE_PRICE_STOCK_STARTER" },
  business: { label: "Business", price: 49, items: 2000, stores: 10, blurb: "A growing team or fleet", env: "STRIPE_PRICE_STOCK_BUSINESS" },
  industrial: { label: "Industrial", price: 149, items: Infinity, stores: Infinity, blurb: "Warehouses and large fleets", env: "STRIPE_PRICE_STOCK_INDUSTRIAL" },
};
export const STOCK_TRIAL_DAYS = 14;
export const isStockPlan = (v: unknown): v is StockPlanKey => typeof v === "string" && Object.prototype.hasOwnProperty.call(STOCK_PLANS, v);

export type StockAccess = { on: boolean; plan: StockPlanKey | null; owner: boolean; maxItems: number; maxStores: number; reason: "owner" | "plan" | "past_due" | "none" | "ended" };

// Who may use Stock: the owner's own company (complimentary or listed email), or a company whose stock plan is live. A card that failed keeps access for now (Stripe retries it); a cancelled plan does not.
export function stockAccess(input: { plan: string | null | undefined; status: string | null | undefined; unlimited: boolean }): StockAccess {
  if (input.unlimited) return { on: true, plan: "industrial", owner: true, maxItems: Infinity, maxStores: Infinity, reason: "owner" };
  const plan = isStockPlan(input.plan) ? input.plan : null;
  if (!plan) return { on: false, plan: null, owner: false, maxItems: 0, maxStores: 0, reason: "none" };
  const st = String(input.status ?? "");
  const live = st === "active" || st === "trialing" || st === "past_due";
  if (!live) return { on: false, plan, owner: false, maxItems: 0, maxStores: 0, reason: "ended" };
  return { on: true, plan, owner: false, maxItems: STOCK_PLANS[plan].items, maxStores: STOCK_PLANS[plan].stores, reason: st === "past_due" ? "past_due" : "plan" };
}

// The plan a Stripe price belongs to, from the three price ids in the environment.
export function planForPrice(priceId: string | null | undefined, env: Record<string, string | undefined> = process.env): StockPlanKey | null {
  if (!priceId) return null;
  for (const k of Object.keys(STOCK_PLANS) as StockPlanKey[]) if (env[STOCK_PLANS[k].env] === priceId) return k;
  return null;
}
export const limitText = (n: number) => (Number.isFinite(n) ? n.toLocaleString("en-GB") : "unlimited");
