// "Ready to apply or renew?": which supporting papers are on file for a property, using the compliance documents it already has.
// Councils ask for slightly different things, so this is a sensible starting list, not their exact list.
export type Doc = { type: string; expiryDate: Date | null };
export type ReadyItem = { key: string; label: string; state: "ok" | "expiring" | "missing" | "expired"; note: string };

const WANTED: { key: string; label: string; types: string[]; optional?: boolean }[] = [
  { key: "GAS_SAFETY", label: "Gas Safety Certificate (if the property has gas)", types: ["GAS_SAFETY"], optional: true },
  { key: "EICR", label: "Electrical report (EICR)", types: ["EICR"] },
  { key: "EPC", label: "Energy certificate (EPC)", types: ["EPC"] },
  { key: "FIRE", label: "Fire risk assessment or fire alarm certificate", types: ["FIRE_RISK_ASSESSMENT"] },
];

export function readiness(docs: Doc[], hasFloorPlan: boolean, now: Date = new Date()): ReadyItem[] {
  const out: ReadyItem[] = WANTED.map((w) => {
    const mine = docs.filter((d) => w.types.includes(d.type));
    if (mine.length === 0) return { key: w.key, label: w.label, state: "missing" as const, note: w.optional ? "Not on file. Skip this if there is no gas." : "Not on file yet. Add it under Compliance." };
    const latest = mine.reduce((a, b) => ((b.expiryDate?.getTime() ?? Infinity) > (a.expiryDate?.getTime() ?? Infinity) ? b : a));
    if (!latest.expiryDate) return { key: w.key, label: w.label, state: "ok" as const, note: "On file." };
    const days = Math.floor((latest.expiryDate.getTime() - now.getTime()) / 86400000);
    return days < 0 ? { key: w.key, label: w.label, state: "expired" as const, note: "On file but out of date." } : days <= 60 ? { key: w.key, label: w.label, state: "expiring" as const, note: `On file, ends in ${days} days.` } : { key: w.key, label: w.label, state: "ok" as const, note: "On file and in date." };
  });
  out.push({ key: "PLAN", label: "Floor plan with room sizes", state: hasFloorPlan ? "ok" : "missing", note: hasFloorPlan ? "You have a floor plan in ProptMate." : "Draw one in Floor Plans. Councils usually ask for it." });
  return out;
}
export const readyCount = (items: ReadyItem[]) => items.filter((i) => i.state === "ok" || (i.key === "GAS_SAFETY" && i.state === "missing")).length;
