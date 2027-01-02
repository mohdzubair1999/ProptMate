"use client";
import { useEffect, useState, type ReactNode } from "react";

export type TabDef = { key: string; label: string; hint?: string | null; content: ReactNode };

// Splits a long page section into tabs. Every panel is rendered once and the others are hidden, so nothing is lost and a link like #tab-apply opens that tab.
export default function SectionTabs({ tabs, id = "licensing-tabs" }: { tabs: TabDef[]; id?: string }) {
  const [active, setActive] = useState(tabs[0]?.key);
  useEffect(() => {
    const read = () => { const h = window.location.hash.replace("#tab-", ""); if (window.location.hash.startsWith("#tab-") && tabs.some((t) => t.key === h)) setActive(h); };
    read(); window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, [tabs]);
  const choose = (k: string) => { setActive(k); try { window.history.replaceState(null, "", `#tab-${k}`); } catch { /* the tab still changes */ } };
  return (
    <div className="mt-5" data-testid={id}>
      <div role="tablist" aria-label="Licensing sections" className="flex gap-1 overflow-x-auto border-b border-line -mx-1 px-1">
        {tabs.map((t) => (
          <button key={t.key} type="button" role="tab" id={`tab-${t.key}`} aria-selected={active === t.key} aria-controls={`panel-${t.key}`} onClick={() => choose(t.key)}
            className={`shrink-0 px-4 min-h-[44px] text-sm font-medium border-b-2 -mb-px whitespace-nowrap ${active === t.key ? "border-signal text-ink" : "border-transparent text-slate hover:text-ink"}`} data-testid={`tab-${t.key}`}>
            {t.label}{t.hint ? <span className="ml-1.5 text-[11px] font-normal text-slate">{t.hint}</span> : null}
          </button>
        ))}
      </div>
      {tabs.map((t) => <div key={t.key} role="tabpanel" id={`panel-${t.key}`} aria-labelledby={`tab-${t.key}`} hidden={active !== t.key} className="pt-1">{t.content}</div>)}
    </div>
  );
}
