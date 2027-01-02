import { readFileSync } from "node:fs";
let pass = 0, fail = 0; const ok = (n: string, c: boolean, x: any = "") => { c ? pass++ : (fail++, console.log("FAIL:", n, typeof x === "string" ? x.slice(0, 300) : JSON.stringify(x).slice(0, 300))); };
const rd = (f: string) => readFileSync(f, "utf8");
const lum = (h: string) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a: string, b: string) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

const tw = rd("tailwind.config.ts");
const signal = tw.match(/signal: "(#[0-9A-Fa-f]{6})"/)![1], paper = tw.match(/paper: "(#[0-9A-Fa-f]{6})"/)![1];
ok("white text on the brand orange is readable (at least 4.5 to 1), and the orange is readable as text on white and on the paper background", ratio(signal, "#FFFFFF") >= 4.5 && ratio(signal, paper) >= 4.5, [signal, ratio(signal, "#FFFFFF"), ratio(signal, paper)]);
ok("the slate and green text colours are readable too", ratio(tw.match(/slate: "(#[0-9A-Fa-f]{6})"/)![1], paper) >= 4.5 && ratio(tw.match(/verified: "(#[0-9A-Fa-f]{6})"/)![1], "#FFFFFF") >= 4.5);

// every label on the public forms points at its field, and every such field has that id
for (const f of ["app/login/login-form.tsx", "app/signup/page.tsx", "app/contact/contact-form.tsx", "app/forgot-password/page.tsx", "app/reset-password/page.tsx"]) {
  const s = rd(f);
  const labels = [...s.matchAll(/<label htmlFor="([^"]+)"/g)].map((m) => m[1]);
  const bare = (s.match(/<label className="text-sm text-slate">/g) || []).length;
  ok(`${f}: every label names its field, and every field has that id`, labels.length >= 1 && bare === 0 && labels.every((id) => s.includes(`id="${id}"`)) && new Set(labels).size === labels.length, { labels, bare });
}
ok("the 'Forgot password' link is big enough to touch", /href="\/forgot-password" className="[^"]*inline-block py-2/.test(rd("app/login/login-form.tsx")));
ok("the login page is drawn by the server (no waiting for scripts), and still reads reset, deleted, reason and next from the address", !/useSearchParams/.test(rd("app/login/login-form.tsx")) && /await searchParams/.test(rd("app/login/page.tsx")) && /nextRaw=\{one\("next"\)\}/.test(rd("app/login/page.tsx")) && /safeNextPath\(nextRaw\)/.test(rd("app/login/login-form.tsx")) && /reason === "expired"/.test(rd("app/login/login-form.tsx")));
const css = rd("app/globals.css");
ok("the web fonts have same-size stand-ins while they load", /font-family: 'Inter Fallback'[^}]*size-adjust/.test(css) && /font-family: 'Space Grotesk Fallback'[^}]*size-adjust/.test(css) && /--font-inter: 'Inter', 'Inter Fallback'/.test(css) && /--font-space-grotesk: 'Space Grotesk', 'Space Grotesk Fallback'/.test(css));
const lay = rd("app/layout.tsx");
ok("the site has an icon (so no request for a missing favicon) and the matching theme colour", /icons: \{ icon: \[\{ url: "\/icon-192\.png"/.test(lay) && lay.includes(`themeColor: "${signal}"`));
const ic = rd("instrumentation-client.ts");
ok("error reporting is loaded after the page has settled, buffers early errors, and can never break the page", /import\("@sentry\/nextjs"\)/.test(ic) && !/^import .*@sentry/m.test(ic) && /setTimeout\(go, 8000\)/.test(ic) && /early\.splice\(0\)/.test(ic) && /\.catch\(\(\) => \{/.test(ic) && /onRouterTransitionStart/.test(ic) && /tracesSampleRate/.test(ic));
ok("the home page badge no longer fades its text", !/Mandatory HMO licence[^<]*<\/p>/.test(rd("app/page.tsx").replace(/(<p className="text-xs uppercase tracking-wide)>/, "$1")) || !/opacity-80">Mandatory/.test(rd("app/page.tsx")));
ok("inside the signed-in app error reporting starts at once, so the white-screen safety net can report", /startsWith\("\/dashboard"\)/.test(ic) && /if \(inApp\) go\(\);/.test(ic));
console.log(`\nsiteScore: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
