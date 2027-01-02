// A long check-in report is read in page-sized pieces, several at once, so no single request runs out of time, and the pieces are joined afterwards.
export const PAGES_PER_PIECE = 8;
export const WHOLE_REPORT_MAX_PAGES = 12; // up to this many pages it is read in one go, as before

export type Piece = { from: number; to: number }; // 1-based, inclusive

export function planPieces(pages: number, per = PAGES_PER_PIECE): Piece[] {
  if (!Number.isInteger(pages) || pages <= WHOLE_REPORT_MAX_PAGES) return [];
  const out: Piece[] = [];
  for (let from = 1; from <= pages; from += per) out.push({ from, to: Math.min(pages, from + per - 1) });
  return out;
}

type Room = { room: string; summary: string };
type Mapping = { fieldId: string; value: string; confidence: string };
export type Extracted = { roomSummaries?: Room[]; mappings?: Mapping[] };

const key = (s: string) => s.trim().toLowerCase();

// Joins what each piece found. A room that runs across two pieces becomes ONE room with the pieces' notes joined in page order. A field stated in more than one
// piece keeps the first answer that is "high" confidence, else the first answer. Nothing is invented: it only ever combines what the pieces said.
export function mergeExtracted(parts: (Extracted | null | undefined)[]): { roomSummaries: Room[]; mappings: Mapping[] } {
  const rooms = new Map<string, Room>();
  const mappings = new Map<string, Mapping>();
  for (const p of parts) {
    for (const r of Array.isArray(p?.roomSummaries) ? p!.roomSummaries! : []) {
      if (!r || typeof r.room !== "string" || typeof r.summary !== "string" || !r.room.trim()) continue;
      const k = key(r.room), have = rooms.get(k);
      if (!have) rooms.set(k, { room: r.room.trim(), summary: r.summary.trim() });
      else if (r.summary.trim() && !have.summary.includes(r.summary.trim())) have.summary = `${have.summary} ${r.summary.trim()}`.trim();
    }
    for (const m of Array.isArray(p?.mappings) ? p!.mappings! : []) {
      if (!m || typeof m.fieldId !== "string" || typeof m.value !== "string" || !m.value.trim()) continue;
      const have = mappings.get(m.fieldId);
      if (!have || (have.confidence !== "high" && m.confidence === "high")) mappings.set(m.fieldId, m);
    }
  }
  return { roomSummaries: [...rooms.values()], mappings: [...mappings.values()] };
}

// "pages 9 to 16", or "page 3"
export const pieceLabel = (p: Piece) => (p.from === p.to ? `page ${p.from}` : `pages ${p.from} to ${p.to}`);
