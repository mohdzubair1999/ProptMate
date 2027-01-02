// Properties that look like they could need a licence but have none on record. Signals come only from facts already in ProptMate: the property
// type, the bedrooms recorded, the bedrooms drawn on the floor plan, and the people recorded. A hint, never a verdict.
export type PortfolioProp = { type: string | null; bedrooms: number | null; planBedrooms: number; occupants: number | null; licenceType: string | null; country: string | null };

export function hiddenHmoHint(p: PortfolioProp): string | null {
  if (p.licenceType) return null;
  if (p.country && !/^(GB|UK)/i.test(p.country)) return null;
  const beds = Math.max(p.bedrooms ?? 0, p.planBedrooms);
  if (p.occupants !== null && p.occupants >= 5) return `${p.occupants} people are recorded and no licence is on file.`;
  if ((p.type ?? "").toLowerCase() === "hmo") return "It is marked as an HMO and no licence is on file.";
  if (beds >= 5) return `It has ${beds} bedrooms and no licence is on file. If 5 or more people from different households live there, it needs one.`;
  return null;
}
