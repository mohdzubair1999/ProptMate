import Link from "next/link";
import { getSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { assess } from "@/lib/licensing/assess";
import { statusView, TONE_CLASSES } from "@/lib/licensing/calm";
import LicensingTabs from "@/components/licensing/LicensingTabs";
import QuickCheckPanel from "./quick-check";
import { hiddenHmoHint } from "@/lib/licensing/portfolio";
import { isSleepingRoom } from "@/lib/licensing/roomSizes";
import { LICENCE_LABELS, type LicenceType } from "@/lib/licensing/rules";
import { renewalMonths } from "@/lib/licensing/advanced";
import LookupAllButton from "@/components/licensing/LookupAllButton";
import { registerStatus } from "@/lib/licensing/landlordRegister";
import { nationOf } from "@/lib/licensing/countries";
import { rowFacts, BAND_STYLE } from "@/lib/licensing/rowFacts";
import { groupByCouncil } from "@/lib/licensing/groups";
import { noticesFor, norm, type Plan } from "@/lib/licensing/upcoming";


// The address look-ups call several public services, so give the server actions on this page up to a minute (the default is far shorter).
export const maxDuration = 60;

export const metadata = { title: "Licensing" };

const FILTERS = [
  { key: "all", label: "All" },
  { key: "attention", label: "Needs a look" },
  { key: "valid", label: "In order" },
  { key: "none", label: "None needed" },
  { key: "unknown", label: "Worth checking" },
] as const;

// Every property's licence on one page: what is needed, what is held, and what is coming up. Calm by design: counts first, then the list.
export default async function LicensingPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const session = await getSession();
  const u = session?.user as any;
  const companyId = (u?.companyId as string | null) ?? null;
  const show = (await searchParams).show ?? "all";
  const rows = companyId
    ? await prisma.property.findMany({
        where: { companyId, archivedAt: null },
        select: { prsRegisteredAt: true, councilTaxBand: true, id: true, address: true, type: true, bedrooms: true, country: true, localAuthority: true, localAuthorityCode: true, occupants: true, households: true, sharedFacilities: true, storeys: true, convertedBuilding: true, councilAdditionalScheme: true, councilSelectiveScheme: true, licenceType: true, licenceNumber: true, licenceStart: true, licenceExpiry: true, licenceApplicationDate: true, lookupData: true },
        orderBy: { address: "asc" },
        take: 1000,
      })
    : [];
  // bedrooms drawn on each property's floor plan, counted by room name only (no drawings are loaded here)
  const planRooms = companyId && rows.length
    ? await prisma.floorPlanRoom.findMany({ where: { level: { floorPlan: { property: { companyId, archivedAt: null } } } }, select: { name: true, level: { select: { floorPlan: { select: { propertyId: true } } } } }, take: 20000 })
    : [];
  const planBeds = new Map<string, number>();
  for (const r of planRooms) if (isSleepingRoom(r.name)) planBeds.set(r.level.floorPlan.propertyId, (planBeds.get(r.level.floorPlan.propertyId) ?? 0) + 1);
  const hints = rows.map((p) => ({ p, hint: hiddenHmoHint({ type: p.type, bedrooms: p.bedrooms, planBedrooms: planBeds.get(p.id) ?? 0, occupants: p.occupants, licenceType: p.licenceType, country: p.country }) })).filter((x) => x.hint).slice(0, 12);
  const all = rows.map((p) => { const a = assess(p); return { p, a, view: statusView(a.status.status, a.status.daysLeft) }; });
  const group = (s: string) => (["expired", "expiring", "missing"].includes(s) ? "attention" : s === "valid" ? "valid" : s === "not_required" ? "none" : "unknown");
  const counts = { all: all.length, attention: 0, valid: 0, none: 0, unknown: 0 } as Record<string, number>;
  for (const x of all) counts[group(x.a.status.status)]++;
  const order = (s: string) => ({ expired: 0, missing: 1, expiring: 2, applied: 3, unknown: 3, valid: 4, not_required: 5 } as Record<string, number>)[s] ?? 6;
  const list = all.filter((x) => show === "all" || group(x.a.status.status) === show).sort((a, b) => order(a.a.status.status) - order(b.a.status.status) || (a.a.status.daysLeft ?? 99999) - (b.a.status.daysLeft ?? 99999));
  const groups = groupByCouncil(list, (x) => x.p.localAuthority, (x) => group(x.a.status.status) === "attention");
  const months = renewalMonths(rows.map((p) => ({ id: p.id, address: p.address, expiry: p.licenceExpiry })));
  // schemes noted under Settings, Licensing schemes, with how many of the company's properties sit in each council (the ward is not checked here)
  const plans = companyId ? await prisma.councilLicencePlan.findMany({ where: { companyId }, orderBy: { startDate: "asc" }, take: 100 }).catch(() => []) : [];
  const schemeRows = plans
    .map((pl) => {
      const inCouncil = rows.filter((p) => (pl.councilCode && p.localAuthorityCode === pl.councilCode) || (!!norm(pl.councilName) && norm(pl.councilName) === norm(p.localAuthority))).length;
      const notice = noticesFor([{ ...(pl as unknown as Plan), wards: "" }], { councilCode: pl.councilCode, council: pl.councilName, ward: null })[0];
      return { pl, inCouncil, notice };
    })
    .filter((x) => x.notice);
  const canRegisters = u?.role === "ADMIN" || u?.role === "MANAGER";
  return (
    <main className="max-w-6xl mx-auto" data-testid="licensing-page">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="font-display font-700 text-3xl text-ink">Compliance</h1>
          <p className="text-slate mt-1 max-w-2xl">Which properties need a licence, which you hold, and what is coming up. This is guidance: the council has the final say.</p>
        </div>
        <Link href="/dashboard/properties/new" className="bg-signal text-white px-4 py-2 rounded-full text-sm font-medium hover:opacity-90 transition-opacity">Look up an address</Link>
      </div>
      <LicensingTabs active="overview" canManage={canRegisters} />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-6" data-testid="status-tiles">
        {[["attention", "Need a look", "text-amber-800"], ["valid", "In order", "text-verified"], ["none", "None needed", "text-ink"], ["unknown", "Worth checking", "text-slate"]].map(([k, label, c]) => (
          <Link key={k} href={`/dashboard/licensing?show=${k}`} className="bg-white border border-line rounded-xl px-4 py-3 hover:border-ink transition-colors">
            <p className="text-sm text-slate">{label}</p>
            <p className={`font-display font-700 text-2xl mt-0.5 ${counts[k] ? c : "text-slate/60"}`}>{counts[k]}</p>
          </Link>
        ))}
      </div>
      <LookupAllButton failed={rows.filter((p) => rowFacts(p.lookupData).miss).length} missing={rows.filter((p) => !rowFacts(p.lookupData).checked || !/"area":/.test(p.lookupData ?? "")).length} />
      <details className="mt-4 bg-white border border-line rounded-2xl group" data-testid="check-address-details">
        <summary className="cursor-pointer list-none flex items-center gap-3 px-5 py-3.5 text-sm font-medium text-ink select-none"><span className="text-slate text-xs transition-transform group-open:rotate-90" aria-hidden>▶</span>Check any address<span className="text-slate font-normal">: see which licence a property is likely to need</span></summary>
        <div className="px-5 pb-5"><QuickCheckPanel /></div>
      </details>
      {hints.length > 0 && (
        <section className="mt-8 bg-sky-50 border border-sky-200 rounded-2xl p-6" data-testid="hidden-hmo">
          <h2 className="font-display font-600 text-lg text-sky-950">Worth a closer look</h2>
          <p className="text-sm text-sky-900/80 mt-1">These properties may need a licence you have not recorded. Nothing is wrong yet: it is just worth confirming.</p>
          <ul className="mt-3 divide-y divide-sky-200">
            {hints.map(({ p, hint }) => (
              <li key={p.id}><Link href={`/dashboard/properties/${p.id}#licensing`} className="block py-2.5 hover:underline"><span className="text-ink font-medium">{p.address}</span><span className="block text-sm text-sky-900/80">{hint}</span></Link></li>
            ))}
          </ul>
        </section>
      )}
      {months.length > 0 && (
        <section className="mt-8 bg-white border border-line rounded-2xl p-6" data-testid="renewal-calendar">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div>
              <h2 className="font-display font-600 text-lg text-ink">Coming up: the next 12 months</h2>
              <p className="text-sm text-slate mt-1">When each licence ends, so a renewal is never a surprise.</p>
            </div>
            <a href="/api/licensing/renewals" className="text-sm text-signal hover:underline" data-testid="renewals-ics">Add to my calendar</a>
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {months.map((m) => (
              <div key={m.key} className={`rounded-xl border p-4 ${m.key === "ended" ? "bg-rose-50 border-rose-200" : "border-line"}`}>
                <p className="text-sm font-medium text-ink">{m.label} <span className="text-slate font-normal">· {m.items.length}</span></p>
                <ul className="mt-2 space-y-1">
                  {m.items.slice(0, 6).map((i) => <li key={i.id} className="text-sm"><Link href={`/dashboard/properties/${i.id}#licensing`} className="text-ink hover:underline">{i.address}</Link> <span className="text-slate">· {i.date.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</span></li>)}
                  {m.items.length > 6 && <li className="text-xs text-slate">and {m.items.length - 6} more</li>}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}
      {schemeRows.length > 0 && (
        <section className="mt-8 bg-white border border-line rounded-2xl p-6" data-testid="scheme-overview">
          <h2 className="font-display font-600 text-lg text-ink">Schemes to keep an eye on</h2>
          <p className="text-sm text-slate mt-1">Licensing schemes you have noted. A ward scheme only covers some addresses, so open a property to see whether it is inside.</p>
          <ul className="mt-3 divide-y divide-line">
            {schemeRows.map(({ pl, inCouncil, notice }) => (
              <li key={pl.id} className="py-3 flex items-start gap-3 flex-wrap">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-ink">{pl.councilName}{pl.wards ? ` · ${pl.wards}` : " · whole council"}</p>
                  <p className="text-sm text-slate mt-0.5">{notice!.text}</p>
                </div>
                <span className={`text-xs px-2.5 py-1 rounded-full border shrink-0 ${notice!.phase === "coming" ? "bg-sky-50 border-sky-200 text-sky-900" : notice!.phase === "ending" ? "bg-amber-50 border-amber-200 text-amber-900" : "bg-paper border-line text-slate"}`}>{inCouncil} of your propert{inCouncil === 1 ? "y" : "ies"} in this council</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <nav className="flex gap-2 flex-wrap mt-8" aria-label="Filter">
        {FILTERS.map((f) => (
          <Link key={f.key} href={f.key === "all" ? "/dashboard/licensing" : `/dashboard/licensing?show=${f.key}`} className={`text-sm px-3.5 py-1.5 rounded-full border transition-colors ${show === f.key || (f.key === "all" && !FILTERS.some((x) => x.key === show)) ? "bg-ink text-white border-ink" : "border-line text-slate hover:text-ink hover:border-ink"}`}>{f.label} <span className="opacity-70">{counts[f.key]}</span></Link>
        ))}
      </nav>
      <div className="mt-4 space-y-4" data-testid="licensing-list">
        {list.length === 0 && <p className="p-6 text-sm text-slate bg-white border border-line rounded-2xl">{all.length === 0 ? "No properties yet. Add one by address and its licence needs appear here." : "Nothing in this group."}</p>}
        {groups.map((g) => (
          <details key={g.key || "none"} open={g.attention > 0 || groups.length <= 3} className="bg-white border border-line rounded-2xl overflow-hidden group" data-testid="licensing-group">
            <summary className="flex items-center gap-3 px-5 py-3.5 cursor-pointer list-none hover:bg-paper select-none">
              <span className="text-slate text-xs transition-transform group-open:rotate-90" aria-hidden>▶</span>
              <span className="font-display font-600 text-ink flex-1 min-w-0 truncate">{g.name}</span>
              {g.attention > 0 && <span className="text-xs px-2.5 py-1 rounded-full border bg-amber-50 border-amber-200 text-amber-900 shrink-0" data-testid="group-attention">{g.attention} need{g.attention === 1 ? "s" : ""} a look</span>}
              <span className="text-xs text-slate shrink-0">{g.items.length} propert{g.items.length === 1 ? "y" : "ies"}</span>
            </summary>
            <div className="divide-y divide-line border-t border-line">
        {g.items.map(({ p, a, view }) => {
          const facts = rowFacts(p.lookupData);
          const need = a.reqs.filter((r) => r.level === "required").map((r) => LICENCE_LABELS[r.type as LicenceType] ?? r.type);
          const place = [p.localAuthority, facts.ward ? `${facts.ward} ward` : null, facts.floorArea ? `${facts.floorArea} m²` : null].filter(Boolean).join(" · ");
          const why = facts.miss === "no_postcode" ? "Add a postcode so the council can be found" : facts.miss === "not_found" ? "Address not found. Check the postcode, then try again" : !facts.checked ? "Not looked up yet" : null;
          const licenceLine = p.licenceType
            ? `${LICENCE_LABELS[p.licenceType as LicenceType] ?? p.licenceType}${p.licenceNumber ? ` · No. ${p.licenceNumber}` : ""}${p.licenceExpiry ? ` · ends ${p.licenceExpiry.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}` : ""}`
            : need.length ? `Likely needs ${need[0]}${need.length > 1 ? ` and ${need.length - 1} more` : ""}` : "No licence recorded";
          const reg = nationOf(p.country) === "england" && (facts.region || p.prsRegisteredAt) ? registerStatus({ nation: "england", region: facts.region, registeredAt: p.prsRegisteredAt }) : null;
          const chip = "text-[11px] px-2 py-0.5 rounded-full border";
          return (
            <Link key={p.id} href={`/dashboard/properties/${p.id}#licensing`} className="flex items-start gap-4 px-5 py-4 hover:bg-paper transition-colors" data-testid="licensing-row">
              <div className="min-w-0 flex-1">
                <p className="text-ink font-medium truncate">{p.address}</p>
                {place ? <p className="text-sm text-slate mt-0.5 truncate">{place}</p> : null}
                {why ? <p className="text-sm text-slate/80 mt-0.5" data-testid="row-no-epc">{why}</p> : null}
                <p className="text-sm text-slate mt-0.5 truncate" data-testid="row-licence">{licenceLine}</p>
                {(facts.band || p.councilTaxBand || reg) && (
                  <p className="mt-2 flex items-center gap-1.5 flex-wrap" data-testid="row-facts">
                    {facts.band && <span className={`${chip} ${BAND_STYLE[facts.band]}`} data-testid="row-epc">EPC {facts.band}{facts.epcEnds ? (facts.epcExpired ? " · ended" : ` · to ${facts.epcEnds.toLocaleDateString("en-GB", { month: "short", year: "numeric" })}`) : ""}</span>}
                    {p.councilTaxBand && <span className={`${chip} border-line bg-white text-slate`} data-testid="row-tax">Council tax {p.councilTaxBand}</span>}
                    {reg && <span className={`${chip} ${reg.tone === "good" ? "bg-emerald-50 border-emerald-200 text-emerald-900" : reg.tone === "attention" ? "bg-amber-50 border-amber-200 text-amber-900" : "bg-white border-line text-slate"}`} data-testid="row-register">Landlord register · {reg.label}</span>}
                  </p>
                )}
              </div>
              <span className={`text-xs px-3 py-1.5 rounded-full border shrink-0 ${TONE_CLASSES[view.tone]}`}>{view.label}</span>
            </Link>
          );
        })}
            </div>
          </details>
        ))}
      </div>
    </main>
  );
}
