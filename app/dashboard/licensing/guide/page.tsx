import Link from "next/link";
import { getSession } from "@/lib/session";
import LicensingTabs from "@/components/licensing/LicensingTabs";
import { GUIDE, GLOSSARY, GUIDE_CHECKED, NATION_LABELS, sectionsFor, type Nation } from "@/lib/licensing/guide";

export const metadata = { title: "Licensing guide" };

const NATIONS: Nation[] = ["england", "wales", "scotland", "ni"];
// A plain-English hub: what each licence is, who needs one, what happens if it is missing, and a short glossary. Pick a nation to see only what applies there.
export default async function GuidePage({ searchParams }: { searchParams: Promise<{ nation?: string }> }) {
  const q = (await searchParams).nation ?? "";
  const nation = (NATIONS as string[]).includes(q) ? (q as Nation) : null;
  const sections = sectionsFor(nation);
  const role = ((await getSession())?.user as any)?.role;
  return (
    <main className="max-w-3xl mx-auto" data-testid="licensing-guide">
      <h1 className="font-display font-700 text-3xl text-ink">Compliance</h1>
      <p className="text-slate mt-1">Plain English, no jargon. Rules checked in {GUIDE_CHECKED}. This is guidance, not legal advice, and your council has the final say.</p>

      <h2 className="sr-only">Licensing guide</h2>
      <LicensingTabs active="guide" canManage={role === "ADMIN" || role === "MANAGER"} />

      <nav className="flex gap-2 flex-wrap mt-5" aria-label="Choose where the property is">
        <Link href="/dashboard/licensing/guide" className={`text-sm px-3.5 py-1.5 rounded-full border ${!nation ? "bg-ink text-white border-ink" : "border-line text-slate hover:text-ink hover:border-ink"}`}>Everything</Link>
        {NATIONS.map((n) => <Link key={n} href={`/dashboard/licensing/guide?nation=${n}`} className={`text-sm px-3.5 py-1.5 rounded-full border ${nation === n ? "bg-ink text-white border-ink" : "border-line text-slate hover:text-ink hover:border-ink"}`} data-testid={`guide-nation-${n}`}>{NATION_LABELS[n]}</Link>)}
      </nav>

      <div className="mt-6 bg-white border border-line rounded-2xl p-5" data-testid="guide-contents">
        <p className="text-sm font-medium text-ink">On this page</p>
        <ul className="mt-2 grid sm:grid-cols-2 gap-x-6 gap-y-1 text-sm">
          {sections.map((s) => <li key={s.id}><a href={`#${s.id}`} className="text-signal hover:underline">{s.title}</a></li>)}
          <li><a href="#glossary" className="text-signal hover:underline">Words explained</a></li>
        </ul>
      </div>

      <div className="mt-6 space-y-4">
        {sections.map((s) => (
          <section key={s.id} id={s.id} className="bg-white border border-line rounded-2xl p-5 sm:p-6 scroll-mt-24" data-testid={`guide-${s.id}`}>
            <h2 className="font-display font-600 text-xl text-ink">{s.title}</h2>
            <p className="text-ink mt-1">{s.lead}</p>
            <ul className="mt-3 space-y-2 text-sm text-slate list-disc pl-5">{s.points.map((p, i) => <li key={i}>{p}</li>)}</ul>
            {s.link && <p className="mt-3 text-sm"><a href={s.link.href} target="_blank" rel="noopener noreferrer" className="text-signal hover:underline">{s.link.label} ↗</a></p>}
          </section>
        ))}
      </div>

      <section id="glossary" className="mt-6 bg-white border border-line rounded-2xl p-5 sm:p-6 scroll-mt-24" data-testid="guide-glossary">
        <h2 className="font-display font-600 text-xl text-ink">Words explained</h2>
        <dl className="mt-3 divide-y divide-line">
          {GLOSSARY.map((g) => <div key={g.term} className="py-2.5"><dt className="text-sm font-medium text-ink">{g.term}</dt><dd className="text-sm text-slate mt-0.5">{g.plain}</dd></div>)}
        </dl>
      </section>
      <p className="text-xs text-slate mt-6">Sources: GOV.UK, mygov.scot and councils' own pages. Penalties and fees can change and councils set their own schemes, so confirm anything important with the council.</p>
    </main>
  );
}
