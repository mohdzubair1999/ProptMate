import { registerStatus, councilTaxCheck, OTHER_NATION_REGISTERS, REGISTER_URL, REGISTER_FEE, REGISTER_CHECKED } from "@/lib/licensing/landlordRegister";
import RegisterAndTaxForm from "./RegisterAndTaxForm";

const TONE: Record<string, string> = { good: "bg-emerald-50 border-emerald-200 text-emerald-900", calm: "bg-paper border-line text-ink", attention: "bg-amber-50 border-amber-200 text-amber-900" };
const iso = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : null);

// "Landlord register and council tax": the national landlord register for this property's nation, and the council tax band noted for it.
export default function LandlordRegisterCard({ p, nation, region, canEdit }: { p: any; nation: string; region: string | null; canEdit: boolean }) {
  const st = registerStatus({ nation, region, registeredAt: p.prsRegisteredAt });
  const other = OTHER_NATION_REGISTERS[nation];
  const tax = councilTaxCheck(nation);
  const showTax = nation !== "other";
  return (
    <div className="mt-4 bg-white border border-line rounded-xl p-5" data-testid="landlord-register-card">
      <h3 className="font-display font-600 text-ink text-sm">Landlord register{showTax ? " and council tax" : ""}</h3>
      {nation === "england" && (
        <div className={`mt-3 rounded-lg border p-4 ${TONE[st.tone]}`} data-testid="register-status" data-state={st.state}>
          <p className="text-xs uppercase tracking-wide opacity-80">England · Register your rental property · {st.label}</p>
          <p className="text-sm font-medium mt-1">{st.headline}</p>
          <p className="text-sm mt-1 opacity-90">{st.next}</p>
          {p.prsReference && st.state === "registered" && <p className="text-xs mt-2 opacity-80">Reference {p.prsReference}</p>}
          <p className="text-xs mt-3 opacity-80">Fee: {REGISTER_FEE}. It covers lets under assured periodic or regulated tenancies. <a className="underline" href={REGISTER_URL} target="_blank" rel="noopener noreferrer">Open the GOV.UK service</a></p>
        </div>
      )}
      {other && (
        <div className={`mt-3 rounded-lg border p-4 ${TONE.calm}`} data-testid="register-status" data-state="other_nation">
          <p className="text-sm font-medium">{other.name}</p>
          <p className="text-sm mt-1 opacity-90">{other.note} <a className="underline" href={other.url} target="_blank" rel="noopener noreferrer">Open the register</a></p>
        </div>
      )}
      {showTax && (
        <p className="text-sm text-slate mt-3" data-testid="council-tax-line">
          {p.councilTaxBand ? <>Council tax: <span className="font-medium text-ink">Band {p.councilTaxBand}</span>. </> : <>Council tax band not noted yet. </>}
          {tax.note}{tax.url && <> <a className="underline text-ink" href={tax.url} target="_blank" rel="noopener noreferrer">Check it on {tax.name}</a>, then note it below.</>}
        </p>
      )}
      {showTax && <RegisterAndTaxForm propertyId={p.id} registeredAt={iso(p.prsRegisteredAt)} reference={p.prsReference ?? null} band={p.councilTaxBand ?? null} showRegister={nation === "england"} canEdit={canEdit} />}
      <p className="text-[11px] text-slate mt-3">Guidance only, checked {REGISTER_CHECKED}. The register and the council have the final say.</p>
    </div>
  );
}
