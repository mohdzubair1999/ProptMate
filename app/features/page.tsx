import type { Metadata } from "next";
import Link from "next/link";
import SiteNav from "@/components/site/SiteNav";
import SiteFooter from "@/components/site/SiteFooter";
import FeatureGrid from "@/components/site/FeatureGrid";
import { FEATURE_GROUPS, FEATURE_COUNT } from "@/lib/siteContent";

export const metadata: Metadata = {
  title: "Features — ProptMate",
  description: "Every ProptMate feature: inspections, licensing lookup, deposits and disputes, portfolio tools, languages and currencies, and security.",
};

export default function FeaturesPage() {
  return (
    <div className="min-h-screen bg-paper">
      <SiteNav />
      <main>
        <section className="max-w-7xl mx-auto px-6 sm:px-10 pt-20 pb-12">
          <p className="text-sm font-medium tracking-wide text-signal uppercase">Features</p>
          <h1 className="font-display font-700 text-4xl sm:text-6xl text-ink mt-2 max-w-4xl leading-[1.05]">Everything in ProptMate, in one place.</h1>
          <p className="text-lg text-slate mt-5 max-w-2xl">{FEATURE_COUNT} features across {FEATURE_GROUPS.length} areas. Each is built to be calm to use: plain words, one next step, nothing shouting at you.</p>
          <nav className="mt-8 flex flex-wrap gap-2" aria-label="Jump to">
            {FEATURE_GROUPS.map((g) => <a key={g.id} href={`#${g.id}`} className="text-sm px-4 py-2 rounded-full border border-line bg-white text-slate hover:text-ink hover:border-ink transition-colors">{g.eyebrow}</a>)}
          </nav>
        </section>
        {FEATURE_GROUPS.map((g, i) => (
          <section key={g.id} id={g.id} className={`scroll-mt-20 ${i % 2 === 0 ? "bg-white border-y border-line" : ""}`}>
            <div className="max-w-7xl mx-auto px-6 sm:px-10 py-16">
              <p className="text-sm font-medium tracking-wide text-signal uppercase">{g.eyebrow}</p>
              <h2 className="font-display font-700 text-3xl text-ink mt-2 max-w-3xl">{g.title}</h2>
              <p className="text-slate mt-3 max-w-2xl text-lg">{g.intro}</p>
              <div className="mt-8"><FeatureGrid group={g} /></div>
            </div>
          </section>
        ))}
        <section className="max-w-7xl mx-auto px-6 sm:px-10 py-20 text-center">
          <h2 className="font-display font-700 text-3xl text-ink">Try it on a real property.</h2>
          <div className="mt-6 flex justify-center gap-3 flex-wrap">
            <Link href="/signup" className="bg-signal text-white px-8 py-4 rounded-full font-medium hover:opacity-90 transition-opacity">Start your free trial</Link>
            <Link href="/pricing" className="border border-line bg-white text-ink px-8 py-4 rounded-full font-medium hover:border-ink transition-colors">See pricing</Link>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
