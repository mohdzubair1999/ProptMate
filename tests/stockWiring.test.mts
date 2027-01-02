import { readFileSync } from "node:fs";
import { parseStockCsv, splitCsv } from "../lib/stock/importCsv";
let pass = 0, fail = 0;
const ok = (c: boolean, m: string) => { if (c) pass++; else { fail++; console.log("FAIL", m); } };
const f = (p: string) => readFileSync(new URL("../" + p, import.meta.url), "utf8");

const hook = f("app/api/webhooks/stripe/route.ts");
const iSub = hook.indexOf('case "customer.subscription.updated"'), iGuard = hook.indexOf('kind === "stock_plan"', iSub), iMain = hook.indexOf("subscriptionStatus: subscription.status");
ok(iGuard > iSub && iGuard < iMain, "the webhook handles the Stock subscription before it can touch the main plan status");
const iDel = hook.indexOf('case "customer.subscription.deleted"');
ok(hook.indexOf('kind === "stock_plan"', iDel) < hook.indexOf('subscriptionStatus: "canceled"', iDel), "cancelling Stock cannot cancel the main plan");
const iChk = hook.indexOf('case "checkout.session.completed"');
ok(hook.indexOf('kind === "stock_plan"', iChk) < hook.indexOf("subscriptionStatus: \"trialing\"", iChk), "buying Stock does not overwrite the main subscription");
ok(hook.indexOf("where: { stockSubscriptionId: String(subscriptionId)") > 0 && hook.indexOf("where: { stockSubscriptionId") < hook.indexOf("where: { stripeSubscriptionId: String(subscriptionId)"), "a failed Stock payment is matched on the Stock subscription");

const act = f("lib/actions/stock.ts");
ok(act.startsWith('"use server"'), "actions are server actions");
ok(!/companyId\s*:\s*string\s*[,)]/.test(act.split("export async function")[1] ?? ""), "no action takes a company id from the browser");
for (const fn of ["saveItem", "archiveItem", "saveStore", "archiveStore", "moveStock", "importStock"]) { const b = act.slice(act.indexOf(`export async function ${fn}`)); ok(b.slice(0, 400).includes("ctx()"), `${fn} checks who is asking`); ok(b.slice(0, 500).includes("access.on"), `${fn} checks Stock is on`); }
for (const fn of ["saveItem", "saveStore", "importStock"]) { const b = act.slice(act.indexOf(`export async function ${fn}`)); ok(b.slice(0, 700).includes("u.manager"), `${fn} is for Admin or Manager`); }
ok(/role !== "ADMIN"/.test(act), "only an Admin can buy");
ok(!/where:\s*\{\s*id[^}]*\}/.test(act.replace(/companyId/g, "C")) || !/where: \{ id(, [a-z]+)? \}/.test(act), "no query by id alone");
ok(act.includes("trial_period_days") && act.includes('kind: "stock_plan"'), "the add-on is a trial subscription tagged as Stock");
ok(act.includes("!price || !process.env.STRIPE_SECRET_KEY"), "buying is refused cleanly when Stripe prices are not set");
const nav = f("app/dashboard/sidebar.tsx") + f("app/dashboard/mobile-tab-bar.tsx");
ok((nav.match(/dashboard\/stock/g) ?? []).length >= 2, "Stock is in the desktop menu and the phone menu");
const exp = f("app/api/stock/export/route.ts");
ok(exp.includes("getSession()") && exp.includes("!session?.user") && exp.includes("companyId: u.companyId"), "the export checks the session and the company");
ok(exp.includes("\"'\" + s"), "the export defuses spreadsheet formulas");
for (const p of ["app/dashboard/stock/page.tsx", "app/dashboard/stock/items/[id]/page.tsx", "app/dashboard/stock/stores/page.tsx"]) ok(/companyId/.test(f(p)) && !/findMany\(\{\s*\}\)/.test(f(p)), `${p} is company scoped`);
ok(f("app/dashboard/stock/items/[id]/page.tsx").includes("findFirst({ where: { id, companyId"), "an item page only opens for its own company");

// CSV import
const r = parseStockCsv("Name,SKU,Kind,Unit,Reorder level,Unit cost,Supplier,Store,Quantity\nSmoke alarm,SA1,supply,each,10,£12.50,Acme,Main,40\nPump,BP,Spare,each,,,,,\n,x,,,,,,,\nBad,B2,,,abc,,,,\nSmoke alarm,SA1,,,,,,,\nNeg,N1,,,,,,Main,-3\nNoStore,N2,,,,,,,5\n");
ok(r.rows.length === 3 && r.rows[0].cost === 12.5 && r.rows[0].qty === 40 && r.rows[1].kind === "part", "valid rows are read, spare means part");
ok(r.problems.length === 5, "blank name, bad number, duplicate, negative and missing store are each reported (" + r.problems.length + ")");
ok(r.rows[2].qty === null, "a quantity with no store is dropped, not guessed");
ok(parseStockCsv("Item;Qty;Store\nPipe;4;Van").rows[0]?.qty === 4, "semicolon files from European Excel are read");
ok(splitCsv('a,"b,c","d ""q"""\n1,2,3').length === 2 && splitCsv('a,"b,c","d ""q"""')[0][1] === "b,c", "quoted commas and quotes are read");
ok(parseStockCsv("Name\n" + Array.from({ length: 600 }, (_, i) => "I" + i).join("\n")).tooMany === true, "more than 500 rows is flagged");
ok(parseStockCsv("Foo,Bar\n1,2").rows.length === 0 && parseStockCsv("").rows.length === 0, "a file without a Name column is refused");
console.log(`${pass} passed, ${fail} failed`); if (fail) process.exit(1);
