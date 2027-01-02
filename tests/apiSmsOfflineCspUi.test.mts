import { readFileSync } from "node:fs";
import { hashKey, makeKey, readKey, pageSize, KEY_PREFIX } from "../lib/apiKeys";
import { normaliseUkMobile, sendSms, smsConfigured, dayAheadText, checkOutText, clipSms } from "../lib/sms";
import { extractImageUrls, inspectionPath } from "../lib/offlineDay";
import { cspHeaders, fullPolicy, ALWAYS_ENFORCED } from "../lib/csp.mjs";
import { ui, uiLang, isRtl, UI_TRANSLATED_CODES, UI_KEYS, UI_LANGUAGES } from "../lib/uiText";
let pass = 0, fail = 0; const ok = (n: string, c: boolean, x: any = "") => { c ? pass++ : (fail++, console.log("FAIL:", n, JSON.stringify(x).slice(0, 300))); };
const rd = (p: string) => readFileSync(p, "utf8");
const H = (o: Record<string, string>) => ({ get: (k: string) => o[k.toLowerCase()] ?? null });

// ---- API keys ----
const k = makeKey(), k2 = makeKey();
ok("keys are long, prefixed, unique, and only a hash is kept", k.key.startsWith(KEY_PREFIX) && k.key.length > 40 && k.key !== k2.key && k.keyHash === hashKey(k.key) && k.keyHash.length === 64 && !k.keyHash.includes(k.key.slice(8)) && k.prefix.length < k.key.length);
ok("a key is read from Authorization or x-api-key, nothing else", readKey(H({ authorization: `Bearer ${k.key}` })) === k.key && readKey(H({ authorization: `bearer ${k.key}` })) === k.key && readKey(H({ "x-api-key": k.key })) === k.key && readKey(H({})) === null && readKey(H({ authorization: "Bearer abc" })) === null && readKey(H({ authorization: `Bearer ${"x".repeat(300)}` })) === null && readKey(H({ authorization: "Basic dXNlcjpwYXNz" })) === null);
ok("page sizes are bounded", pageSize(null) === 50 && pageSize("5") === 5 && pageSize("100000") === 100 && pageSize("0") === 50 && pageSize("-3") === 50 && pageSize("abc") === 50 && pageSize("2.5") === 50);
const auth = rd("lib/apiAuth.ts");
ok("the API checks the key hash, rejects revoked keys, and rate-limits per address and per key", /keyHash: hashKey\(key\)/.test(auth) && /row\.revokedAt/.test(auth) && /apiv1:ip:/.test(auth) && /apiv1:key:/.test(auth) && /Retry-After/.test(auth) && /no-store/.test(auth));
for (const f of ["app/api/v1/properties/route.ts", "app/api/v1/inspections/route.ts", "app/api/v1/inspections/[id]/route.ts"]) {
  const s = rd(f);
  ok(`${f}: authenticates first, filters every query by the key's company, read-only`, /authenticateApi\(req\)/.test(s) && /companyId: a\.companyId/.test(s) && !/\b(POST|PUT|PATCH|DELETE)\b/.test(s) && !/\.(create|update|delete)\w*\(/.test(s));
}
ok("the inspection list hides deleted records and bad filters are refused", /deletedAt: null/.test(rd("app/api/v1/inspections/route.ts")) && /status must be draft or completed/.test(rd("app/api/v1/inspections/route.ts")) && /archivedAt: null/.test(rd("app/api/v1/properties/route.ts")));
ok("the API exposes no tenant contact details, ids of staff or credentials", !/email|phone|password|encryptedCredentials|inspectorId/i.test(rd("app/api/v1/inspections/route.ts") + rd("app/api/v1/properties/route.ts") + rd("app/api/v1/inspections/[id]/route.ts")));
const act = rd("lib/actions/apiKeys.ts");
ok("only an Admin can make or revoke keys, a company is limited, revoking is scoped to the company, the key is shown once", /role !== "ADMIN"/.test(act) && /MAX_KEYS_PER_COMPANY/.test(act) && /updateMany\(\{ where: \{ id, companyId: ctx\.companyId/.test(act) && /keyHash: k\.keyHash/.test(act) && !/key: k\.key[,} ]/.test(act.replace("return { key: k.key }", "")));
ok("the key settings page is Admin-only and lists only this company's live keys, never the hash", /user\?\.role === "ADMIN"/.test(rd("app/dashboard/settings/api/page.tsx")) && /revokedAt: null/.test(rd("app/dashboard/settings/api/page.tsx")) && !/keyHash/.test(rd("app/dashboard/settings/api/page.tsx")) && /settings\/api/.test(rd("app/dashboard/settings/page.tsx")));
ok("schema has the key table related to the company, with a unique hash", /model ApiKey \{[\s\S]*keyHash\s+String\s+@unique[\s\S]*\}/.test(rd("prisma/schema.prisma")) && /apiKeys\s+ApiKey\[\]/.test(rd("prisma/schema.prisma")));

// ---- SMS ----
ok("UK mobiles are normalised; everything else refused", ["07700 900123", "+44 7700 900123", "0044 7700-900123", "(07700) 900123"].every((v) => normaliseUkMobile(v) === "+447700900123") && [null, 5, "", "01632 960001", "+1 202 555 0100", "07700 90012", "077009001234", "abc"].every((v) => normaliseUkMobile(v as any) === null));
ok("texts are off until all three Twilio settings exist", !smsConfigured({}) && !smsConfigured({ TWILIO_ACCOUNT_SID: "a", TWILIO_AUTH_TOKEN: "b" }) && smsConfigured({ TWILIO_ACCOUNT_SID: "a", TWILIO_AUTH_TOKEN: "b", TWILIO_FROM: "+441" }));
let calls: any[] = [];
const fakeFetch = (okRes: boolean) => (async (url: any, init: any) => { calls.push({ url, init }); return { ok: okRes } as any; }) as any;
const env = { TWILIO_ACCOUNT_SID: "AC123", TWILIO_AUTH_TOKEN: "tok", TWILIO_FROM: "+441234567890" };
const sent = await sendSms("07700 900123", "Hello", env, fakeFetch(true));
ok("a text is sent to Twilio with basic auth and the cleaned number", sent && calls.length === 1 && calls[0].url === "https://api.twilio.com/2010-04-01/Accounts/AC123/Messages.json" && calls[0].init.headers.Authorization === "Basic " + Buffer.from("AC123:tok").toString("base64") && /To=%2B447700900123/.test(calls[0].init.body) && /Body=Hello/.test(calls[0].init.body));
calls = [];
ok("nothing is sent when not configured, the number is bad, Twilio refuses, or the network fails", !(await sendSms("07700 900123", "x", {}, fakeFetch(true))) && !(await sendSms("12345", "x", env, fakeFetch(true))) && calls.length === 0 && !(await sendSms("07700 900123", "x", env, fakeFetch(false))) && !(await sendSms("07700 900123", "x", env, (async () => { throw new Error("down"); }) as any)));
const day = dayAheadText([{ address: "2 B St", at: new Date("2026-12-11T14:00:00Z") }, { address: "1 A St", at: new Date("2026-12-11T09:30:00Z") }], "tomorrow")!;
ok("the evening text names the count and the earliest visit; empty day sends nothing; long text is cut", /2 inspections tomorrow/.test(day) && /1 A St at 09:30/.test(day) && dayAheadText([], "tomorrow") === null && clipSms("x".repeat(500)).length === 300 && /check-out coming up at 5 C Rd/.test(checkOutText("5 C Rd", new Date("2026-12-12T10:00:00Z"))));
const dcron = rd("app/api/cron/day-ahead/route.ts");
ok("the evening cron needs the cron secret, only texts people who opted in with a number, and is scheduled", /hasCronSecret/.test(dcron) && /smsOptIn: true/.test(dcron) && /smsPhone: \{ not: null \}/.test(dcron) && /day-ahead/.test(rd("vercel.json")) && /smsOptIn && i\.inspector\.smsPhone/.test(rd("app/api/cron/checkout-reminders/route.ts")));
const sact = rd("lib/actions/sms.ts");
ok("each person sets only their own number; switching on needs a valid number", /where: \{ id: u\.id \}/.test(sact) && /normaliseUkMobile/.test(sact) && /role === "CLIENT"/.test(sact));
ok("the page says plainly when texting is not switched on", /sms-not-configured/.test(rd("app/dashboard/settings/sms/page.tsx")));

// ---- offline ----
const html = `<img src="/a.png"><img class=x src='https://blob.example/p.jpg?x=1&amp;y=2'><img src="data:image/png;base64,AAA"><img src="javascript:alert(1)"><img src="/a.png"><img alt="n" src="blob:abc">`;
const urls = extractImageUrls(html, "https://app.example");
ok("photo addresses are found, de-duplicated and decoded; data/javascript/blob pictures are skipped", JSON.stringify(urls) === JSON.stringify(["https://app.example/a.png", "https://blob.example/p.jpg?x=1&y=2"]), urls);
ok("the number of photos kept per page is capped", extractImageUrls(Array.from({ length: 100 }, (_, i) => `<img src="/i${i}.png">`).join(""), "https://a.b", 40).length === 40);
ok("only real inspection ids make a path", inspectionPath("cmabc123def456ghi") === "/dashboard/inspections/cmabc123def456ghi" && inspectionPath("../../etc") === null && inspectionPath("a/b") === null && inspectionPath("") === null);
const sd = rd("components/SaveDayOffline.tsx"), rp = rd("app/dashboard/route/page.tsx");
ok("My day offers saving for offline, passes only its own inspection ids, and opens inspections by a full page load that the offline copy can answer", /<SaveDayOffline ids=\{plan\.map/.test(rp) && /<a href=\{`\/dashboard\/inspections\/\$\{s\.id\}`\}/.test(rp) && /serviceWorker\.controller/.test(sd) && /credentials: "same-origin"/.test(sd) && /new Image\(\)/.test(sd) && /role="alert"/.test(sd));

// ---- CSP ----
const rep = cspHeaders({});
ok("by default the full policy is only REPORTED, the safe directives are enforced", rep.length === 2 && rep[0].key === "Content-Security-Policy" && rep[0].value === ALWAYS_ENFORCED && rep[1].key === "Content-Security-Policy-Report-Only" && rep[1].value === fullPolicy());
const enf = cspHeaders({ CSP_ENFORCE: "1" });
ok("CSP_ENFORCE=1 enforces the full policy with no code change", enf.length === 1 && enf[0].key === "Content-Security-Policy" && enf[0].value === fullPolicy() && cspHeaders({ CSP_ENFORCE: "yes" }).length === 2);
const pol = fullPolicy();
ok("the policy allows what the app uses (self, Stripe, Sentry, blob photos, camera/mic blobs) and blocks plug-ins, framing, other sites' scripts", /default-src 'self'/.test(pol) && /script-src 'self' 'unsafe-inline' https:\/\/js\.stripe\.com/.test(pol) && /sentry\.io/.test(pol) && /vercel-storage\.com/.test(pol) && /media-src 'self' blob:/.test(pol) && /worker-src 'self' blob:/.test(pol) && /object-src 'none'/.test(pol) && /frame-ancestors 'self'/.test(pol) && !/script-src[^;]*\*[^.]/.test(pol.replace(/\*\.\w+\.\w+/g, "")) && !/unsafe-eval/.test(pol) && /report-uri \/api\/csp-report/.test(pol));
ok("next.config uses the policy builder", /cspHeaders\(\)/.test(rd("next.config.mjs")) && /from "\.\/lib\/csp\.mjs"/.test(rd("next.config.mjs")));
const cr = rd("app/api/csp-report/route.ts");
ok("the report endpoint is rate limited, size limited, cleans what it logs, and always answers 204", /checkRateLimit/.test(cr) && /slice\(0, 8000\)/.test(cr) && /\\u0000-\\u001f/.test(cr) && (cr.match(/status: 204/g) || []).length >= 2 && !/prisma/.test(cr));

// ---- translated menus ----
ok("every language has every menu word, non-empty, and differs from English for at least most of them", UI_TRANSLATED_CODES.every((c) => UI_KEYS.every((key) => ui(c, key).trim().length > 0)) && UI_TRANSLATED_CODES.every((c) => UI_KEYS.filter((key) => ui(c, key) !== ui("en", key)).length >= 10));
ok("English and unknown languages fall back to English; a bad cookie value means English", ui("en", "logOut") === "Log out" && ui("xx", "logOut") === "Log out" && ui("__proto__", "logOut") === "Log out" && uiLang("pl") === "pl" && uiLang("en") === "en" && uiLang("zz") === "en" && uiLang("__proto__") === "en" && uiLang(undefined) === "en" && uiLang("constructor") === "en");
ok("the picker lists English plus every language the report translator offers (menus hand-translated for some), Arabic and Urdu are right-to-left", UI_LANGUAGES.length >= UI_TRANSLATED_CODES.length + 1 && UI_TRANSLATED_CODES.every((c) => UI_LANGUAGES.some((l) => l.code === c)) && UI_LANGUAGES.some((l) => l.code === "cy") && uiLang("cy") === "cy" && ui("cy", "logOut") === "Log out" && isRtl("ar") && isRtl("ur") && !isRtl("pl") && !isRtl("en"));
const sb = rd("app/dashboard/sidebar.tsx"), tb = rd("app/dashboard/mobile-tab-bar.tsx"), lay = rd("app/dashboard/layout.tsx");
ok("the layout reads the language from the cookie through the validator and passes it to both menus; both use the dictionary", /uiLang\(\(await cookies\(\)\)\.get\(UI_LANG_COOKIE\)/.test(lay) && /<Sidebar [^>]*lang=\{lang\}/.test(lay) && /<MobileTabBar lang=\{lang\}/.test(lay) && /ui\(lang, link\.key\)/.test(sb) && /UiLanguagePicker/.test(sb) && /ui\(lang, tab\.key\)/.test(tb) && /ui\(lang, item\.key\)/.test(tb) && !/label: "/.test(tb + sb));
console.log(`\nAPI, SMS, offline, CSP, menus: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
