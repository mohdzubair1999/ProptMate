import { sketchToOutline, pathLength, type P } from "../lib/penSketch";
import { polygonArea } from "../lib/customRoomShape";
let pass = 0, fail = 0; const ok = (n: string, c: boolean, x: any = "") => { c ? pass++ : (fail++, console.log("FAIL:", n, JSON.stringify(x).slice(0, 500))); };

// a tiny repeatable random generator, so the "shaky hand" is the same every run
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const jitter = (p: P, a: number): P => ({ x: p.x + (rnd() - 0.5) * a, y: p.y + (rnd() - 0.5) * a });
// walk a polyline at ~2 cm steps, with hand shake
function walk(corners: P[], shake: number, close = true): P[] {
  const out: P[] = []; const pts = close ? [...corners, corners[0]] : corners;
  for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], n = Math.max(2, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / 0.02)); for (let k = 0; k < n; k++) out.push(jitter({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n }, shake)); }
  return out;
}
const rect = (x: number, y: number, w: number, h: number): P[] => [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }];

let r = sketchToOutline(walk(rect(2, 3, 4.1, 3.2), 0.06));
ok("a shaky rectangle becomes a clean four-corner rectangle", r.ok && r.points.length === 4, r);
if (r.ok) {
  const xs = [...new Set(r.points.map((p) => p.x))], ys = [...new Set(r.points.map((p) => p.y))];
  ok("with square corners: two x values, two y values", xs.length === 2 && ys.length === 2, r.points);
  ok("on the 10 cm grid", r.points.every((p) => Math.abs(p.x * 10 - Math.round(p.x * 10)) < 1e-6 && Math.abs(p.y * 10 - Math.round(p.y * 10)) < 1e-6), r.points);
  ok("about the size that was drawn", Math.abs(polygonArea(r.points) - 4.1 * 3.2) < 1.0, polygonArea(r.points));
}
// a slightly tilted hand (about 6 degrees) is straightened
const tilt = (pts: P[], deg: number) => pts.map((p) => ({ x: p.x * Math.cos(deg * Math.PI / 180) - p.y * Math.sin(deg * Math.PI / 180), y: p.x * Math.sin(deg * Math.PI / 180) + p.y * Math.cos(deg * Math.PI / 180) + 2 }));
r = sketchToOutline(walk(tilt(rect(3, 1, 4, 3), 6), 0.04));
ok("a rectangle drawn at a slight angle is straightened", r.ok && r.points.length === 4 && new Set(r.points.map((p) => p.x)).size === 2 && new Set(r.points.map((p) => p.y)).size === 2, r);
// L shape
const L: P[] = [{ x: 1, y: 1 }, { x: 5, y: 1 }, { x: 5, y: 3 }, { x: 3, y: 3 }, { x: 3, y: 5 }, { x: 1, y: 5 }];
r = sketchToOutline(walk(L, 0.05));
ok("an L-shaped room keeps its six corners", r.ok && r.points.length === 6, r);
ok("and its area is about right (12 m2)", r.ok && Math.abs(polygonArea(r.points) - 12) < 1.5, r.ok && polygonArea(r.points));
// the stroke does not end exactly where it started
const open = walk(rect(1, 1, 3, 3), 0.03).slice(0, -6);
r = sketchToOutline(open);
ok("a stroke that stops just short is still closed", r.ok && r.points.length === 4, r);
// open line, tiny, tiny stroke, huge
r = sketchToOutline(walk([{ x: 1, y: 1 }, { x: 5, y: 1 }, { x: 5, y: 4 }], 0.03, false));
ok("an open line is not a room, and says why", !r.ok && /not closed/.test(r.reason), r);
r = sketchToOutline(walk(rect(1, 1, 0.3, 0.3), 0.005));
ok("a tiny scribble is refused", !r.ok && /small/.test(r.reason), r);
r = sketchToOutline([{ x: 1, y: 1 }, { x: 1.1, y: 1 }, { x: 1.2, y: 1 }]);
ok("a few points are refused", !r.ok);
r = sketchToOutline(walk(rect(0, 0, 40, 5), 0.1));
ok("a stroke over 30 m is refused", !r.ok && /30 m/.test(r.reason), r);
// figure of eight crosses itself
const eight: P[] = []; for (let i = 0; i <= 80; i++) { const t = (i / 80) * 2 * Math.PI; eight.push({ x: 4 + 2 * Math.sin(t), y: 4 + 1.5 * Math.sin(2 * t) }); }
r = sketchToOutline(eight);
ok("a figure of eight is refused, not turned into a broken room", !r.ok, r);
// a hand-drawn circle gives a usable many-sided room
const circle: P[] = []; for (let i = 0; i <= 60; i++) { const t = (i / 60) * 2 * Math.PI; circle.push(jitter({ x: 5 + 2 * Math.cos(t), y: 5 + 2 * Math.sin(t) }, 0.05)); }
r = sketchToOutline(circle);
ok("a circle becomes a valid polygon with at least 5 corners", r.ok && r.points.length >= 5 && r.points.length <= 20, r);
// never negative coordinates, never NaN
r = sketchToOutline(walk(rect(0.05, 0.05, 3, 3), 0.1));
ok("no coordinate is negative or not a number", r.ok && r.points.every((p) => p.x >= 0 && p.y >= 0 && Number.isFinite(p.x) && Number.isFinite(p.y)), r);
r = sketchToOutline([{ x: NaN, y: 1 }, ...walk(rect(1, 1, 3, 3), 0.02)]);
ok("a bad point in the stroke is skipped, not fatal", r.ok);
ok("path length adds up", Math.abs(pathLength([{ x: 0, y: 0 }, { x: 3, y: 4 }]) - 5) < 1e-9);
// every success is always a valid room outline
let allValid = true; for (let k = 0; k < 40; k++) { const w = 1.5 + rnd() * 6, h = 1.5 + rnd() * 6; const out = sketchToOutline(walk(rect(1 + rnd() * 3, 1 + rnd() * 3, w, h), 0.03 + rnd() * 0.06)); if (out.ok && (out.points.length < 3 || polygonArea(out.points) < 0.5 * w * h * 0.5)) allValid = false; if (!out.ok) allValid = false; }
ok("forty random shaky rooms all come out valid", allValid);
console.log(`\npenSketch: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
