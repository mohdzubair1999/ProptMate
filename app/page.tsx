import type { Metadata } from "next";
import Link from "next/link";
import JsonLd from "@/components/site/JsonLd";
import SiteNav from "@/components/site/SiteNav";
import SiteFooter from "@/components/site/SiteFooter";
import FeatureGrid from "@/components/site/FeatureGrid";
import { FEATURE_GROUPS, FEATURE_COUNT } from "@/lib/siteContent";
import { UI_LANGUAGES } from "@/lib/uiText";
import { CURRENCIES } from "@/lib/currency";

export const metadata: Metadata = {
  title: "ProptMate — property inspections, licensing and reports for letting agents",
  description: "Type an address to see the council, the licence it needs and its energy rating. Walk the property, and send a branded inspection report before you leave. Across the UK and Europe.",
  alternates: { canonical: "/" },
};

const SITE = "https://proptmate.zkmholdingslimited.com";
const LD = [
  { "@context": "https://schema.org", "@type": "Organization", name: "ZKM Holdings Limited", url: "https://zkmholdingslimited.com", logo: `${SITE}/icon-512.png` },
  { "@context": "https://schema.org", "@type": "WebSite", name: "ProptMate", url: SITE },
  { "@context": "https://schema.org", "@type": "SoftwareApplication", name: "ProptMate", url: SITE, applicationCategory: "BusinessApplication", operatingSystem: "Web, iOS, Android", description: "Property inspections, licensing checks and branded reports for letting agents and property managers.", publisher: { "@type": "Organization", name: "ZKM Holdings Limited" } },
];

const steps = [
  { n: "01", label: "Add the address", detail: "Type it in. The council, the licence the property needs, its energy rating and sold prices fill in for you." },
  { n: "02", label: "Walk the property", detail: "Room by room, by voice or by hand, on any device, online or off. Photos, condition and notes in seconds." },
  { n: "03", label: "Send the report", detail: "A branded, dated PDF is ready before you are back at the car, and every licence date is already tracked." },
];

export default function Home() {
  const stats = [
    { v: String(FEATURE_COUNT), l: "features, one calm app" },
    { v: String(UI_LANGUAGES.length), l: "languages, menus to reports" },
    { v: String(CURRENCIES.length), l: "currencies for prices and deposits" },
    { v: "4", l: "UK nations' licensing rules" },
  ];
  return (
    <div className="min-h-screen bg-paper">
      <JsonLd data={LD} />
      <SiteNav />
      <main>
        <section className="relative overflow-hidden">
          <div className="absolute -top-32 left-1/2 -translate-x-1/2 w-[900px] h-[700px] rounded-full opacity-30 blur-3xl pointer-events-none" style={{ background: "radial-gradient(circle, #D96B44 0%, transparent 70%)" }} />
          <div className="relative max-w-7xl mx-auto px-6 sm:px-10 pt-20 pb-20 grid lg:grid-cols-[1.1fr_0.9fr] gap-14 items-center">
            <div>
              <span className="inline-block text-xs font-medium tracking-wide text-signal bg-signal/10 rounded-full px-3.5 py-1.5 mb-6">For letting agents, landlords, inventory clerks and councils</span>
              <h1 className="font-display font-700 text-5xl sm:text-6xl lg:text-7xl leading-[1.02] text-ink">Inspect, license and look after property. Calmly.</h1>
              <p className="mt-7 text-lg sm:text-xl text-slate max-w-xl leading-relaxed">Type an address and see what licence it needs and whether yours is valid. Walk the property and ship a branded report before you leave the driveway. Across the UK and Europe, in your language.</p>
              <div className="mt-9 flex flex-wrap items-center gap-3">
                <Link href="/signup" className="bg-signal text-white px-8 py-4 rounded-full font-medium text-base hover:opacity-90 transition-opacity shadow-sm">Start your free trial</Link>
                <Link href="/features" className="border border-line bg-white text-ink px-8 py-4 rounded-full font-medium text-base hover:border-ink transition-colors">See every feature</Link>
              </div>
            </div>
            {/* a picture of the licence card, drawn in the page */}
            <div className="relative" aria-hidden="true">
              <div className="bg-white border border-line rounded-3xl shadow-xl p-7 max-w-md mx-auto lg:ml-auto">
                <p className="text-xs uppercase tracking-wide text-slate">Example · 12 Baker Street, London NW1</p>
                <p className="font-display font-600 text-xl text-ink mt-1">Camden · England</p>
                <div className="mt-5 rounded-2xl border border-verified/20 bg-verified/10 p-4 text-verified">
                  <p className="text-xs uppercase tracking-wide">Mandatory HMO licence · In order</p>
                  <p className="font-medium mt-1">Licence is valid for another 412 days.</p>
                  <p className="text-sm mt-1">Nothing to do. We will remind you well before it ends.</p>
                </div>
                <div className="mt-4 grid grid-cols-3 gap-3 text-center">
                  {[["EPC", "C"], ["Floor area", "84 m²"], ["People", "5"]].map(([k, v]) => (
                    <div key={k} className="rounded-xl bg-paper p-3"><p className="text-[11px] text-slate">{k}</p><p className="font-display font-700 text-lg text-ink">{v}</p></div>
                  ))}
                </div>
                <div className="mt-4 flex items-center gap-2 text-xs text-slate"><span className="w-2 h-2 rounded-full bg-verified" />Council register checked · energy certificate found</div>
              </div>
            </div>
          </div>
        </section>

        <section className="border-y border-line bg-white">
          <div className="max-w-7xl mx-auto px-6 sm:px-10 py-10 grid grid-cols-2 lg:grid-cols-4 gap-8">
            {stats.map((s) => (
              <div key={s.l}><p className="font-display font-700 text-4xl text-ink">{s.v}</p><p className="text-sm text-slate mt-1">{s.l}</p></div>
            ))}
          </div>
        </section>

        <section className="max-w-7xl mx-auto px-6 sm:px-10 py-24">
          <h2 className="font-display font-700 text-3xl sm:text-4xl text-ink max-w-2xl">Three steps from address to finished report.</h2>
          <div className="mt-10 grid md:grid-cols-3 gap-px bg-line rounded-3xl overflow-hidden shadow-sm">
            {steps.map((s) => (
              <div key={s.n} className="bg-white p-8 sm:p-10">
                <span className="font-display text-signal text-sm tracking-widest">{s.n}</span>
                <h3 className="font-display font-600 text-xl text-ink mt-4">{s.label}</h3>
                <p className="text-slate mt-3 leading-relaxed">{s.detail}</p>
              </div>
            ))}
          </div>
        </section>

        {FEATURE_GROUPS.slice(0, 3).map((g, i) => (
          <section key={g.id} id={g.id} className={`${i % 2 === 0 ? "bg-white border-y border-line" : ""}`}>
            <div className="max-w-7xl mx-auto px-6 sm:px-10 py-20">
              <p className="text-sm font-medium tracking-wide text-signal uppercase">{g.eyebrow}</p>
              <h2 className="font-display font-700 text-3xl sm:text-4xl text-ink mt-2 max-w-3xl">{g.title}</h2>
              <p className="text-slate mt-3 max-w-2xl text-lg">{g.intro}</p>
              <div className="mt-10"><FeatureGrid group={g} /></div>
            </div>
          </section>
        ))}

        <section className="max-w-7xl mx-auto px-6 sm:px-10 py-20">
          <div className="grid gap-4 md:grid-cols-3">
            {FEATURE_GROUPS.slice(3).map((g) => (
              <Link key={g.id} href={`/features#${g.id}`} className="bg-white border border-line rounded-3xl p-8 hover:border-ink/40 transition-colors block">
                <p className="text-sm font-medium tracking-wide text-signal uppercase">{g.eyebrow}</p>
                <h3 className="font-display font-700 text-xl text-ink mt-2">{g.title}</h3>
                <ul className="mt-4 space-y-1.5 text-sm text-slate">{g.items.slice(0, 4).map((f) => <li key={f.title}>· {f.title}</li>)}</ul>
                <p className="text-sm text-ink mt-5 font-medium">All {g.items.length} →</p>
              </Link>
            ))}
          </div>
        </section>

        <section className="max-w-7xl mx-auto px-6 sm:px-10 pb-24">
          <div className="bg-ink text-white rounded-3xl px-8 sm:px-16 py-16 text-center">
            <h2 className="font-display font-700 text-3xl sm:text-5xl max-w-3xl mx-auto leading-tight">Know where every property stands.</h2>
            <p className="text-white/70 mt-4 max-w-xl mx-auto text-lg">Free trial on every plan. Cancel any time before it ends and you will not be charged.</p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link href="/signup" className="bg-signal text-white px-8 py-4 rounded-full font-medium hover:opacity-90 transition-opacity">Start your free trial</Link>
              <Link href="/pricing" className="border border-white/30 text-white px-8 py-4 rounded-full font-medium hover:bg-white/10 transition-colors">See pricing</Link>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
