import Link from "next/link";
import { GUIDE_ANCHOR } from "@/lib/licensing/guide";
import { licenceVerdict, NEED_STYLE, type NeedLevel } from "@/lib/licensing/present";

type Need = { label: string; level: NeedLevel; reason: string };

const VERDICT = {
  required: "border-amber-300 bg-amber-50 text-amber-950",
  may_apply: "border-sky-200 bg-sky-50 text-sky-950",
  none: "border-verified/25 bg-verified/10 text-ink",
} as const;

// The licence answer: a verdict banner first, then one row per licence type with its status and the reason in plain words.
export default function LicenceNeeds({ needs, showAll = false }: { needs: Need[]; showAll?: boolean }) {
  const v = licenceVerdict(needs);
  const rows = showAll ? needs : needs.filter((n) => n.level !== "not_indicated");
  const hidden = needs.length - rows.length;
  return (
    <div data-testid="licence-needs" data-verdict={v.tone}>
      <div className={`rounded-xl border p-4 sm:p-5 ${VERDICT[v.tone]}`}>
        <p className="text-xs uppercase tracking-wide opacity-70">Licence check</p>
        <p className="font-display font-600 text-lg mt-0.5">{v.title}</p>
        <p className="text-sm mt-1 opacity-90">{v.detail}</p>
      </div>
      {rows.length > 0 && (
        <ul className="mt-3 rounded-xl border border-line bg-white divide-y divide-line overflow-hidden">
          {rows.map((n) => (
            <li key={n.label} className="flex">
              <span className={`w-1 shrink-0 ${NEED_STYLE[n.level].bar}`} aria-hidden />
              <div className="p-4 flex-1 min-w-0">
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <p className="text-sm font-medium text-ink">{n.label}</p>
                  <span className={`text-xs px-2.5 py-1 rounded-full border shrink-0 ${NEED_STYLE[n.level].pill}`}>{NEED_STYLE[n.level].text}</span>
                </div>
                <p className="text-sm text-slate mt-1">{n.reason}</p>
                {GUIDE_ANCHOR[n.label] && <p className="text-xs mt-1.5"><Link href={`/dashboard/licensing/guide#${GUIDE_ANCHOR[n.label]}`} className="text-signal hover:underline" data-testid="learn-more">What does this mean?</Link></p>}
              </div>
            </li>
          ))}
        </ul>
      )}
      {hidden > 0 && <p className="text-xs text-slate mt-2">{hidden} other licence type{hidden === 1 ? "" : "s"} checked and not indicated.</p>}
    </div>
  );
}
