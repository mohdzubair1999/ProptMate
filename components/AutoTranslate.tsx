"use client";

import { useEffect, useRef, useState } from "react";
import { chunkForTranslate, isTranslatable } from "@/lib/uiAutoTranslate";

// Rewrites the page's English words into the chosen language, in place. It reads the words that are on screen, asks the server (which keeps every
// answer, so each text is translated once), and swaps them. Text a person typed into a box is never touched, and a button brings the English back.
// Each swapped text remembers its English and what it was swapped to, so a translated text is never sent to be translated again, and if the page
// itself writes a new English text there, that is treated as new.
const SKIP = new Set(["SCRIPT", "STYLE", "TEXTAREA", "INPUT", "CODE", "PRE", "SVG", "CANVAS", "SELECT", "OPTION", "NOSCRIPT"]);
const ATTRS = ["placeholder", "title", "aria-label"] as const;
const RTL = new Set(["ar", "ur", "fa"]);
const NO = "[data-no-translate],[translate=no],[contenteditable=true],[contenteditable=''],svg,textarea,select";

type Item = { node: Text | Element; attr?: string; value: string };
type Rec = { orig: string; shown: string };

export default function AutoTranslate({ lang }: { lang: string }) {
  const [on, setOn] = useState(true);
  const [problem, setProblem] = useState(false);
  const onRef = useRef(true);
  const tracked = useRef(new Map<object, Map<string, Rec>>());
  const live = useRef(new Set<{ node: Text | Element; attr?: string }>());

  useEffect(() => {
    const key = `pm_ut_${lang}`;
    let cache: Record<string, string> = {};
    try { cache = JSON.parse(sessionStorage.getItem(key) || "{}"); } catch { cache = {}; }
    let timer: any = null, failed = 0, stopped = false, busy = false, editing = false;
    const rtl = RTL.has(lang);
    const prevDir = document.body.getAttribute("dir");
    if (rtl) document.body.setAttribute("dir", "rtl");

    const recs = (node: object) => { let m = tracked.current.get(node); if (!m) { m = new Map(); tracked.current.set(node, m); } return m; };
    // what still needs translating: texts we have not already swapped
    const collect = (): Item[] => {
      const found: Item[] = [];
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
      let n: Node | null;
      while ((n = walker.nextNode())) {
        if (n.nodeType === 1) {
          const el = n as Element;
          if (SKIP.has(el.tagName.toUpperCase()) || el.closest(NO)) continue;
          for (const a of ATTRS) { const v = el.getAttribute(a); if (v && isTranslatable(v)) found.push({ node: el, attr: a, value: v }); }
        } else if (n.nodeType === 3) {
          const t = n as Text, p = t.parentElement;
          if (!p || SKIP.has(p.tagName.toUpperCase()) || p.closest(NO)) continue;
          const v = t.nodeValue ?? "";
          if (isTranslatable(v)) found.push({ node: t, value: v });
        }
      }
      return found.filter((it) => recs(it.node).get(it.attr ?? "")?.shown !== it.value); // skip what we already swapped
    };

    const apply = (items: Item[]) => {
      editing = true;
      for (const it of items) {
        const trimmed = it.value.trim(), tr = cache[trimmed];
        if (!tr || !onRef.current) continue;
        const next = it.value.replace(trimmed, tr);
        if (it.attr) (it.node as Element).setAttribute(it.attr, next); else (it.node as Text).nodeValue = next;
        recs(it.node).set(it.attr ?? "", { orig: it.value, shown: next });
        live.current.add({ node: it.node, attr: it.attr });
      }
      editing = false;
    };

    const run = async () => {
      if (busy || stopped || !onRef.current) return;
      busy = true;
      try {
        const items = collect();
        apply(items); // anything already known is swapped at once
        const need = [...new Set(items.map((i) => i.value.trim()).filter((t) => !(t in cache)))];
        for (const chunk of chunkForTranslate(need)) {
          if (stopped) break;
          const res = await fetch("/api/ui-translate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ language: lang, strings: chunk }) });
          if (res.status === 429) break; // too many just now: try again on the next change
          if (!res.ok) { if (++failed >= 2) { setProblem(true); stopped = true; } break; }
          const j = await res.json();
          chunk.forEach((t: string, k: number) => { if (typeof j.translations?.[k] === "string") cache[t] = j.translations[k]; });
          try { sessionStorage.setItem(key, JSON.stringify(Object.fromEntries(Object.entries(cache).slice(-3000)))); } catch { /* storage full or blocked */ }
          apply(items.filter((i) => !recs(i.node).get(i.attr ?? "") || recs(i.node).get(i.attr ?? "")!.shown !== i.value ? true : false));
        }
      } catch { if (++failed >= 2) setProblem(true); }
      busy = false;
    };

    const obs = new MutationObserver(() => { if (editing || !onRef.current) return; clearTimeout(timer); timer = setTimeout(run, 400); });
    obs.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: [...ATTRS] });
    run();
    return () => { stopped = true; obs.disconnect(); clearTimeout(timer); if (rtl) { prevDir === null ? document.body.removeAttribute("dir") : document.body.setAttribute("dir", prevDir); } };
  }, [lang]);

  const toggle = () => {
    const next = !on; setOn(next); onRef.current = next;
    if (next) { location.reload(); return; }
    // put the English back
    for (const l of live.current) {
      if (!l.node.isConnected) continue;
      const r = tracked.current.get(l.node)?.get(l.attr ?? "");
      if (!r) continue;
      if (l.attr) (l.node as Element).setAttribute(l.attr, r.orig); else (l.node as Text).nodeValue = r.orig;
    }
  };
  return (
    <div data-no-translate className="fixed bottom-20 md:bottom-4 left-3 z-40 print:hidden" translate="no">
      <button onClick={toggle} className="text-xs bg-white/90 border border-line rounded-full px-3 py-1.5 text-slate shadow-sm hover:text-ink" aria-live="polite">{problem ? "Translation unavailable" : on ? "Automatically translated · Show original" : "Show translated"}</button>
    </div>
  );
}
