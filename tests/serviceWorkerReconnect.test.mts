import { readFileSync } from "node:fs";
import vm from "node:vm";
let pass = 0, fail = 0; const ok = (n: string, c: boolean, x: any = "") => { c ? pass++ : (fail++, console.log("FAIL:", n, JSON.stringify(x).slice(0, 300))); };
const src = readFileSync("public/sw.js", "utf8");

// Run the real service worker file against a pretend browser.
let networkUp = true; const cacheStore = new Map<string, any>();
const handlers: Record<string, (e: any) => void> = {};
const calls: string[] = [];
const sandbox: any = {
  URL, Response, console, Promise, setTimeout,
  self: { location: { origin: "https://app.test" }, addEventListener: (t: string, h: any) => (handlers[t] = h), skipWaiting() {}, clients: { claim() {} } },
  caches: { match: async (req: any) => cacheStore.get(req.url), open: async () => ({ put: async (r: any, v: any) => { cacheStore.set(r.url, v); }, keys: async () => [...cacheStore.keys()].map((url) => ({ url })), delete: async () => true, add: async () => {} }), keys: async () => [], delete: async () => true },
  fetch: async (req: any) => { calls.push(req.url); if (!networkUp) throw new TypeError("Failed to fetch"); return new Response("live:" + req.url, { status: 200 }); },
};
vm.createContext(sandbox); vm.runInContext(src, sandbox);
const run = async (url: string, o: { mode?: string; method?: string; destination?: string } = {}) => {
  let answer: Promise<Response> | undefined; const waits: Promise<any>[] = [];
  handlers.fetch({ request: { url, method: o.method || "GET", mode: o.mode || "navigate", destination: o.destination || "document" }, respondWith: (p: any) => (answer = Promise.resolve(p)), waitUntil: (p: any) => waits.push(p) });
  const res = answer ? await answer : undefined; await Promise.all(waits); return res;
};

networkUp = true;
ok("online: an ordinary page loads from the network exactly as before", (await (await run("https://app.test/dashboard"))!.text()) === "live:https://app.test/dashboard");
networkUp = false;
const off = await run("https://app.test/dashboard");
const html = await off!.text();
ok("offline right after waking: an ordinary page shows the reconnecting page (not a blank screen)", off!.status === 200 && /Reconnecting/.test(html) && /text\/html/.test(off!.headers.get("Content-Type") || ""));
ok("the reconnecting page retries by itself, on a timer, when the app is shown again, and when the connection returns, and has a button", /\/api\/health/.test(html) && /location\.reload\(\)/.test(html) && /visibilitychange/.test(html) && /"online"/.test(html) && /Try now/.test(html));
networkUp = true; await run("https://app.test/dashboard/inspections/abc"); // cached while online
networkUp = false;
ok("an inspection page already opened before is still served from the device when offline", (await (await run("https://app.test/dashboard/inspections/abc"))!.text()) === "live:https://app.test/dashboard/inspections/abc");
const never = await run("https://app.test/dashboard/inspections/never-opened");
ok("an inspection page never opened before, with no network, shows the reconnecting page too", /Reconnecting/.test(await never!.text()));
ok("other requests are untouched (scripts, API calls, posts are not intercepted)", (await run("https://app.test/_next/static/a.js", { mode: "no-cors", destination: "script" })) === undefined && (await run("https://app.test/api/upload", { method: "POST", mode: "cors" })) === undefined);
ok("a page on another website is never intercepted", (await run("https://other.example/x")) === undefined);
ok("a photo that cannot load offline is still just a failed image, not the reconnecting page", (await run("https://blob.test/p.jpg", { mode: "no-cors", destination: "image" }))!.type === "error");
console.log(`serviceWorkerReconnect: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
