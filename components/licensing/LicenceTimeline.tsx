import { timelineView } from "@/lib/licensing/timeline";

const BAR = { calm: "bg-verified", notice: "bg-amber-400", attention: "bg-rose-500" } as const;
// The licence as a simple bar from its start to its end, with a marker for today.
export default function LicenceTimeline({ start, end }: { start: Date | null; end: Date | null }) {
  const t = timelineView(start, end);
  if (!t) return null;
  const fmt = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  return (
    <div className="rounded-xl border border-line bg-white p-4 sm:p-5" data-testid="licence-timeline" role="img" aria-label={`Licence timeline: ${t.label}`}>
      <div className="flex items-baseline justify-between gap-3 flex-wrap">
        <p className="text-sm font-medium text-ink">Licence timeline</p>
        <p className="text-sm text-slate" data-testid="timeline-label">{t.label}</p>
      </div>
      <div className="relative mt-3 h-2.5 rounded-full bg-line">
        <div className={`absolute inset-y-0 left-0 rounded-full ${BAR[t.tone]}`} style={{ width: `${t.pct}%` }} />
        <div className="absolute -top-1 w-1 h-4.5 rounded bg-ink" style={{ left: `calc(${t.pct}% - 2px)`, height: "1.125rem" }} aria-hidden />
      </div>
      <div className="mt-2 flex justify-between text-xs text-slate"><span>{start ? fmt(start) : "Started"}</span><span>Ends {fmt(end!)}</span></div>
    </div>
  );
}
