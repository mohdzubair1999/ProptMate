import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { PHOTOS_IN_ORDER } from "../lib/photoOrder";
let pass = 0, fail = 0; const ok = (n: string, c: boolean, x: any = "") => { c ? pass++ : (fail++, console.log("FAIL:", n, JSON.stringify(x).slice(0, 400))); };
ok("photos are ordered by the time they were chosen, then by id", JSON.stringify(PHOTOS_IN_ORDER) === JSON.stringify({ orderBy: [{ timestamp: "asc" }, { id: "asc" }] }));
// No screen, report or export may load photos without an order (a database returns rows in any order it likes).
const walk = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); if (f === "node_modules" || f === ".next") return []; return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(f) ? [p] : []; });
const offenders: string[] = [];
for (const f of [...walk("app"), ...walk("lib"), ...walk("components")]) {
  const src = readFileSync(f, "utf8");
  for (const m of src.matchAll(/\bphotos:\s*(true|\{[^}]*\})/g)) {
    const text = m[0], around = src.slice(Math.max(0, m.index! - 40), m.index! + text.length + 60);
    if (/key: string/.test(text)) continue; // the phone's own storage layout, not a database query
    if (/_count|select:\s*\{\s*photos|some:|flexDirection|PHOTOS_IN_ORDER|orderBy/.test(around)) continue;
    if (/photos:\s*\{\s*(url|id)\s*:\s*string/.test(text) || /:\s*\{ (url|id)/.test(text) && /type |interface |=> /.test(around)) continue;
    if (/photos: \{ id: string|photos: \{ url: string|photos: \{ select: \{ id: true \} \}/.test(around)) continue;
    offenders.push(`${f}: ${text}`);
  }
}
ok("every place that loads photos puts them in order", offenders.length === 0, offenders);
ok("the shared order is used by the inspection page, reports, exports and the item timeline", ["app/dashboard/inspections/[id]/page.tsx", "lib/actions/reports.ts", "app/api/export/all/route.ts", "app/dashboard/properties/[id]/timeline/[room]/[itemName]/page.tsx", "app/dashboard/inspections/[id]/template-view.tsx"].every((f) => /PHOTOS_IN_ORDER/.test(readFileSync(f, "utf8"))));
console.log(`photoOrder: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
