// Matching a typed address against an address from a register or certificate, for lookups. Careful on purpose: a wrong match would put
// somebody else's licence or energy rating on a property, so every number in the typed address must appear in the candidate and at
// least one street word must be shared.

const norm = (s: unknown) => String(s ?? "").toUpperCase().replace(/[^A-Z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
const NOISE = new Set(["FLAT", "APARTMENT", "APT", "UNIT", "ROOM", "THE", "AND", "OF", "HOUSE", "BLOCK", "FLOOR", "GROUND", "FIRST", "SECOND", "TOP", "BASEMENT"]);
export function cleanPc(p: unknown): string { return String(p ?? "").toUpperCase().replace(/[^A-Z0-9]/g, ""); }
export function numbersIn(s: string): string[] { return norm(s).split(" ").filter((t) => /^\d+[A-Z]?$/.test(t)); }
export function wordsIn(s: string): string[] { return norm(s).split(" ").filter((t) => t.length > 2 && !/\d/.test(t) && !NOISE.has(t)); }

export function addressMatches(typed: string, candidate: string): boolean {
  const nums = numbersIn(typed);
  if (nums.length === 0) return false; // no house number: too loose to trust
  const candNums = new Set(numbersIn(candidate));
  // the SAME numbers, not just contained: "12 Baker Street" must not match "Flat 2, 12 Baker Street" (a different home in the same building)
  const typedSet = new Set(nums);
  if (typedSet.size !== candNums.size || ![...typedSet].every((x) => candNums.has(x))) return false;
  const cw = new Set(wordsIn(candidate));
  return wordsIn(typed).some((w) => cw.has(w));
}
