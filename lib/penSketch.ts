// Turns ONE rough pencil stroke into a clean room outline: the stroke is thinned to its corners, walls that are nearly
// straight up/down or left/right are squared, corners are put on the 10 cm grid, and the shape is closed. Pure maths, in metres.
// Nothing here can make a shape the plan cannot use: a stroke that cannot be turned into a valid room gives a reason instead.
import { polygonSelfIntersects } from "./customRoomShape";

export type P = { x: number; y: number };
export type SketchResult = { ok: true; points: P[] } | { ok: false; reason: string };

const GRID = 0.1;
const snap = (v: number) => Math.round(v / GRID) * GRID;
const r4 = (v: number) => Math.round(v * 10000) / 10000;
const dist = (a: P, b: P) => Math.hypot(a.x - b.x, a.y - b.y);

export function pathLength(pts: P[]): number { let n = 0; for (let i = 1; i < pts.length; i++) n += dist(pts[i - 1], pts[i]); return n; }

// Ramer–Douglas–Peucker: keeps only the points that matter to the shape.
function rdp(pts: P[], eps: number): P[] {
  if (pts.length < 3) return pts.slice();
  const a = pts[0], b = pts[pts.length - 1];
  const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
  let idx = -1, dmax = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = len === 0 ? dist(pts[i], a) : Math.abs(dy * pts[i].x - dx * pts[i].y + b.x * a.y - b.y * a.x) / len;
    if (d > dmax) { dmax = d; idx = i; }
  }
  if (dmax <= eps || idx < 0) return [a, b];
  const left = rdp(pts.slice(0, idx + 1), eps), right = rdp(pts.slice(idx), eps);
  return [...left.slice(0, -1), ...right];
}

// closed polygon: drop a corner whose two walls are almost one straight line (or that sits on top of the last one)
function dropFlatCorners(poly: P[], minTurnDeg: number, minEdge: number): P[] {
  let pts = poly.slice(), changed = true;
  while (changed && pts.length > 3) {
    changed = false;
    for (let i = 0; i < pts.length; i++) {
      const prev = pts[(i - 1 + pts.length) % pts.length], cur = pts[i], next = pts[(i + 1) % pts.length];
      const shortEdge = dist(prev, cur) < minEdge;
      const a1 = Math.atan2(cur.y - prev.y, cur.x - prev.x), a2 = Math.atan2(next.y - cur.y, next.x - cur.x);
      let turn = Math.abs(a2 - a1) * 180 / Math.PI; if (turn > 180) turn = 360 - turn;
      if (shortEdge || turn < minTurnDeg) { pts.splice(i, 1); changed = true; break; }
    }
  }
  return pts;
}

// Make walls that are nearly horizontal or vertical exactly so (within `tolDeg`), by moving the two corners of that wall together.
function squareUp(poly: P[], tolDeg: number): P[] {
  const n = poly.length;
  const xs: number[][] = poly.map(() => []), ys: number[][] = poly.map(() => []);
  for (let i = 0; i < n; i++) {
    const a = poly[i], j = (i + 1) % n, b = poly[j];
    const ang = Math.abs(Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI);
    const fromH = Math.min(ang, Math.abs(180 - ang)); // 0 = horizontal
    if (fromH <= tolDeg) { const y = (a.y + b.y) / 2; ys[i].push(y); ys[j].push(y); }
    else if (Math.abs(90 - ang) <= tolDeg) { const x = (a.x + b.x) / 2; xs[i].push(x); xs[j].push(x); }
  }
  const mean = (l: number[], d: number) => (l.length ? l.reduce((s, v) => s + v, 0) / l.length : d);
  return poly.map((p, i) => ({ x: mean(xs[i], p.x), y: mean(ys[i], p.y) }));
}

export function sketchToOutline(stroke: P[]): SketchResult {
  const pts = stroke.filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
  if (pts.length < 6) return { ok: false, reason: "That was too short to be a room. Draw the whole outline in one go." };
  const len = pathLength(pts);
  const minX = Math.min(...pts.map((p) => p.x)), maxX = Math.max(...pts.map((p) => p.x));
  const minY = Math.min(...pts.map((p) => p.y)), maxY = Math.max(...pts.map((p) => p.y));
  const w = maxX - minX, h = maxY - minY, size = Math.max(w, h);
  if (size < 0.8 || Math.min(w, h) < 0.4) return { ok: false, reason: "That is too small for a room. Draw it bigger, or type the sizes instead." };
  if (size > 30) return { ok: false, reason: "That is more than 30 m across, which is more than one room can be." };
  // the stroke has to come back near where it began, or it is an open line, not a room
  const gap = dist(pts[0], pts[pts.length - 1]);
  if (gap > Math.max(0.9, len * 0.22)) return { ok: false, reason: "The outline is not closed. Finish the stroke back where you started." };

  const eps = Math.max(0.12, size * 0.04);
  let poly = rdp([...pts, pts[0]], eps).slice(0, -1); // close first, thin, then drop the repeated start
  poly = dropFlatCorners(poly, 14, Math.max(0.25, size * 0.05));
  if (poly.length < 3) return { ok: false, reason: "That did not make a shape with corners. Try the outline again, a bit more slowly." };
  poly = squareUp(poly, 18);
  poly = poly.map((p) => ({ x: snap(p.x), y: snap(p.y) }));
  poly = dropFlatCorners(poly, 6, 0.25);
  // squaring can bring a corner onto the next one: remove exact repeats
  poly = poly.filter((p, i) => dist(p, poly[(i + 1) % poly.length]) > 1e-6);
  if (poly.length < 3) return { ok: false, reason: "That did not make a shape with corners. Try the outline again." };
  if (poly.length > 40) return { ok: false, reason: "That has too many corners. Draw simpler walls, or use corner-by-corner drawing." };
  const out = poly.map((p) => ({ x: Math.max(0, r4(p.x)), y: Math.max(0, r4(p.y)) }));
  if (polygonSelfIntersects(out, true)) return { ok: false, reason: "The outline crosses itself. Draw it again without crossing a line." };
  return { ok: true, points: out };
}
