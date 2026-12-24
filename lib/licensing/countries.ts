// Short pointers for properties outside the UK. These are signposts, not legal advice: most rental rules in Europe are national
// registration or city-level permits, and they change often, so every entry ends by sending the person to the local authority.

export type CountryInfo = { code: string; name: string; note: string };

const CHECK = " Confirm the current rule with the local authority before relying on this.";
export const EUROPE: CountryInfo[] = [
  { code: "IE", name: "Ireland", note: "Every private tenancy must be registered with the Residential Tenancies Board (RTB). Rent pressure zones limit rent rises. Short-term lets in many areas need planning permission and registration." + CHECK },
  { code: "FR", name: "France", note: "Some towns require a rental permit or declaration before letting (permis de louer), and many require a registered number for tourist lets. A property diagnostics file (DPE, gas, electrics, lead where relevant) is required." + CHECK },
  { code: "DE", name: "Germany", note: "There is no national landlord licence. Some cities restrict conversion or short-term use (Zweckentfremdungsverbot) and require registration; rent caps (Mietpreisbremse) apply in many areas. An energy certificate is required." + CHECK },
  { code: "NL", name: "Netherlands", note: "Many municipalities require a rental permit (verhuurvergunning) and have rules for renting rooms to several people. Landlords must follow the Good Landlordship Act (Wet goed verhuurderschap) and rent rules (Wet betaalbare huur)." + CHECK },
  { code: "ES", name: "Spain", note: "Tourist and seasonal lets need registration (a national registration number applies to short-term lets) and often a regional licence. Long lets follow the Urban Leases Act; a habitability cedula and energy certificate are needed in many regions." + CHECK },
  { code: "PT", name: "Portugal", note: "Short-term lets need an Alojamento Local registration. Long lets need a signed contract registered with the tax authority and an energy certificate." + CHECK },
  { code: "IT", name: "Italy", note: "Tenancy contracts must be registered. Short lets and tourist lets need a national identification code (CIN) and local notification. An energy certificate (APE) is required." + CHECK },
  { code: "BE", name: "Belgium", note: "Rental law is regional (Flanders, Wallonia, Brussels). Some regions require a conformity or safety certificate before letting, and a registered lease." + CHECK },
  { code: "AT", name: "Austria", note: "Tenancy law is national but rents and conversions are controlled by city and province; energy certificate required." + CHECK },
  { code: "PL", name: "Poland", note: "No general landlord licence. Leases should be registered for tax; short-term rental rules are set locally." + CHECK },
  { code: "RO", name: "Romania", note: "Tenancy contracts must be registered with the tax authority." + CHECK },
  { code: "GR", name: "Greece", note: "Short-term lets need registration and a registry number. Long lets must be declared to the tax authority." + CHECK },
  { code: "SE", name: "Sweden", note: "Renting out a flat or house usually needs the owner association's or landlord's permission; no general licence." + CHECK },
  { code: "DK", name: "Denmark", note: "Rental law is national and strict on deposits and rent levels; no general landlord licence." + CHECK },
  { code: "FI", name: "Finland", note: "No general landlord licence; the housing company's rules and tenancy law apply." + CHECK },
];

export function countryInfo(code: string | null | undefined): CountryInfo | null {
  const c = (code ?? "").toUpperCase();
  return EUROPE.find((e) => e.code === c) ?? null;
}
export const GENERIC_NOTE = "Landlord licensing and registration rules differ by country and often by city. Ask the local authority which registration, permit or certificate applies." ;

// "GB-ENG" style nation codes used on a property
export const COUNTRY_OPTIONS: { value: string; label: string }[] = [
  { value: "GB-ENG", label: "England" }, { value: "GB-WLS", label: "Wales" }, { value: "GB-SCT", label: "Scotland" }, { value: "GB-NIR", label: "Northern Ireland" },
  ...EUROPE.map((e) => ({ value: e.code, label: e.name })),
  { value: "OTHER", label: "Other country" },
];
export function nationOf(country: string | null | undefined): import("./rules").Nation {
  switch (country) { case "GB-ENG": return "england"; case "GB-WLS": return "wales"; case "GB-SCT": return "scotland"; case "GB-NIR": return "ni"; default: return country ? "other" : "england"; }
}
// Maps the words postcodes.io and OpenStreetMap use to our option values
export function countryFromName(name: unknown): string | null {
  const s = String(name ?? "").trim().toLowerCase();
  const map: Record<string, string> = { england: "GB-ENG", wales: "GB-WLS", scotland: "GB-SCT", "northern ireland": "GB-NIR", ireland: "IE", france: "FR", germany: "DE", netherlands: "NL", "the netherlands": "NL", spain: "ES", portugal: "PT", italy: "IT", belgium: "BE", austria: "AT", poland: "PL", romania: "RO", greece: "GR", sweden: "SE", denmark: "DK", finland: "FI" };
  return map[s] ?? null;
}
export function countryFromIso(cc: unknown): string | null {
  const s = String(cc ?? "").toUpperCase();
  return EUROPE.some((e) => e.code === s) ? s : null;
}
