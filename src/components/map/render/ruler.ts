// MapScreen.drawRuler of AtlasMap: the measured path, its points and the length of every part.

import { screenToWorld, worldToScreen } from "../camera";
import { dashedLine, drawLabel, fmtDistance, RED } from "../drawing";
import type { View } from "../sketch";

type Point = [number, number];

export function rulerText(p: Point[]): string {
  if (p.length === 0) return "";
  let total = 0;
  for (let i = 0; i + 1 < p.length; i++)
    total += Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]);
  const text = `Длина: ${fmtDistance(total)} бл. · точек: ${p.length}`;
  if (p.length < 2) return text;
  const dx = p[p.length - 1][0] - p[0][0];
  const dz = p[p.length - 1][1] - p[0][1];
  return `${text}   Напрямую: ${fmtDistance(Math.hypot(dx, dz))} (ΔX ${Math.round(dx)}, ΔZ ${Math.round(dz)})`;
}

/** @param cursor where the next point would go, null when the pointer is away */
export function drawRuler(
  ctx: CanvasRenderingContext2D,
  { camera, viewport, g }: View,
  points: Point[],
  cursor: Point | null,
  colors: { cream: string; ink: string; accentLight: string },
) {
  if (points.length === 0) return;
  const at = points.map((p) => worldToScreen(camera, viewport, p[0], p[1]));
  for (let i = 0; i + 1 < at.length; i++)
    dashedLine(ctx, at[i], at[i + 1], 2 * g, RED, 5 * g);
  if (cursor)
    dashedLine(ctx, at[at.length - 1], cursor, 1.5 * g, RED + "b0", 4 * g);
  for (const [x, y] of at) {
    ctx.fillStyle = colors.ink;
    ctx.fillRect(x - 3.5 * g, y - 3.5 * g, 7 * g, 7 * g);
    ctx.fillStyle = colors.accentLight;
    ctx.fillRect(x - 2 * g, y - 2 * g, 4 * g, 4 * g);
  }
  for (let i = 0; i + 1 < points.length; i++) {
    const [a, b] = [points[i], points[i + 1]];
    drawLabel(
      ctx,
      `${fmtDistance(Math.hypot(b[0] - a[0], b[1] - a[1]))} бл.`,
      (at[i][0] + at[i + 1][0]) / 2,
      (at[i][1] + at[i + 1][1]) / 2,
      g,
      colors,
    );
  }
  if (cursor) {
    const [wx, wz] = screenToWorld(camera, viewport, ...cursor);
    const last = points[points.length - 1];
    drawLabel(
      ctx,
      fmtDistance(Math.hypot(wx - last[0], wz - last[1])),
      cursor[0] + 12 * g,
      cursor[1] + 10 * g,
      g,
      colors,
    );
  }
}
