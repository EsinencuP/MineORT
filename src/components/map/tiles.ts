// The pictures of the world and the list of explored regions. Plain TypeScript, no React: the map
// view says what is on screen and is told when there is something new to paint.

import { visibleRegions, type Camera, type Viewport } from "./camera";
import type { Dim } from "@/lib/map/dims";

type Region = { rx: number; rz: number; version: number };
type Loaded = { version: number; img: HTMLImageElement; used: number };

const MAX_TILES = 48;
/** how far beyond the screen tiles are fetched, in screen pixels */
const MARGIN = 320;

export class TileStore {
  private dim: Dim = "overworld";
  private readonly loaded = new Map<string, Loaded>();
  private readonly pending = new Set<string>();
  private regions: Region[] = [];
  /** the viewport the list belongs to, and the tag of that answer */
  private listed = "";
  private etag = "";
  private request: AbortController | null = null;
  /** Middle of the explored world; null while nothing is explored or it is not known yet. */
  anchor: { rx: number; rz: number } | null = null;

  /** Switches to a dimension. Pictures already loaded stay for the way back. */
  open(dim: Dim) {
    this.close();
    this.dim = dim;
    this.regions = [];
    this.listed = this.etag = "";
    this.anchor = null;
  }

  close() {
    this.request?.abort();
  }

  /** The picture of a region of the open dimension, if it is here. */
  picture(rx: number, rz: number): HTMLImageElement | null {
    const tile = this.loaded.get(`${this.dim}:${rx}:${rz}`);
    if (!tile) return null;
    tile.used = Date.now();
    return tile.img;
  }

  /** Asks where the explored world is. Returns whether it is the made-up demo world. */
  async locate(signal?: AbortSignal): Promise<boolean> {
    const dim = this.dim;
    const res = await fetch(`/api/map/regions?dim=${dim}&anchor=1`, { signal });
    if (!res.ok) throw new Error(`map extent ${res.status}`);
    const body = (await res.json()) as {
      anchor: { rx: number; rz: number } | null;
      demo?: boolean;
    };
    if (dim === this.dim) this.anchor = body.anchor;
    return body.demo === true;
  }

  /**
   * Reads the regions near the screen and fetches the pictures that are missing or out of date.
   * Without `force` the server is asked only when the view has moved to other regions. Returns null
   * when nothing was asked or a newer request has taken over.
   */
  async show(
    camera: Camera,
    viewport: Viewport,
    onPicture: () => void,
    force = false,
  ): Promise<"ready" | "empty" | "error" | null> {
    const near = visibleRegions(camera, viewport, MARGIN);
    const low = near[0];
    const high = near.at(-1)!;
    const params = new URLSearchParams({
      dim: this.dim,
      minX: String(low.rx),
      minZ: String(low.rz),
      maxX: String(high.rx),
      maxZ: String(high.rz),
    });
    const wanted = params.toString();
    const same = this.listed === wanted;
    if (same && !force) {
      this.load(near, onPicture);
      return null;
    }
    this.listed = wanted;
    this.request?.abort();
    const controller = (this.request = new AbortController());
    try {
      const res = await fetch(`/api/map/regions?${params}`, {
        cache: "no-store",
        signal: controller.signal,
        headers: same && this.etag ? { "If-None-Match": this.etag } : {},
      });
      if (!res.ok && res.status !== 304) throw new Error(`index ${res.status}`);
      if (res.status !== 304) {
        const body = (await res.json()) as { regions: Region[] };
        if (controller.signal.aborted) return null;
        this.regions = body.regions;
        this.etag = res.headers.get("etag") ?? "";
      }
      this.load(near, onPicture);
      return this.regions.length || this.anchor ? "ready" : "empty";
    } catch {
      if (controller.signal.aborted) return null;
      this.listed = this.etag = "";
      return "error";
    }
  }

  private load(near: { rx: number; rz: number }[], onPicture: () => void) {
    const byKey = new Map(this.regions.map((r) => [`${r.rx}:${r.rz}`, r]));
    for (const { rx, rz } of near) {
      const region = byKey.get(`${rx}:${rz}`);
      const key = `${this.dim}:${rx}:${rz}`;
      if (!region) {
        // an administrator has cleared the map
        if (this.loaded.delete(key)) onPicture();
        continue;
      }
      const { version } = region;
      const wanted = `${key}:${version}`;
      if (this.loaded.get(key)?.version === version || this.pending.has(wanted))
        continue;
      this.pending.add(wanted);
      const img = new Image();
      img.onload = () => {
        this.pending.delete(wanted);
        this.loaded.set(key, { version, img, used: Date.now() });
        if (this.loaded.size > MAX_TILES) {
          const [oldest] = [...this.loaded].sort(
            (a, b) => a[1].used - b[1].used,
          )[0];
          this.loaded.delete(oldest);
        }
        onPicture();
      };
      img.onerror = () => this.pending.delete(wanted);
      img.src = `/api/map/tile?dim=${this.dim}&rx=${rx}&rz=${rz}&v=${version}`;
    }
  }
}
