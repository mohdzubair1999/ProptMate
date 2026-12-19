import { readFileSync } from "node:fs";
import { isStaleAppError, isBlankPage, mayReload, RELOAD_COOLDOWN_MS, nextBlankStreak, pruneReloads, watchdogAction, isTypingUnsaved, newerVersionLive, WATCH_INTERVAL_MS } from "../lib/resumeGuard";
let pass = 0, fail = 0; const ok = (n: string, c: boolean, x: any = "") => { c ? pass++ : (fail++, console.log("FAIL:", n, JSON.stringify(x).slice(0, 400))); };
const rd = (p: string) => readFileSync(p, "utf8");

// (read from the source: loading the PDF library outside the build is not possible in this test runner)
const chrome = rd("lib/pdf/pageChrome.tsx");
const mm = (name: string) => { const m = chrome.match(new RegExp(`export const ${name} = \\((\\d+) / 25\\.4\\) \\* 72`)); return m ? Number(m[1]) : null; };
ok("the gap after every report section is exactly 1 cm (10 mm), and the page margin is still 2 cm (20 mm)", mm("SECTION_GAP") === 10 && mm("PAGE_MARGIN") === 20, [mm("SECTION_GAP"), mm("PAGE_MARGIN")]);
ok("both report layouts take their section gap from that one constant (no other hard-coded gap)", /marginBottom: SECTION_GAP/.test(rd("lib/pdf/InspectionReportDocument.tsx")) && /marginBottom: SECTION_GAP/.test(rd("lib/pdf/TemplateReportDocument.tsx")) && !/SECTION_GAP\s*=\s*\(20/.test(rd("lib/pdf/pageChrome.tsx")));

ok("stale-app errors are recognised (old script file gone, unknown server action, HTML where a script was expected)", ["ChunkLoadError: Loading chunk 123 failed.", "Failed to fetch dynamically imported module: https://x/_next/static/a.js", "Importing a module script failed.", "Failed to find Server Action \"abc\". This request might be from an older or newer deployment."].every(isStaleAppError) && isStaleAppError(new Error("Loading chunk 9 failed")) && isStaleAppError({ message: "ChunkLoadError" }));
ok("ordinary errors are NOT treated as stale (so they are reported, not silently reloaded)", ["Cannot read properties of undefined", "Network request failed", "Unexpected token '<', \"<!DOCTYPE \"... is not valid JSON", "", null, undefined, 42].every((m) => !isStaleAppError(m as any)));
ok("a page is blank only when it has no readable text, no buttons or links and no images", isBlankPage("", 0, 0) && isBlankPage("  \n ", 0, 0) && !isBlankPage("Dashboard", 0, 0) && !isBlankPage("", 1, 0) && !isBlankPage("", 0, 1) && !isBlankPage("Loading your inspections", 0, 0));
ok("auto-reload happens at most once every 20 seconds (no reload loop), and a clock that went backwards still allows it", mayReload(null, 1000) && !mayReload(1000, 1000 + RELOAD_COOLDOWN_MS - 1) && mayReload(1000, 1000 + RELOAD_COOLDOWN_MS) && mayReload(5000, 1000) && mayReload(NaN, 10));

const g = rd("components/ResumeGuard.tsx");
ok("the watchdog looks every 3 seconds while the page is on screen, only after a first pause, and never while the page is hidden", WATCH_INTERVAL_MS === 3000 && /setInterval\(watch, WATCH_INTERVAL_MS\)/.test(g) && /setTimeout\(watch, 6000\)/.test(g) && /document\.visibilityState !== "visible"\) \{ streak = 0; return; \}/.test(g));
ok("when the phone wakes it looks again after a short pause", /visibilitychange/.test(g) && /pageshow/.test(g) && /e\.persisted/.test(g) && /setTimeout\(watch, 2500\)/.test(g));
ok("it reloads on a blank page, and after a second blank shows a message instead of reloading again", /action === "reload"\) reload\("blank-reload"\)/.test(g) && /action === "fallback"/.test(g) && /Reload the page/.test(g));
ok("the message is drawn outside the app (straight into the page), so it shows even when the app has fallen over", /document\.documentElement\.appendChild\(box\)/.test(g) && /z-index:2147483647/.test(g));
ok("a stale-script error reloads, but never underneath someone who is typing (a button is offered instead)", /isTypingUnsaved\(document\.activeElement/.test(g) && /Refresh when you're ready/.test(g) && /isStaleAppError\(e\.reason\)/.test(g) && /isStaleAppError\(e\.message\)/.test(g));
ok("a newer release is noticed (checked at most once a minute) and offered as a button, never forced", /newerVersionLive\(build, j\?\.build\)/.test(g) && /60000/.test(g) && /A new version of ProptMate is ready/.test(g) && /NEXT_PUBLIC_BUILD_ID/.test(g));
ok("every time it steps in, a note goes to Sentry with page, device, memory and last errors, but never the web address query", /Sentry\.captureMessage/.test(g) && /path: location\.pathname/.test(g) && !/location\.href|location\.search/.test(g) && /heapUsedMb/.test(g) && /recentErrors/.test(g));
ok("the guard is mounted for every page", /<ResumeGuard \/>/.test(rd("app/layout.tsx")));
ok("the build id reaches the page and the health check", /NEXT_PUBLIC_BUILD_ID: process\.env\.VERCEL_GIT_COMMIT_SHA/.test(rd("next.config.mjs")) && /build: process\.env\.VERCEL_GIT_COMMIT_SHA/.test(rd("app/api/health/route.ts")));

// ---- the rules behind the watchdog ----
ok("a blank look counts up and any real look resets it", nextBlankStreak(0, true) === 1 && nextBlankStreak(1, true) === 2 && nextBlankStreak(5, false) === 0);
ok("one blank look does nothing; two in a row reload; after two reloads in two minutes it shows the message instead", watchdogAction(0, 0) === "none" && watchdogAction(1, 0) === "none" && watchdogAction(2, 0) === "reload" && watchdogAction(2, 1) === "reload" && watchdogAction(2, 2) === "fallback" && watchdogAction(9, 5) === "fallback");
ok("old reloads drop out of the count after two minutes, and junk in storage is ignored", JSON.stringify(pruneReloads([1000, 50000, 119000, "x", null, NaN, 999999], 130000)) === "[50000,119000]" && pruneReloads("nope", 5).length === 0 && pruneReloads(undefined, 5).length === 0);
ok("typing is protected: a box with text in it, or an editable area, blocks an automatic reload; empty boxes and buttons do not", isTypingUnsaved({ tagName: "TEXTAREA", value: "notes" }) && isTypingUnsaved({ tagName: "INPUT", type: "text", value: "x" }) && isTypingUnsaved({ tagName: "DIV", isContentEditable: true }) && !isTypingUnsaved({ tagName: "TEXTAREA", value: "  " }) && !isTypingUnsaved({ tagName: "INPUT", type: "checkbox", value: "on" }) && !isTypingUnsaved({ tagName: "BUTTON" }) && !isTypingUnsaved(null));
ok("a newer version is only reported when both ids are real and different", newerVersionLive("abc", "def") && !newerVersionLive("abc", "abc") && !newerVersionLive("dev", "def") && !newerVersionLive("abc", "dev") && !newerVersionLive(undefined, "def") && !newerVersionLive("abc", undefined) && !newerVersionLive("", "def") && !newerVersionLive("abc", 5));
ok("a failing page shows a calm message with Try again and Reload (never a blank screen), in the whole app and inside the dashboard (menu stays)", /ErrorPanel/.test(rd("app/error.tsx")) && /where="dashboard"/.test(rd("app/dashboard/error.tsx")) && /Try again/.test(rd("components/ErrorPanel.tsx")) && /Reload the page/.test(rd("components/ErrorPanel.tsx")) && /Reload the page/.test(rd("app/global-error.tsx")) && /isStaleAppError\(error\)/.test(rd("app/global-error.tsx")) && /isStaleAppError\(error\)/.test(rd("components/ErrorPanel.tsx")));
ok("stale-page errors are not sent to Sentry as bugs, real ones are", /if \(!stale\) Sentry\.captureException/.test(rd("components/ErrorPanel.tsx")) && /if \(!stale\) Sentry\.captureException/.test(rd("app/global-error.tsx")));
console.log(`resumeAndGap: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
