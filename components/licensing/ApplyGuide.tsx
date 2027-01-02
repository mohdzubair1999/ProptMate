"use client";

import { useEffect, useState } from "react";
import { applyDocuments, applyLinks } from "@/lib/licensing/apply";
import { getCouncilApplyGuide } from "@/lib/actions/licensing";
import ApplySteps from "@/components/licensing/ApplySteps";
import type { CouncilGuide } from "@/lib/licensing/councilGuide";

// "How to apply": buttons to the council's own application page and the list of papers to have ready. The list starts as the usual one for the licence type,
// and is replaced by the council's OWN list (read from its web page, with a link to that page) as soon as that has been found.
export default function ApplyGuide({ council, code, type, label, nation }: { council: string | null; code?: string | null; type: string; label: string; nation: string }) {
  const [own, setOwn] = useState<{ guide: CouncilGuide; checkedAt: string | null } | null>(null);
  const [looked, setLooked] = useState(false);
  useEffect(() => {
    let live = true;
    getCouncilApplyGuide({ council, code: code ?? null, type, nation })
      .then((r) => { if (live) { if (r.guide) setOwn({ guide: r.guide, checkedAt: r.checkedAt }); setLooked(true); } })
      .catch(() => { if (live) setLooked(true); });
    return () => { live = false; };
  }, [council, code, type, nation]);

  const links = applyLinks(council, type, nation);
  // when the council's own application link has been found it replaces the search link, so the council is always the first option
  if (own?.guide.applyUrl) {
    const direct = { kind: "council" as const, label: `Start the application with ${council ?? "the council"}`, url: own.guide.applyUrl, note: "The council's own application link." };
    const at = links.findIndex((l) => l.kind === "council" || l.kind === "find");
    if (at >= 0) links[at] = direct; else links.unshift(direct);
  }
  const docs = own ? own.guide.documents : applyDocuments(type);
  const when = own?.checkedAt ? new Date(own.checkedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : null;
  return (
    <div className="rounded-xl border border-line bg-white p-4 sm:p-5" data-testid="apply-guide" data-source={own ? "council" : "usual"}>
      <h3 className="font-display font-600 text-ink text-sm">How to apply: {label}</h3>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {links.map((l, i) => (
          <li key={l.url}>
            <a href={l.url} target="_blank" rel="noopener noreferrer" data-testid="apply-link" className={`block rounded-lg border px-4 py-3 text-sm transition-colors ${i === 0 ? "bg-ink text-white border-ink hover:opacity-90" : "border-line text-ink hover:border-ink"}`}>
              <span className="font-medium">{l.label} ↗</span>
              <span className={`block text-xs mt-0.5 ${i === 0 ? "text-white/75" : "text-slate"}`}>{l.note}</span>
            </a>
          </li>
        ))}
      </ul>
      <ApplySteps council={council} type={type} label={label} fee={own?.guide.fee ?? null} />
      <details className="mt-4" data-testid="apply-documents" open={!!own}>
        <summary className="cursor-pointer text-sm font-medium text-ink">{own ? `${council}'s list: what to send` : "What to have ready"} ({docs.length} items)</summary>
        <ul className="mt-3 space-y-2">
          {docs.map((d) => (
            <li key={d.label} className="text-sm flex gap-2"><span aria-hidden className="mt-1.5 w-2 h-2 rounded-full shrink-0 bg-slate/40" /><span><span className="text-ink">{d.label}</span>{d.note && <span className="text-slate"> · {d.note}</span>}</span></li>
          ))}
        </ul>
        {own?.guide.fee && <p className="mt-3 text-sm text-ink" data-testid="council-fee">Fee: <span className="text-slate">{own.guide.fee}</span></p>}
        {own ? (
          <p className="mt-3 text-xs text-slate" data-testid="council-source">Read from <a href={own.guide.pageUrl} target="_blank" rel="noopener noreferrer" className="text-signal hover:underline">{council}'s own page</a>{when ? ` on ${when}` : ""}. Check that page for anything new before you send your application.</p>
        ) : (
          <p className="mt-3 text-xs text-slate" data-testid="usual-note">{looked ? "This is the usual list: we could not read this council's own page automatically. Each council has its own form and can ask for more or less, so check theirs before you send anything." : "Looking for this council's own list…"}</p>
        )}
      </details>
    </div>
  );
}
