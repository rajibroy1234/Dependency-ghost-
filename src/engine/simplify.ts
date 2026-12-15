import type { Point } from './tracer.ts';

function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x, dy = b.y - a.y;
  if (!dx && !dy) return Math.hypot(p.x - a.x, p.y - a.y);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}
export function simplifyRdp(points: Point[], epsilon: number): Point[] {
  if (points.length < 3) return points.slice();
  let max = 0, index = 0;
  for (let i = 1; i < points.length - 1; i++) { const d = distanceToSegment(points[i]!, points[0]!, points.at(-1)!); if (d > max) { max = d; index = i; } }
  if (max <= epsilon) return [points[0]!, points.at(-1)!];
  const left = simplifyRdp(points.slice(0, index + 1), epsilon), right = simplifyRdp(points.slice(index), epsilon);
  return [...left.slice(0, -1), ...right];
}
export function simplifyPaths(paths: Point[][], epsilon: number): Point[][] { return paths.map(path => simplifyRdp(path, epsilon)).filter(path => path.length > 1); }
export function quadraticPath(points: Point[]): string {
  if (!points.length) return '';
  if (points.length === 1) return `M ${points[0]!.x.toFixed(1)} ${points[0]!.y.toFixed(1)}`;
  let d = `M ${points[0]!.x.toFixed(1)} ${points[0]!.y.toFixed(1)}`;
  for (let i = 1; i < points.length - 1; i++) { const p = points[i]!, next = points[i + 1]!; d += ` Q ${p.x.toFixed(1)} ${p.y.toFixed(1)} ${((p.x + next.x) / 2).toFixed(1)} ${((p.y + next.y) / 2).toFixed(1)}`; }
  const last = points.at(-1)!; d += ` L ${last.x.toFixed(1)} ${last.y.toFixed(1)}`; return d;
}
