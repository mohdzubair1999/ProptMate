import { parseStoredSheetData } from "@/lib/floorPlanSheetData";

// England's national minimum sleeping-room sizes for licensed HMOs (the Licensing of HMOs (Mandatory Conditions of Licences) (England)
// Regulations 2018): 6.51 m² for one adult, 10.22 m² for two adults, 4.64 m² for one child under ten. Only the part of a room with a ceiling
// of 1.5 m or more counts, which the drawing cannot show, so the figures are the room as drawn. Councils in other nations set their own sizes.
export const MIN_ONE_ADULT = 6.51;
export const MIN_TWO_ADULTS = 10.22;
export const MIN_CHILD = 4.64;

export type RoomIn = { name: string; level: string; areaM2: number | null };
export type BedroomCheck = { name: string; level: string; areaM2: number | null; adults: 0 | 1 | 2; verdict: "two" | "one" | "child" | "too_small" | "unmeasured" };
export type RoomAssessment = { bedrooms: BedroomCheck[]; capacity: number; unmeasured: number; belowMinimum: number };

// A room that is slept in, judged by its name. Bathrooms, wardrobes and en-suites are not.
export function isSleepingRoom(name: string): boolean {
  const n = name.toLowerCase();
  if (/bath|shower|wc|toilet|en-?suite|wardrobe|cupboard|store|landing|hall|kitchen|living|lounge|utility|garage/.test(n)) return false;
  return /\bbed\s?room\b|\bbedsit\b|\bbed\b|^room\s*\d+\b|\bmaster\b|\bguest room\b|\bbox room\b|^room [a-z]\b/.test(n);
}

export function assessRooms(rooms: RoomIn[]): RoomAssessment {
  const bedrooms: BedroomCheck[] = [];
  for (const r of rooms) {
    if (!isSleepingRoom(r.name)) continue;
    const a = r.areaM2;
    if (a === null || !Number.isFinite(a) || a <= 0) { bedrooms.push({ ...r, adults: 0, verdict: "unmeasured" }); continue; }
    if (a >= MIN_TWO_ADULTS) bedrooms.push({ ...r, adults: 2, verdict: "two" });
    else if (a >= MIN_ONE_ADULT) bedrooms.push({ ...r, adults: 1, verdict: "one" });
    else if (a >= MIN_CHILD) bedrooms.push({ ...r, adults: 0, verdict: "child" });
    else bedrooms.push({ ...r, adults: 0, verdict: "too_small" });
  }
  return {
    bedrooms,
    capacity: bedrooms.reduce((n, b) => n + b.adults, 0),
    unmeasured: bedrooms.filter((b) => b.verdict === "unmeasured").length,
    belowMinimum: bedrooms.filter((b) => b.verdict === "child" || b.verdict === "too_small").length,
  };
}

type DbRoom = { name: string; widthM: number; lengthM: number; shape: string; hasBayWindow: boolean; customWalls: string | null; isStairs: boolean };
type DbLevel = { name: string; sheetData: string | null; rooms: DbRoom[] };

// Floor areas for each room: the drawn area saved with the plan where there is one (it includes bays, notches and custom walls), otherwise
// width x length for a plain rectangle. An odd shape with no saved drawing is left unmeasured rather than guessed.
export function areasFromPlan(levels: DbLevel[]): RoomIn[] {
  const out: RoomIn[] = [];
  for (const l of levels) {
    const sheet = parseStoredSheetData(l.sheetData);
    const drawn = new Map<string, number>();
    for (const r of sheet?.rooms ?? []) if (!drawn.has(r.name)) drawn.set(r.name, r.areaM2);
    for (const r of l.rooms) {
      if (r.isStairs) continue;
      const plain = r.shape === "rectangle" && !r.hasBayWindow && !r.customWalls && r.widthM > 0 && r.lengthM > 0;
      const area = drawn.get(r.name) ?? (plain ? Math.round(r.widthM * r.lengthM * 100) / 100 : null);
      out.push({ name: r.name, level: l.name, areaM2: area });
    }
  }
  return out;
}

// What the rooms say about the people recorded. Calm and factual: nothing here is an accusation.
export function capacityNotes(a: RoomAssessment, occupants: number | null, licenceMax: number | null): string[] {
  const notes: string[] = [];
  if (a.bedrooms.length === 0) return notes;
  if (a.unmeasured === 0 && a.capacity > 0) notes.push(`By the floor plan these bedrooms can lawfully sleep up to ${a.capacity} adult${a.capacity === 1 ? "" : "s"}.`);
  if (a.unmeasured === 0 && occupants !== null && occupants > a.capacity) notes.push(`${occupants} people are recorded here, more than the ${a.capacity} these bedrooms can hold. Worth a quick look.`);
  if (a.unmeasured === 0 && licenceMax !== null && licenceMax > a.capacity) notes.push(`The licence allows ${licenceMax} people, but the rooms as drawn hold ${a.capacity}. Check the plan's measurements or the licence.`);
  if (a.belowMinimum > 0) notes.push(`${a.belowMinimum} bedroom${a.belowMinimum === 1 ? " is" : "s are"} under the minimum size for an adult. ${a.belowMinimum === 1 ? "It suits" : "They suit"} a child under ten at most.`);
  if (a.unmeasured > 0) notes.push(`${a.unmeasured} bedroom${a.unmeasured === 1 ? " has" : "s have"} no measurements yet. Add them on the floor plan for a full check.`);
  return notes;
}
