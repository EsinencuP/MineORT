// The player's own drawings: they live in this browser only, one list per dimension.

import {
  screenToWorld,
  worldToScreen,
  type Camera,
  type Viewport,
} from "./camera";
import {
  distanceTo,
  drawStroke,
  loadStrokes,
  PALETTE,
  RED,
  saveStrokes,
  type DrawTool,
  type Stroke,
} from "./drawing";

/** Where the map is on screen; `g` is the size of a GUI pixel. */
export type View = { camera: Camera; viewport: Viewport; g: number };

export class Sketch {
  tool: DrawTool = "pen";
  color = PALETTE[20];
  width = 2;
  private readonly lists = new Map<string, Stroke[]>();
  private readonly steps: (() => void)[] = [];
  private current: Stroke | null = null;
  private erased: Stroke[] = [];

  private strokes(dim: string) {
    let list = this.lists.get(dim);
    if (!list) this.lists.set(dim, (list = loadStrokes(dim)));
    return list;
  }

  /** Saves a change and remembers how to take it back. */
  private commit(dim: string, back: () => void) {
    const save = () => saveStrokes(dim, this.strokes(dim));
    this.steps.push(() => {
      back();
      save();
    });
    save();
  }

  begin(dim: string, view: View, mx: number, my: number) {
    if (this.tool === "eraser") {
      this.erased = [];
      this.erase(dim, view, mx, my);
      return;
    }
    const at = screenToWorld(view.camera, view.viewport, mx, my);
    this.current = {
      type: this.tool,
      color: this.color,
      width: this.width,
      pts: this.tool === "pen" ? at : [...at, ...at],
    };
  }

  move(dim: string, view: View, mx: number, my: number) {
    if (this.tool === "eraser") return this.erase(dim, view, mx, my);
    const s = this.current;
    if (!s) return;
    const [wx, wz] = screenToWorld(view.camera, view.viewport, mx, my);
    if (s.type !== "pen") {
      s.pts[2] = wx;
      s.pts[3] = wz;
      return;
    }
    const [lx, ly] = worldToScreen(
      view.camera,
      view.viewport,
      s.pts[s.pts.length - 2],
      s.pts[s.pts.length - 1],
    );
    if (Math.hypot(mx - lx, my - ly) >= 2 * view.g) s.pts.push(wx, wz);
  }

  /** Finishes the gesture. Returns whether a line was added. */
  end(dim: string, { camera, viewport, g }: View): boolean {
    const list = this.strokes(dim);
    if (this.tool === "eraser") {
      const removed = this.erased;
      this.erased = [];
      if (removed.length) this.commit(dim, () => list.push(...removed));
      return false;
    }
    const s = this.current;
    this.current = null;
    if (!s) return false;
    // a shape smaller than two pixels is a slip of the hand
    if (s.type !== "pen") {
      const [ax, ay] = worldToScreen(camera, viewport, s.pts[0], s.pts[1]);
      const [bx, by] = worldToScreen(camera, viewport, s.pts[2], s.pts[3]);
      if (Math.hypot(bx - ax, by - ay) <= 2 * g) return false;
    }
    list.push(s);
    this.commit(dim, () => {
      const i = list.indexOf(s);
      if (i >= 0) list.splice(i, 1);
    });
    return true;
  }

  /** Drops the line being drawn, for example when a second finger starts a pinch. */
  cancel() {
    this.current = null;
  }

  undo() {
    this.steps.pop()?.();
  }

  clear(dim: string) {
    const list = this.strokes(dim);
    const removed = list.splice(0);
    this.commit(dim, () => list.push(...removed));
  }

  private erase(dim: string, view: View, mx: number, my: number) {
    const list = this.strokes(dim);
    for (let i = list.length - 1; i >= 0; i--) {
      const s = list[i];
      const far = distanceTo(view.camera, view.viewport, s, mx, my);
      if (far <= (6 + s.width / 2) * view.g)
        this.erased.push(...list.splice(i, 1));
    }
  }

  /** @param all false while drawings are hidden: then only the line being drawn is shown */
  draw(ctx: CanvasRenderingContext2D, dim: string, view: View, all: boolean) {
    const lines = all ? [...this.strokes(dim)] : [];
    if (this.current) lines.push(this.current);
    for (const s of lines)
      drawStroke(ctx, view.camera, view.viewport, s, view.g);
  }

  drawEraser(ctx: CanvasRenderingContext2D, g: number, mx: number, my: number) {
    ctx.strokeStyle = RED;
    ctx.lineWidth = g;
    ctx.strokeRect(mx - 6 * g + g / 2, my - 6 * g + g / 2, 11 * g, 11 * g);
  }
}
