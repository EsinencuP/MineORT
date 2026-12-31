import type { Dim } from "@/lib/map/dims";
import {
  TRAIL_TELEPORT_BLOCKS,
  type TrailHistory,
  type TrailSample,
} from "@/lib/map/trail-geometry";
import type { Camera, Viewport } from "../camera";
import type { Dot } from "../players";

/** A path is rubbed out from its far end after this long, so it follows the player like a snake. */
export const TAIL_MS = 3 * 60_000;
/** With a longer silence between two points nobody knows the way between them. */
const SILENCE_MS = 30_000;
/** In screen pixels. The round ends of a dash add its width to its length. */
const WIDTH = 5;
const DASH = [11, 13];

/**
 * The line is drawn from the middle of one step to the middle of the next, bent around the point
 * between them. `run` is the length of the line at the middle of the step that ends in this point:
 * the dashes are counted from it, so they lie still on the ground while the far end goes away.
 */
type Node = { x: number; z: number; at: number; run: number };

const keyOf = (n: Node) => `${n.at}:${n.x}:${n.z}`;
const step = (a: Node, b: Node) => Math.hypot(b.x - a.x, b.z - a.z);

/** Adds a point to the end of a path. */
function extend(path: Node[], [x, z, at]: TrailSample) {
  const node = { x, z, at, run: 0 };
  const last = path.at(-1);
  if (last) {
    const before = path.at(-2);
    const half = step(last, node) / 2;
    if (!before) node.run = last.run + half;
    else {
      // the length of the bend: between its chord and its two sides
      const sides = step(before, last) / 2 + half;
      node.run = last.run + (step(before, node) + sides) / 3;
    }
  }
  path.push(node);
}

/** The paths behind the players: what the server remembers, then what was seen while the map is open. */
export class TrailLayer {
  private nickname: string | null = null;
  private history: { dim: Dim; tracks: { mine: boolean; path: Node[] }[] } = {
    dim: "overworld",
    tracks: [],
  };
  private live: { name: string; dim: Dim; path: Node[] }[] = [];
  /** The live positions are complete from this moment on; the history covers the time before it. */
  private since = Infinity;
  private heard = -Infinity;
  /** How far the server's clock is ahead of this computer's. */
  private ahead = 0;

  replace(dim: Dim, { nickname, now, tracks }: TrailHistory) {
    this.nickname = nickname;
    this.ahead = now - Date.now();
    const known = new Map<string, number>();
    for (const { path } of this.history.tracks)
      for (const node of path) known.set(keyOf(node), node.run);
    this.history = {
      dim,
      tracks: tracks.map(({ mine, points }) => {
        const path: Node[] = [];
        for (const point of points) extend(path, point);
        // the first point has lost its step, so the second one tells where the dashes were
        const same = path.slice(1).find((node) => known.has(keyOf(node)));
        const shift = same ? known.get(keyOf(same))! - same.run : 0;
        for (const node of path) node.run += shift;
        return { mine, path };
      }),
    };
  }

  /** Every message of the live map: where the players are now. */
  observe(dots: Iterable<Dot>) {
    for (const dot of dots) {
      const { name, dim, tx, tz, sampledAt: at } = dot;
      if (at > this.heard) {
        if (at - this.heard > SILENCE_MS) {
          this.live = [];
          this.since = at;
        }
        this.heard = at;
        this.ahead = at - Date.now();
      }
      const track = this.live.findLast((t) => t.name === name);
      const last = track?.path.at(-1);
      if (last && at <= last.at) continue;
      if (
        track &&
        last &&
        track.dim === dim &&
        at - last.at <= SILENCE_MS &&
        Math.hypot(tx - last.x, tz - last.z) <= TRAIL_TELEPORT_BLOCKS
      )
        extend(track.path, [tx, tz, at]);
      else {
        const path: Node[] = [];
        extend(path, [tx, tz, at]);
        this.live.push({ name, dim, path });
      }
    }
  }

  draw(
    ctx: CanvasRenderingContext2D,
    camera: Camera,
    viewport: Viewport,
    dim: Dim,
    colors: { own: string; peer: string },
  ) {
    const now = Date.now() + this.ahead;
    const oldest = now - TAIL_MS;
    this.live = this.live.filter(({ path }) => path.at(-1)!.at >= oldest);
    // the live map went quiet: the history is the only source again
    const until = now - this.heard > SILENCE_MS ? Infinity : this.since;

    const lines: { mine: boolean; path: Node[] }[] = this.live
      .filter((track) => track.dim === dim)
      .map(({ name, path }) => ({ mine: name === this.nickname, path }));
    if (this.history.dim === dim)
      for (const { mine, path } of this.history.tracks)
        lines.push({ mine, path: path.filter((node) => node.at < until) });

    ctx.save();
    ctx.translate(
      viewport.width / 2 - camera.x * camera.scale,
      viewport.height / 2 - camera.z * camera.scale,
    );
    ctx.scale(camera.scale, camera.scale);
    ctx.lineWidth = WIDTH / camera.scale;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.setLineDash(DASH.map((n) => n / camera.scale));
    // the player's own path lies on top
    for (const { mine, path } of lines.sort((a, b) => +a.mine - +b.mine)) {
      const first = path.findIndex((node) => node.at >= oldest);
      if (first < 0 || path.length < 2) continue;
      ctx.globalAlpha = mine ? 0.9 : 0.65;
      ctx.strokeStyle = mine ? colors.own : colors.peer;
      this.stroke(ctx, path, Math.max(first, 1));
    }
    ctx.restore();
  }

  /** Draws a path from the middle of the step that ends in the point `from`. */
  private stroke(ctx: CanvasRenderingContext2D, path: Node[], from: number) {
    const middle = (i: number): [number, number] => [
      (path[i - 1].x + path[i].x) / 2,
      (path[i - 1].z + path[i].z) / 2,
    ];
    ctx.lineDashOffset = path[from].run;
    ctx.beginPath();
    ctx.moveTo(...middle(from));
    for (let i = from; i < path.length - 1; i++)
      ctx.quadraticCurveTo(path[i].x, path[i].z, ...middle(i + 1));
    ctx.lineTo(path.at(-1)!.x, path.at(-1)!.z);
    ctx.stroke();
  }
}
