// The money a company works in. Prices are stored as whole minor units (pence, cents) in whichever currency the company chose.
export const CURRENCIES: { code: string; label: string }[] = [
  { code: "GBP", label: "£ Pound sterling" }, { code: "EUR", label: "€ Euro" }, { code: "CHF", label: "CHF Swiss franc" }, { code: "SEK", label: "kr Swedish krona" },
  { code: "DKK", label: "kr Danish krone" }, { code: "NOK", label: "kr Norwegian krone" }, { code: "PLN", label: "zł Polish złoty" }, { code: "CZK", label: "Kč Czech koruna" }, { code: "RON", label: "lei Romanian leu" },
];
export function currencyOf(v: unknown): string { return typeof v === "string" && CURRENCIES.some((c) => c.code === v) ? v : "GBP"; }
export function formatMoney(minor: number, currency: string = "GBP"): string {
  const m = Number.isFinite(minor) ? Math.round(minor) : 0;
  return new Intl.NumberFormat("en-GB", { style: "currency", currency: currencyOf(currency), minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(m / 100);
}
export function currencySymbol(currency: string = "GBP"): string {
  return new Intl.NumberFormat("en-GB", { style: "currency", currency: currencyOf(currency) }).formatToParts(0).find((p) => p.type === "currency")?.value ?? currency;
}
// "90", "45.50", "45,50", "€1.200,50", "£1,200.50" -> 90, 45.5, 45.5, 1200.5, 1200.5; anything else NaN
export function parseMoney(input: unknown): number {
  let t = String(input ?? "").trim().replace(/[^\d.,]/g, "");
  if (!t || !/\d/.test(t)) return NaN;
  const lc = t.lastIndexOf(","), ld = t.lastIndexOf(".");
  if (lc > ld) t = t.replace(/\./g, "").replace(",", "."); else t = t.replace(/,/g, "");
  if ((t.match(/\./g) || []).length > 1) return NaN;
  return Number(t);
}
