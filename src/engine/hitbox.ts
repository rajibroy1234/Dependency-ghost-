import type { Point } from './tracer.ts';
const cross = (o: Point, a: Point, b: Point) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
export function convexHull(points: Point[]): Point[] {
  const sorted = [...new Map(points.map(p => [`${p.x},${p.y}`, p])).values()].sort((a, b) => a.x - b.x || a.y - b.y);
  if (sorted.length <= 2) return sorted;
  const lower: Point[] = [], upper: Point[] = [];
  for (const p of sorted) { while (lower.length >= 2 && cross(lower.at(-2)!, lower.at(-1)!, p) <= 0) lower.pop(); lower.push(p); }
  for (const p of [...sorted].reverse()) { while (upper.length >= 2 && cross(upper.at(-2)!, upper.at(-1)!, p) <= 0) upper.pop(); upper.push(p); }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}
export function normalizedHitbox(points: Point[], width: number, height: number) {
  const hull = convexHull(points);
  return { type: 'convex-polygon', coordinateSpace: 'normalized-0-to-1', points: hull.map(p => ({ x: Number((p.x / Math.max(1, width - 1)).toFixed(5)), y: Number((p.y / Math.max(1, height - 1)).toFixed(5)) })) };
}
