import Link from "next/link";
import { refreshLookup } from "@/lib/actions/licensing";
import { assess } from "@/lib/licensing/assess";
import { statusView, TONE_CLASSES, occupancyNote } from "@/lib/licensing/calm";
import { LICENCE_LABELS, type LicenceType } from "@/lib/licensing/rules";
import { countryInfo, GENERIC_NOTE, nationOf } from "@/lib/licensing/countries";
import { readiness, readyCount } from "@/lib/licensing/readiness";
import LicenceForm from "./licence-form";
import ApplyGuide from "@/components/licensing/ApplyGuide";
import { primaryApplyType } from "@/lib/licensing/apply";
import AreaCard from "@/components/licensing/AreaCard";
import type { Notice } from "@/lib/licensing/upcoming";
import LicenceTimeline from "@/components/licensing/LicenceTimeline";
import SectionTabs from "@/components/licensing/SectionTabs";
import LandlordRegisterCard from "@/components/licensing/LandlordRegisterCard";
import EpcCard from "@/components/licensing/EpcCard";
import LicenceNeeds from "@/components/licensing/LicenceNeeds";
import { schemeSignals, stakesNote, type SchemeCounts } from "@/lib/licensing/advanced";

const day = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);
const money = (n: number) => `£${n.toLocaleString("en-GB")}`;

export default function LicensingSection({ p, docs, hasFloorPlan, canEdit, reports, notices }: { p: any; notices?: Notice[]; reports?: SchemeCounts | null; docs: { type: string; expiryDate: Date | null }[]; hasFloorPlan: boolean; canEdit: boolean }) {
  const { reqs, status } = assess(p);
  const view = statusView(status.status, status.daysLeft);
  const note = occupancyNote(p.occupants, p.licenceMaxOccupants);
  const nation = nationOf(p.country);
  const ci = nation === "other" ? countryInfo(p.country) : null;
  const items = readiness(docs, hasFloorPlan);
  const stakes = stakesNote(nation, status.status);
  const signals = schemeSignals(reports);
  const applyType = primaryApplyType(reqs, nation);
  let snap: any = null;
  try { snap = p.lookupData ? JSON.parse(p.lookupData) : null; } catch { snap = null; }
  return (
    <section id="licensing" className="mt-8 scroll-mt-6" data-testid="licensing-section">
      <h2 className="font-display font-600 text-lg text-ink">Licensing</h2>
      <div className={`mt-3 rounded-xl border p-5 ${TONE_CLASSES[view.tone]}`} data-testid="licence-status" data-status={status.status}>
        <p className="text-xs uppercase tracking-wide opacity-80">{p.licenceType ? LICENCE_LABELS[p.licenceType as LicenceType] ?? p.licenceType : "Licence"} · {view.label}</p>
        <p className="text-base font-medium mt-1">{view.headline}</p>
        <p className="text-sm mt-1 opacity-90">{view.next}</p>
        {note && <p className="text-sm mt-2" data-testid="occupancy-note">{note}</p>}
        {p.licenceApplicationRef && status.status === "applied" && <p className="text-xs mt-2 opacity-80">Council reference {p.licenceApplicationRef}</p>}
        {stakes && <p className="text-xs mt-3 opacity-90" data-testid="stakes">{stakes}</p>}
        {p.licenceNumber && <p className="text-xs mt-2 opacity-80">No. {p.licenceNumber}{p.licenceExpiry ? ` · ends ${p.licenceExpiry.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}` : ""}{p.licenceSource === "register" ? " · read from the council's register" : p.licenceSource === "document" ? " · from your uploaded certificate" : ""}</p>}
      </div>

      {p.licenceExpiry && <div className="mt-4"><LicenceTimeline start={p.licenceStart} end={p.licenceExpiry} /></div>}

      <SectionTabs tabs={[
        { key: "licence", label: "Licence", content: (<>
      <div className="mt-4 bg-white border border-line rounded-xl p-5">
        <div className="flex items-start gap-3 flex-wrap">
          <div className="flex-1 min-w-0">
            <h3 className="font-display font-600 text-ink text-sm">Which licence could apply here</h3>
            <p className="text-xs text-slate mt-0.5">{p.localAuthority ? `Council: ${p.localAuthority}. ` : ""}This is guidance from the details you give. The council has the final say.</p>
          </div>
          {canEdit && <form action={refreshLookup}><input type="hidden" name="propertyId" value={p.id} /><button className="text-sm text-signal hover:underline" data-testid="refresh-lookup">Look up this address again</button></form>}
        </div>
        <div className="mt-3" data-testid="requirements">
          <LicenceNeeds needs={reqs.map((r) => ({ label: LICENCE_LABELS[r.type as LicenceType] ?? r.type, level: r.level, reason: r.reason }))} />
        </div>
        {signals.map((t, i) => <p key={i} className="mt-3 text-sm text-sky-900 bg-sky-50 border border-sky-200 rounded-lg px-3 py-2" data-testid="scheme-signal">{t}</p>)}
        {ci && <p className="mt-3 text-sm text-slate" data-testid="country-note"><span className="font-medium text-ink">{ci.name}:</span> {ci.note}</p>}
        {nation === "other" && !ci && <p className="mt-3 text-sm text-slate">{GENERIC_NOTE}</p>}
        <p className="mt-3 text-xs text-slate">Not sure which council or scheme? <a className="text-signal hover:underline" href="https://www.gov.uk/find-local-council" target="_blank" rel="noreferrer">Find the council</a>.</p>
      </div>

      <details className="mt-4 bg-white border border-line rounded-xl p-5" open={status.status === "missing" || status.status === "applied" || (!p.licenceType && !p.occupants)}>
        <summary className="cursor-pointer text-sm font-medium text-ink">{canEdit ? "Update licensing details" : "Licensing details"}</summary>
        <div className="mt-4"><LicenceForm propertyId={p.id} canEdit={canEdit} v={{ country: p.country, occupants: p.occupants, households: p.households, sharedFacilities: p.sharedFacilities, storeys: p.storeys, convertedBuilding: p.convertedBuilding, councilAdditionalScheme: p.councilAdditionalScheme, councilSelectiveScheme: p.councilSelectiveScheme, licenceType: p.licenceType, licenceNumber: p.licenceNumber, licenceAuthority: p.licenceAuthority, licenceStart: day(p.licenceStart), licenceExpiry: day(p.licenceExpiry), licenceMaxOccupants: p.licenceMaxOccupants, licenceConditions: p.licenceConditions, licenceApplicationDate: day(p.licenceApplicationDate), licenceApplicationRef: p.licenceApplicationRef }} /></div>
      </details>
        </>) },
        ...(applyType && status.status !== "valid" && status.status !== "not_required" ? [{ key: "apply", label: "How to apply", hint: `${readyCount(items)}/${items.length} ready`, content: (<>
      <div className="mt-4"><ApplyGuide council={p.localAuthority} code={p.localAuthorityCode} type={applyType} label={LICENCE_LABELS[applyType as LicenceType] ?? applyType} nation={nation} /></div>

      <details className="mt-4 bg-white border border-line rounded-xl p-5">
        <summary className="cursor-pointer text-sm font-medium text-ink">Ready to apply or renew? {readyCount(items)} of {items.length} in place</summary>
        <ul className="mt-3 space-y-2" data-testid="readiness">
          {items.map((i) => <li key={i.key} className="text-sm flex gap-2"><span aria-hidden className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${i.state === "ok" ? "bg-verified" : i.state === "expiring" ? "bg-amber-400" : "bg-slate/40"}`} /><span><span className="text-ink">{i.label}</span> <span className="text-slate">· {i.note}</span></span></li>)}
        </ul>
        <p className="mt-3 text-xs text-slate"><Link href="/dashboard/compliance" className="text-signal hover:underline">Open Compliance</Link> to add documents.</p>
      </details>

        </>) }] : []),
        { key: "register", label: nation === "england" ? "Landlord register" : "Register and tax", content: (<>
      <LandlordRegisterCard p={p} nation={nation} region={snap?.area?.region ?? null} canEdit={canEdit} />

        </>) },
        ...((snap?.area || snap?.epc || snap?.sales?.length || (notices && notices.length > 0)) ? [{ key: "area", label: "Area and energy", content: (<>
      {(snap?.area || (notices && notices.length > 0)) && <div className="mt-4"><AreaCard area={snap?.area} notices={notices} council={p.localAuthority} /></div>}

      {(snap?.epc || snap?.sales?.length) && (
        <div className="mt-4 space-y-3" data-testid="lookup-facts">
          {snap.epc && <EpcCard epc={snap.epc} />}
          {snap.sales?.[0] && (
            <div className="rounded-xl border border-line bg-white p-4 sm:p-5 text-sm">
              <p className="text-xs text-slate">Last sold</p>
              <p className="text-ink font-medium mt-0.5">{money(snap.sales[0].price)} <span className="text-slate font-normal">in {String(snap.sales[0].date).slice(0, 4)}</span></p>
            </div>
          )}
          <p className="text-xs text-slate">From public records ({(snap.sources ?? []).filter((s: any) => s.ok).map((s: any) => s.name).join(", ") || "none answered"}). Contains HM Land Registry data © Crown copyright and database right, licensed under the Open Government Licence v3.0.{p.lookupAt ? ` Looked up ${p.lookupAt.toLocaleDateString("en-GB")}.` : ""}</p>
        </div>
      )}

        </>) }] : []),
      ]} />
    </section>
  );
}
