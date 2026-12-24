import { applySteps, type StepIcon } from "@/lib/licensing/applySteps";

// Small line drawings, one per step. They are ProptMate's own pictures, not screenshots of any council's site (every council's screens differ).
const S = { fill: "none", stroke: "#25344A", strokeWidth: 2.2, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const A = { fill: "none", stroke: "#B84F2D", strokeWidth: 2.2, strokeLinecap: "round", strokeLinejoin: "round" } as const;
function Icon({ name }: { name: StepIcon }) {
  return (
    <svg viewBox="0 0 64 48" width="64" height="48" aria-hidden="true">
      {name === "docs" && <><rect x="14" y="8" width="26" height="32" rx="3" {...S} /><path d="M20 18h14M20 25h14M20 32h8" {...S} /><path d="M38 28l4 4 8-9" {...A} /></>}
      {name === "browser" && <><rect x="8" y="9" width="48" height="30" rx="4" {...S} /><path d="M8 17h48" {...S} /><circle cx="14" cy="13" r="1" fill="#25344A" /><path d="M20 28h16" {...S} /><path d="M40 25l6 7-4 .5 2 4-2.5 1-2-4-3 3z" fill="#B84F2D" stroke="#B84F2D" strokeWidth="1" strokeLinejoin="round" /></>}
      {name === "user" && <><circle cx="32" cy="16" r="7" {...S} /><path d="M18 40c0-8 6-13 14-13s14 5 14 13" {...S} /><path d="M46 12v8M42 16h8" {...A} /></>}
      {name === "house" && <><path d="M10 25L32 8l22 17" {...S} /><path d="M16 22v18h32V22" {...S} /><path d="M27 40V30h10v10" {...A} /></>}
      {name === "upload" && <><path d="M18 34v5h28v-5" {...S} /><path d="M32 33V12" {...A} /><path d="M24 19l8-8 8 8" {...A} /></>}
      {name === "card" && <><rect x="9" y="12" width="46" height="28" rx="4" {...S} /><path d="M9 20h46" {...S} /><path d="M16 32h10" {...A} /></>}
      {name === "check" && <><circle cx="28" cy="22" r="11" {...S} /><path d="M36 30l10 9" {...S} /><path d="M23 22l4 4 6-8" {...A} /></>}
      {name === "certificate" && <><rect x="10" y="8" width="44" height="30" rx="3" {...S} /><path d="M18 17h28M18 24h18" {...S} /><circle cx="44" cy="33" r="6" {...A} /><path d="M41 38l-2 7 5-3 5 3-2-7" {...A} /></>}
    </svg>
  );
}

export default function ApplySteps({ council, type, label, fee }: { council: string | null; type: string; label: string; fee?: string | null }) {
  const steps = applySteps({ council, type, label, fee });
  return (
    <details className="mt-4 group" open data-testid="apply-steps">
      <summary className="cursor-pointer text-sm font-medium text-ink select-none">Step by step: how to apply ({steps.length} steps)</summary>
      <ol className="mt-3 grid gap-3 sm:grid-cols-2">
        {steps.map((s) => (
          <li key={s.n} className="flex gap-3 rounded-xl border border-line bg-paper p-3.5" data-testid="apply-step">
            <div className="shrink-0 w-[72px] flex flex-col items-center gap-1">
              <div className="w-[72px] h-14 rounded-lg bg-white border border-line flex items-center justify-center"><Icon name={s.icon} /></div>
              <span className="text-[11px] font-medium text-slate">Step {s.n}</span>
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-ink">{s.title}</p>
              <p className="text-sm text-slate mt-0.5">{s.text}</p>
            </div>
          </li>
        ))}
      </ol>
      <p className="mt-3 text-xs text-slate">Every council has its own screens and wording, so yours may look a little different. The steps are the same in nearly all of them.</p>
    </details>
  );
}
