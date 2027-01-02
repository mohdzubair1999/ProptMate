// Photos are always shown in the order they were chosen on the phone (their saved time, then their id as a tie-break), never in
// whatever order the database happens to return them. Use this wherever photos are loaded.
export const PHOTOS_IN_ORDER = { orderBy: [{ timestamp: "asc" as const }, { id: "asc" as const }] };
