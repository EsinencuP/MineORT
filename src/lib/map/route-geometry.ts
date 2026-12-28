import type { TrailPoint } from "./trail-geometry";

export function routeLength(points: readonly TrailPoint[]) {
  let length = 0;
  for (let i = 1; i < points.length; i++) {
    const [x, z] = points[i];
    const [previousX, previousZ] = points[i - 1];
    length += Math.hypot(x - previousX, z - previousZ);
  }
  return length;
}

/** The part of a route from its start that makes up this share of its whole length, 0 to 1. */
export function routeStart(
  segments: readonly TrailPoint[][],
  share: number,
): TrailPoint[][] {
  let left =
    segments.reduce((sum, points) => sum + routeLength(points), 0) *
    Math.min(1, share);
  const start: TrailPoint[][] = [];
  for (const points of segments) {
    if (left <= 0) break;
    const part: TrailPoint[] = [points[0]];
    for (let i = 1; i < points.length && left > 0; i++) {
      const [x, z] = points[i - 1];
      const step = routeLength([points[i - 1], points[i]]);
      const t = step > left ? left / step : 1;
      part.push([x + (points[i][0] - x) * t, z + (points[i][1] - z) * t]);
      left -= step;
    }
    if (part.length > 1) start.push(part);
  }
  return start;
}
