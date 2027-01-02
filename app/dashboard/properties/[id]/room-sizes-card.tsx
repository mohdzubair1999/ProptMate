import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { areasFromPlan, assessRooms, capacityNotes, MIN_ONE_ADULT, MIN_TWO_ADULTS } from "@/lib/licensing/roomSizes";
import { nationOf } from "@/lib/licensing/countries";

const VERDICT = {
  two: { text: "Fits two adults", cls: "text-verified" },
  one: { text: "Fits one adult", cls: "text-verified" },
  child: { text: "Child under 10 only", cls: "text-amber-800" },
  too_small: { text: "Too small to sleep in", cls: "text-amber-800" },
  unmeasured: { text: "Not measured", cls: "text-slate" },
} as const;

// Checks each bedroom on the property's floor plan against England's minimum sleeping-room sizes. Only ProptMate has the plan, so only it can say
// how many people the rooms can lawfully hold and set that beside the people recorded and the licence limit.
export default async function RoomSizesCard({ propertyId, companyId, country, occupants, licenceMax }: { propertyId: string; companyId: string; country: string | null; occupants: number | null; licenceMax: number | null }) {
  const plan = await prisma.floorPlan.findFirst({
    where: { propertyId, property: { companyId } },
    select: { levels: { orderBy: { order: "asc" }, select: { name: true, sheetData: true, rooms: { select: { name: true, widthM: true, lengthM: true, shape: true, hasBayWindow: true, customWalls: true, isStairs: true } } } } },
  });
  const nation = nationOf(country);
  const a = assessRooms(plan ? areasFromPlan(plan.levels) : []);
  return (
    <section className="mt-4 bg-white border border-line rounded-xl p-5" data-testid="room-sizes">
      <h3 className="font-display font-600 text-ink text-sm">Bedroom sizes</h3>
      {!plan || a.bedrooms.length === 0 ? (
        <p className="text-sm text-slate mt-1">Draw this property's floor plan with its bedrooms and ProptMate will check each room against the minimum sleeping-room sizes and say how many people it can lawfully hold. <Link href={`/dashboard/floor-plans/${propertyId}`} className="text-signal hover:underline">Open the floor plan</Link></p>
      ) : (
        <>
          <p className="text-xs text-slate mt-0.5">{nation === "england" || nation === "other" ? `England's minimums: ${MIN_ONE_ADULT} m² for one adult, ${MIN_TWO_ADULTS} m² for two.` : "These are England's minimum sizes. Councils in this nation set their own, so treat this as a guide."} Areas are as drawn on the plan.</p>
          <ul className="mt-3 divide-y divide-line" data-testid="bedroom-list">
            {a.bedrooms.map((b, i) => (
              <li key={i} className="py-2 flex items-center gap-3 text-sm"><span className="flex-1 min-w-0 truncate text-ink">{b.name}<span className="text-slate"> · {b.level}</span></span><span className="text-slate tabular-nums">{b.areaM2 !== null ? `${b.areaM2.toFixed(2)} m²` : "—"}</span><span className={`text-xs ${VERDICT[b.verdict].cls}`}>{VERDICT[b.verdict].text}</span></li>
            ))}
          </ul>
          <div className="mt-3 space-y-1" data-testid="capacity-notes">{capacityNotes(a, occupants, licenceMax).map((n) => <p key={n} className="text-sm text-ink">{n}</p>)}</div>
        </>
      )}
    </section>
  );
}
