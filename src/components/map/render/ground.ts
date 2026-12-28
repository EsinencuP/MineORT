// Everything under the markers: the theme's sheet, the pictures of the world, the chunk grid and the
// darker edges. MapView.drawBackground, drawTiles, drawGrid and MapScreen.vignette of AtlasMap.

import type { AtlasTheme } from "../atlas-theme";
import {
  REGION_BLOCKS,
  screenToWorld,
  visibleRegions,
  worldToScreen,
} from "../camera";
import type { View } from "../sketch";
import type { TileStore } from "../tiles";

export class Ground {
  /** the theme's sheet, null until it has loaded */
  sheet: HTMLImageElement | null = null;
  private pattern: { of: HTMLImageElement; fill: CanvasPattern } | null = null;

  draw(
    ctx: CanvasRenderingContext2D,
    { camera: c, viewport, g }: View,
    dpr: number,
    theme: AtlasTheme,
    tiles: TileStore,
  ) {
    const { width: w, height: h } = viewport;
    ctx.imageSmoothingEnabled = false;

    // one texel of the sheet per GUI pixel, moving with the map
    if (this.sheet?.complete && this.sheet.naturalWidth) {
      if (this.pattern?.of !== this.sheet)
        this.pattern = {
          of: this.sheet,
          fill: ctx.createPattern(this.sheet, "repeat")!,
        };
      const { fill } = this.pattern;
      fill.setTransform(
        new DOMMatrix().translate(-c.x * c.scale, -c.z * c.scale).scale(g),
      );
      ctx.fillStyle = fill;
    } else {
      ctx.fillStyle = theme.cream;
    }
    ctx.fillRect(0, 0, w, h);

    // one pixel per block, sharp when a block is a pixel or more on screen and averaged when it is
    // smaller, so a far view stays calm instead of shimmering
    ctx.imageSmoothingEnabled = c.scale * dpr < 1;
    ctx.imageSmoothingQuality = "high";
    const snap = (v: number) => Math.round(v * dpr) / dpr;
    const side = REGION_BLOCKS * c.scale;
    for (const { rx, rz } of visibleRegions(c, viewport)) {
      const img = tiles.picture(rx, rz);
      if (!img) continue;
      const [sx, sz] = worldToScreen(
        c,
        viewport,
        rx * REGION_BLOCKS,
        rz * REGION_BLOCKS,
      );
      const [x, z] = [snap(sx), snap(sz)];
      ctx.drawImage(img, x, z, snap(sx + side) - x, snap(sz + side) - z);
    }
    ctx.imageSmoothingEnabled = false;

    // a faint chunk grid from zoom 3
    const zoom = c.scale / g;
    if (zoom >= 3) {
      ctx.fillStyle = theme.ink + (zoom >= 6 ? "22" : "16");
      const [wx0, wz0] = screenToWorld(c, viewport, 0, 0);
      const [wx1, wz1] = screenToWorld(c, viewport, w, h);
      for (let bx = Math.floor(wx0 / 16) * 16; bx < wx1; bx += 16)
        ctx.fillRect(Math.round(worldToScreen(c, viewport, bx, 0)[0]), 0, g, h);
      for (let bz = Math.floor(wz0 / 16) * 16; bz < wz1; bz += 16)
        ctx.fillRect(0, Math.round(worldToScreen(c, viewport, 0, bz)[1]), w, g);
    }

    // ten bands of two GUI pixels on each edge
    for (let i = 0; i < 10; i++) {
      const alpha = (10 - i) * 7;
      ctx.fillStyle = theme.vignette + alpha.toString(16).padStart(2, "0");
      const b = 2 * g;
      ctx.fillRect(0, i * b, w, b);
      ctx.fillRect(0, h - i * b - b, w, b);
      ctx.fillRect(i * b, 0, b, h);
      ctx.fillRect(w - i * b - b, 0, b, h);
    }
  }
}
