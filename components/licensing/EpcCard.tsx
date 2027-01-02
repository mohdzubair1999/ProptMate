import { EPC_BANDS, epcBand, epcLettingNote, epcValidity } from "@/lib/licensing/present";

type Epc = { rating?: string | null; floorAreaM2?: number | null; propertyType?: string | null; builtForm?: string | null; ageBand?: string | null; date?: string | null; rooms?: number | null } | null | undefined;

const fmtDate = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

// The energy rating as a professional ladder (A to G, current band marked) with the certificate facts beside it. No hooks: works on server and client.
export default function EpcCard({ epc }: { epc: Epc }) {
  const band = epcBand(epc?.rating);
  const note = epcLettingNote(band);
  const validity = epc?.date ? epcValidity(epc.date) : null;
  const facts: [string, string][] = [];
  if (epc?.floorAreaM2) facts.push(["Floor area", `${epc.floorAreaM2} m²`]);
  if (epc?.propertyType) facts.push(["Property", [epc.propertyType, epc.builtForm].filter(Boolean).join(", ")]);
  if (epc?.ageBand) facts.push(["Built", String(epc.ageBand)]);
  if (epc?.rooms) facts.push(["Habitable rooms", String(epc.rooms)]);
  if (epc?.date) facts.push(["Certificate dated", String(epc.date).slice(0, 10).split("-").reverse().join("/")]);
  if (validity) facts.push([validity.expired ? "Certificate ended" : "Certificate valid until", fmtDate(validity.endsOn)]);
  return (
    <div className="rounded-xl border border-line bg-white p-4 sm:p-5" data-testid="epc-card" data-band={band ?? "none"}>
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-display font-600 text-ink text-sm">Energy performance</h3>
        {band && <span className="text-xs text-slate">Certificate on the public register</span>}
      </div>
      {band ? (
        <div className="mt-3 grid gap-4 sm:grid-cols-[minmax(0,15rem)_1fr] items-center">
          <div className="space-y-1" role="img" aria-label={`Energy rating ${band}`}>
            {EPC_BANDS.map((b, i) => {
              const on = b.band === band;
              return (
                <div key={b.band} className="flex items-center gap-2">
                  <div className="h-5 rounded-r-md flex items-center justify-between px-2 text-[11px] font-semibold" style={{ width: `${46 + i * 9}%`, background: on ? b.color : `${b.color}33`, color: on ? (b.band === "D" || b.band === "C" ? "#1a1a1a" : "#fff") : "#64748b", outline: on ? "2px solid #0f172a" : "none", outlineOffset: 1 }}>
                    <span>{b.band}</span><span className="font-normal opacity-90">{b.range}</span>
                  </div>
                  {on && <span className="text-xs font-semibold text-ink whitespace-nowrap" aria-hidden>◀ Rated {b.band}</span>}
                </div>
              );
            })}
          </div>
          <div>
            <p className={`text-sm rounded-lg px-3 py-2 border ${note.tone === "warn" ? "bg-amber-50 border-amber-200 text-amber-900" : "bg-verified/10 border-verified/20 text-verified"}`} data-testid="epc-note">{note.text}</p>
            {validity?.expired && <p className="text-sm mt-2 text-rose-700">This certificate has ended. A new one is needed before the property is marketed or let.</p>}
            {validity && !validity.expired && validity.monthsLeft <= 6 && <p className="text-sm mt-2 text-amber-800">This certificate ends within {Math.max(validity.monthsLeft, 1)} month{validity.monthsLeft > 1 ? "s" : ""}.</p>}
          </div>
        </div>
      ) : (
        <p className="mt-2 text-sm text-slate" data-testid="epc-none">{note.text}</p>
      )}
      {facts.length > 0 && (
        <dl className="mt-4 grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-3 border-t border-line pt-4">
          {facts.map(([k, v]) => (
            <div key={k}><dt className="text-xs text-slate">{k}</dt><dd className="text-sm text-ink font-medium mt-0.5">{v}</dd></div>
          ))}
        </dl>
      )}
    </div>
  );
}
