// The properties on the Licensing page, split by council so a long portfolio is not one wall. Councils with something needing a look come first,
// then the biggest, then A to Z; properties with no council set are last, in their own section.
export type Grouped<T> = { key: string; name: string; items: T[]; attention: number; setKey: boolean };

export function groupByCouncil<T>(rows: T[], councilOf: (r: T) => string | null | undefined, needsLook: (r: T) => boolean): Grouped<T>[] {
  const map = new Map<string, Grouped<T>>();
  for (const r of rows) {
    const name = (councilOf(r) ?? "").trim();
    const key = name ? name.toLowerCase().replace(/\s+/g, " ") : "";
    let g = map.get(key);
    if (!g) { g = { key, name: name || "Council not set", items: [], attention: 0, setKey: !!name }; map.set(key, g); }
    g.items.push(r);
    if (needsLook(r)) g.attention++;
  }
  return [...map.values()].sort((a, b) => Number(!a.setKey) - Number(!b.setKey) || b.attention - a.attention || b.items.length - a.items.length || a.name.localeCompare(b.name));
}
