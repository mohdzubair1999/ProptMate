"use client";

import { useEffect } from "react";
import * as Sentry from "@sentry/nextjs";
import { isBlankPage, isStaleAppError, isTypingUnsaved, mayReload, newerVersionLive, nextBlankStreak, pruneReloads, watchdogAction, WATCH_INTERVAL_MS } from "@/lib/resumeGuard";

const LAST_KEY = "proptmate:lastAutoReload";
const LIST_KEY = "proptmate:autoReloads";

// The safety net against a white screen, whatever caused it (the phone slept, an old script file is gone, the browser ran out of memory,
// a page crashed). Nothing here can stop a page from drawing; it only looks, and steps in when the page is empty:
//   1. every few seconds while the page is on screen, and when the phone wakes: if there is nothing to read or tap, load the page again;
//   2. if it is empty again straight after, stop reloading and show a plain message with a button (drawn outside the app, so it works even
//      when the app itself has fallen over);
//   3. an old-script-file error reloads the page too, unless someone is typing (then it offers a button instead);
//   4. when a newer version of the app has been released, a small notice offers to refresh, so an old open page never meets a new server;
//   5. every time it steps in, a note goes to Sentry (page, device, memory, the last errors) so the cause can be found and fixed.
export default function ResumeGuard() {
  useEffect(() => {
    const recentErrors: string[] = [];
    const build = process.env.NEXT_PUBLIC_BUILD_ID;
    const read = (k: string) => { try { return sessionStorage.getItem(k); } catch { return null; } };
    const readList = () => { try { return pruneReloads(JSON.parse(read(LIST_KEY) || "[]"), Date.now()); } catch { return []; } };
    const write = (k: string, v: string) => { try { sessionStorage.setItem(k, v); } catch { /* storage blocked */ } };

    const report = (kind: string) => {
      try {
        const mem = (performance as any).memory;
        Sentry.captureMessage(`white-screen-guard: ${kind}`, {
          level: "warning",
          tags: { guard: kind },
          extra: {
            path: location.pathname, // never the query string
            standalone: window.matchMedia?.("(display-mode: standalone)").matches ?? null,
            visible: document.visibilityState,
            userAgent: navigator.userAgent,
            deviceMemoryGb: (navigator as any).deviceMemory ?? null,
            heapUsedMb: mem ? Math.round(mem.usedJSHeapSize / 1048576) : null,
            heapLimitMb: mem ? Math.round(mem.jsHeapSizeLimit / 1048576) : null,
            build,
            recentErrors,
          },
        });
      } catch { /* reporting must never cause a problem of its own */ }
    };

    const notice = (id: string, message: string, button: string, strong: boolean) => {
      if (document.getElementById(id)) return;
      const box = document.createElement("div");
      box.id = id;
      box.setAttribute("role", strong ? "alert" : "status");
      box.style.cssText = strong
        ? "position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;background:#FBF8F4;color:#25344A;font-family:system-ui,sans-serif;text-align:center;padding:24px"
        : "position:fixed;left:12px;right:12px;bottom:12px;z-index:2147483646;background:#25344A;color:#fff;font-family:system-ui,sans-serif;border-radius:12px;padding:12px 14px;display:flex;gap:12px;align-items:center;justify-content:space-between;font-size:14px";
      const text = document.createElement("div");
      text.style.cssText = strong ? "max-width:340px;line-height:1.5" : "";
      text.textContent = message;
      const btn = document.createElement("button");
      btn.textContent = button;
      btn.style.cssText = "padding:10px 18px;border:0;border-radius:8px;background:#D96B44;color:#fff;font-size:16px;" + (strong ? "display:block;margin:14px auto 0" : "flex:none");
      btn.onclick = () => location.reload();
      text.appendChild(strong ? btn : document.createTextNode(""));
      box.appendChild(text);
      if (!strong) box.appendChild(btn);
      document.documentElement.appendChild(box);
    };

    const reload = (kind: string) => {
      write(LAST_KEY, String(Date.now()));
      const times = readList();
      times.push(Date.now());
      write(LIST_KEY, JSON.stringify(times));
      report(kind);
      location.reload();
    };

    const looksBlank = () => {
      const body = document.body;
      if (!body) return true;
      return isBlankPage(body.innerText || "", body.querySelectorAll("a,button,input,select,textarea,[role=button]").length, body.querySelectorAll("img,svg,canvas,iframe,video,object,embed").length);
    };

    let streak = 0;
    const watch = () => {
      if (document.visibilityState !== "visible") { streak = 0; return; }
      if (document.getElementById("pm-guard-fallback")) return;
      streak = nextBlankStreak(streak, looksBlank());
      const times = readList();
      const action = watchdogAction(streak, times.length);
      if (action === "reload") reload("blank-reload");
      if (action === "fallback") { report("blank-fallback"); notice("pm-guard-fallback", "Something went wrong showing this page. Your work is saved on this device.", "Reload the page", true); }
    };
    // the first look is a little after the page opens, so a page that is still loading is never mistaken for a blank one
    const first = setTimeout(watch, 6000);
    const timer = setInterval(watch, WATCH_INTERVAL_MS);

    const staleReload = () => {
      let last: number | null = null;
      const v = read(LAST_KEY); last = v ? Number(v) : null;
      if (!mayReload(last, Date.now())) return;
      if (isTypingUnsaved(document.activeElement as any)) { notice("pm-guard-refresh", "This page is out of date. Refresh when you're ready.", "Refresh", false); return; }
      reload("stale-reload");
    };

    let lastVersionCheck = 0;
    const checkVersion = async () => {
      if (Date.now() - lastVersionCheck < 60000) return;
      lastVersionCheck = Date.now();
      try {
        const c = new AbortController(); const t = setTimeout(() => c.abort(), 4000);
        const r = await fetch("/api/health", { cache: "no-store", signal: c.signal }); clearTimeout(t);
        const j = await r.json();
        if (newerVersionLive(build, j?.build)) notice("pm-guard-newer", "A new version of ProptMate is ready.", "Update", false);
      } catch { /* offline or slow: try again next time */ }
    };

    const onVisible = () => { if (document.visibilityState === "visible") { streak = 0; setTimeout(watch, 2500); void checkVersion(); } };
    const onPageShow = (e: PageTransitionEvent) => { if (e.persisted) { streak = 1; setTimeout(watch, 2500); } };
    const onError = (e: ErrorEvent) => { recentErrors.push(String(e.message).slice(0, 200)); if (recentErrors.length > 5) recentErrors.shift(); if (isStaleAppError(e.message) || isStaleAppError(e.error)) staleReload(); };
    const onRejection = (e: PromiseRejectionEvent) => { const m = e.reason?.message ?? String(e.reason); recentErrors.push(String(m).slice(0, 200)); if (recentErrors.length > 5) recentErrors.shift(); if (isStaleAppError(e.reason)) staleReload(); };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("pageshow", onPageShow);
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    void checkVersion();
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pageshow", onPageShow);
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);
  return null;
}
