// A licence as a bar: where today sits between the start and the end. Pure maths for the picture on a property page.
export type Timeline = { pct: number; label: string; tone: "calm" | "notice" | "attention"; total: number | null; left: number };
const DAY = 86_400_000;
export function timelineView(start: Date | null, end: Date | null, now = new Date()): Timeline | null {
  if (!end || Number.isNaN(end.getTime())) return null;
  const left = Math.ceil((end.getTime() - now.getTime()) / DAY);
  const total = start && !Number.isNaN(start.getTime()) && end > start ? Math.round((end.getTime() - start.getTime()) / DAY) : null;
  let pct = total ? ((now.getTime() - start!.getTime()) / (end.getTime() - start!.getTime())) * 100 : left <= 0 ? 100 : Math.max(0, 100 - (left / 1826) * 100); // no start date: assume a 5 year licence
  pct = Math.min(100, Math.max(0, pct));
  const years = (d: number) => (d >= 700 ? `${(d / 365).toFixed(1).replace(/\.0$/, "")} years` : d >= 60 ? `${Math.round(d / 30)} months` : `${d} days`);
  if (left < 0) return { pct: 100, label: `Ended ${years(-left)} ago`, tone: "attention", total, left };
  if (left === 0) return { pct: 100, label: "Ends today", tone: "attention", total, left };
  return { pct, label: `${years(left)} left`, tone: left <= 30 ? "attention" : left <= 90 ? "notice" : "calm", total, left };
}
