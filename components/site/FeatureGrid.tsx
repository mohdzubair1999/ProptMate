import type { FeatureGroup } from "@/lib/siteContent";

// One group of features as a roomy grid of cards.
export default function FeatureGrid({ group, compact = false }: { group: FeatureGroup; compact?: boolean }) {
  return (
    <div className={`grid gap-4 ${compact ? "sm:grid-cols-2" : "sm:grid-cols-2 lg:grid-cols-4"}`}>
      {group.items.map((f) => (
        <div key={f.title} className="bg-white border border-line rounded-2xl p-6 hover:border-ink/30 transition-colors">
          <span className="block w-8 h-1 rounded-full bg-signal/70" aria-hidden="true" />
          <h3 className="font-display font-600 text-ink mt-4 leading-snug">{f.title}</h3>
          <p className="text-sm text-slate mt-2 leading-relaxed">{f.detail}</p>
        </div>
      ))}
    </div>
  );
}
