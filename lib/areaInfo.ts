// What the public record says about the AREA around an address: the council ward, constituency, planning designations that matter to a landlord
// (conservation area, Article 4 direction, listed building, flood zone, green belt, protected trees) and a calm summary of police-reported
// incidents nearby. Every source is free and needs no key. A source that is down or answers with something unexpected leaves its part empty and is
// named in `sources`; nothing here throws. Field names were read from the services' public documentation and are read tolerantly.

export type Fetch = typeof fetch;
export type Flag = { key: string; label: string; names: string[] };
export type Crime = { month: string | null; total: number; top: { category: string; count: number }[] };
export type Area = {
  ward: string | null; wardCode: string | null; constituency: string | null; region: string | null; parish: string | null; lsoa: string | null;
  flags: Flag[]; // designations that apply AT the address; empty = none found
  planningChecked: boolean; // false when the planning service could not be asked, so "none" is never claimed
  crime: Crime | null;
};
export const emptyArea = (): Area => ({ ward: null, wardCode: null, constituency: null, region: null, parish: null, lsoa: null, flags: [], planningChecked: false, crime: null });

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim().slice(0, 120) : null);

// the parts of a postcodes.io result that describe where the postcode sits
export function readAreaFromPostcode(x: any, into: Area = emptyArea()): Area {
  into.ward = str(x?.admin_ward) ?? into.ward;
  into.wardCode = str(x?.codes?.admin_ward) ?? into.wardCode;
  into.constituency = str(x?.parliamentary_constituency) ?? str(x?.parliamentary_constituency_2024) ?? into.constituency;
  into.region = str(x?.region) ?? into.region;
  into.parish = str(x?.parish) ?? into.parish;
  into.lsoa = str(x?.lsoa) ?? into.lsoa;
  return into;
}

// planning.data.gov.uk dataset name -> how it is shown. The wording is plain and calm: these are facts about the place, not alarms.
export const PLANNING_DATASETS: { dataset: string; key: string; label: string }[] = [
  { dataset: "article-4-direction-area", key: "article4", label: "Article 4 direction area" },
  { dataset: "conservation-area", key: "conservation", label: "Conservation area" },
  { dataset: "listed-building-outline", key: "listed", label: "Within a listed building's outline" },
  { dataset: "flood-risk-zone", key: "flood", label: "Flood risk zone" },
  { dataset: "green-belt", key: "greenbelt", label: "Green belt" },
  { dataset: "tree-preservation-zone", key: "trees", label: "Protected trees (tree preservation zone)" },
];

export function readPlanningEntities(body: any): Flag[] {
  const list: any[] = Array.isArray(body?.entities) ? body.entities : Array.isArray(body) ? body : [];
  const out: Flag[] = [];
  for (const d of PLANNING_DATASETS) {
    const hits = list.filter((e) => e?.dataset === d.dataset);
    if (!hits.length) continue;
    const names = [...new Set(hits.map((e) => str(e?.name)).filter((n): n is string => !!n))].slice(0, 3);
    let label = d.label;
    if (d.key === "flood") { // "Flood risk zone 3" when the service says which
      const lvl = hits.map((e) => String(e?.["flood-risk-level"] ?? e?.floodRiskLevel ?? "").trim()).find((v) => /^[123]$/.test(v));
      if (lvl) label = `Flood risk zone ${lvl}`;
    }
    out.push({ key: d.key, label, names: d.key === "flood" ? [] : names });
  }
  return out;
}

async function planningFlags(f: Fetch, lat: number, lng: number, area: Area, sources: { name: string; ok: boolean; note?: string }[]) {
  try {
    const qs = PLANNING_DATASETS.map((d) => `dataset=${d.dataset}`).join("&");
    const r = await f(`https://www.planning.data.gov.uk/entity.json?latitude=${lat}&longitude=${lng}&${qs}&limit=60`, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) { sources.push({ name: "Planning designations", ok: false, note: `service answered ${r.status}` }); return; }
    area.flags = readPlanningEntities(await r.json());
    area.planningChecked = true;
    sources.push({ name: "Planning designations (planning.data.gov.uk)", ok: true });
  } catch { sources.push({ name: "Planning designations", ok: false, note: "not reachable" }); }
}

const CRIME_NAMES: Record<string, string> = {
  "anti-social-behaviour": "anti-social behaviour", "burglary": "burglary", "criminal-damage-arson": "criminal damage", "drugs": "drugs", "other-theft": "other theft",
  "possession-of-weapons": "weapons", "public-order": "public order", "robbery": "robbery", "shoplifting": "shoplifting", "theft-from-the-person": "theft from a person",
  "vehicle-crime": "vehicle crime", "violent-crime": "violence", "other-crime": "other",
};
export function summariseCrime(rows: any): Crime | null {
  if (!Array.isArray(rows)) return null;
  const counts = new Map<string, number>(); let month: string | null = null;
  for (const r of rows) { const c = str(r?.category); if (!c) continue; counts.set(c, (counts.get(c) ?? 0) + 1); month = month ?? str(r?.month); }
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([c, n]) => ({ category: CRIME_NAMES[c] ?? c.replace(/-/g, " "), count: n }));
  return { month, total: rows.length, top };
}
async function crimeNearby(f: Fetch, lat: number, lng: number, area: Area, sources: { name: string; ok: boolean; note?: string }[]) {
  try {
    const r = await f(`https://data.police.uk/api/crimes-street/all-crime?lat=${lat}&lng=${lng}`, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) { sources.push({ name: "Police-reported incidents", ok: false, note: r.status === 404 ? "not available for this area" : `service answered ${r.status}` }); return; }
    area.crime = summariseCrime(await r.json());
    sources.push({ name: "Police-reported incidents (data.police.uk)", ok: !!area.crime });
  } catch { sources.push({ name: "Police-reported incidents", ok: false, note: "not reachable" }); }
}

// England: planning designations and police data. Wales and Northern Ireland: police data only. Scotland: neither (different services).
export async function areaChecks(f: Fetch, p: { lat: number | null; lng: number | null; country: string | null }, area: Area, sources: { name: string; ok: boolean; note?: string }[]): Promise<void> {
  if (p.lat == null || p.lng == null) return;
  const jobs: Promise<void>[] = [];
  if (p.country === "GB-ENG") jobs.push(planningFlags(f, p.lat, p.lng, area, sources));
  if (p.country === "GB-ENG" || p.country === "GB-WLS" || p.country === "GB-NIR") jobs.push(crimeNearby(f, p.lat, p.lng, area, sources));
  await Promise.all(jobs);
}
