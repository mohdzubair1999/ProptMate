import type { Area } from "@/lib/areaInfo";
import type { Notice } from "@/lib/licensing/upcoming";

// Where the property sits (ward, constituency), planning designations, nearby police-reported incidents and any licensing schemes the company
// has noted for this council or ward. Calm wording: these are facts about a place, not warnings.
const FLAG_NOTE: Record<string, string> = {
  article4: "Planning permission may be needed to turn a home into a small HMO here.",
  conservation: "Extra planning rules apply to changes to the outside of the building.",
  listed: "Listed building rules can apply to changes inside and out.",
  flood: "Worth checking the insurance and the council's flood information.",
  greenbelt: "Extra planning rules apply to building and extensions.",
  trees: "Trees nearby may be protected, which matters for works close to them.",
};

// "2026-10" -> "October 2026"; anything unexpected is shown as it came
const monthName = (m: string) => { const x = /^(\d{4})-(\d{2})$/.exec(m); if (!x) return m; const i = Number(x[2]) - 1; const n = ["January","February","March","April","May","June","July","August","September","October","November","December"][i]; return n ? `${n} ${x[1]}` : m; };

export default function AreaCard({ area, notices, council }: { area: Area | null | undefined; notices?: Notice[]; council?: string | null }) {
  const noticeList = notices ?? [];
  if (!area && noticeList.length === 0) return null;
  const rows: [string, string][] = [];
  if (area?.ward) rows.push(["Council ward", area.ward]);
  if (area?.constituency) rows.push(["Constituency", area.constituency]);
  if (area?.parish) rows.push(["Parish", area.parish]);
  if (area?.region) rows.push(["Region", area.region]);
  return (
    <div className="rounded-xl border border-line bg-white p-4 sm:p-5 space-y-4" data-testid="area-card">
      <p className="text-sm font-medium text-ink">The area around this address</p>

      {noticeList.length > 0 && (
        <ul className="space-y-2" data-testid="upcoming-notices">
          {noticeList.map((n) => (
            <li key={n.plan.id} className={`text-sm rounded-lg px-3 py-2 border ${n.phase === "coming" ? "bg-sky-50 border-sky-200 text-sky-900" : n.phase === "ending" ? "bg-amber-50 border-amber-200 text-amber-900" : "bg-paper border-line text-ink"}`}>
              <span data-testid={`notice-${n.phase}`}>{n.text}</span>
              {n.plan.url && <> <a href={n.plan.url} target="_blank" rel="noopener noreferrer" className="text-signal hover:underline">Council page</a></>}
              {n.plan.note && <span className="block text-xs text-slate mt-0.5">{n.plan.note}</span>}
            </li>
          ))}
        </ul>
      )}

      {rows.length > 0 && (
        <dl className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-sm" data-testid="area-facts">
          {rows.map(([k, v]) => <div key={k}><dt className="text-xs text-slate">{k}</dt><dd className="text-ink font-medium">{v}</dd></div>)}
        </dl>
      )}
      {area && !area.ward && <p className="text-xs text-slate">The ward was not found for this postcode.</p>}

      {area && area.flags.length > 0 && (
        <ul className="space-y-1.5 text-sm" data-testid="area-flags">
          {area.flags.map((f) => (
            <li key={f.key}><span className="text-ink font-medium">{f.label}</span>{f.names.length ? <span className="text-slate"> · {f.names.join(", ")}</span> : null}<span className="block text-xs text-slate">{FLAG_NOTE[f.key]}</span></li>
          ))}
        </ul>
      )}
      {area && area.planningChecked && area.flags.length === 0 && <p className="text-sm text-slate" data-testid="area-no-flags">No planning designations were found at this address (conservation area, Article 4, listed building outline, flood zone, green belt, protected trees).</p>}

      {area?.crime && (
        <p className="text-sm text-slate" data-testid="area-crime">
          Police recorded {area.crime.total} incident{area.crime.total === 1 ? "" : "s"} within about a mile{area.crime.month ? ` in ${monthName(area.crime.month)}` : ""}{area.crime.top.length ? `, mostly ${area.crime.top.map((t) => t.category).join(", ")}` : ""}. This is a rough guide to the area, not about this building.
        </p>
      )}

      <p className="text-xs text-slate">Planning data: planning.data.gov.uk, Open Government Licence v3.0. Police data: data.police.uk. Ward and constituency: ONS via postcodes.io.{council ? ` Check ${council}'s own pages for anything newer.` : ""}</p>
    </div>
  );
}
