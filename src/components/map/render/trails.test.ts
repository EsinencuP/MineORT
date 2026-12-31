import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TrailSample } from "@/lib/map/trail-geometry";
import type { Dot } from "../players";
import { TAIL_MS, TrailLayer } from "./trails";

const NOW = 1_800_000_000_000;
const camera = { x: 0, z: 0, scale: 1 };
const viewport = { width: 0, height: 0 };

type Line = { from: number[]; to: number[]; color: string; offset: number };

/** What the layer draws: where each line starts and ends, and where its dashes are counted from. */
function drawn(layer: TrailLayer, dim: Dot["dim"] = "overworld") {
  const lines: Line[] = [];
  let from: number[] = [];
  let to: number[] = [];
  const ctx = {
    strokeStyle: "",
    lineDashOffset: 0,
    save() {},
    restore() {},
    translate() {},
    scale() {},
    setLineDash() {},
    beginPath() {},
    moveTo: (...p: number[]) => (from = p),
    quadraticCurveTo() {},
    lineTo: (...p: number[]) => (to = p),
    stroke() {
      lines.push({
        from,
        to,
        color: this.strokeStyle,
        offset: this.lineDashOffset,
      });
    },
  };
  layer.draw(
    ctx as unknown as CanvasRenderingContext2D,
    camera,
    viewport,
    dim,
    { own: "own", peer: "peer" },
  );
  return lines;
}

const dot = (name: string, x: number, more: Partial<Dot> = {}): Dot => ({
  name,
  dim: "overworld",
  x,
  z: 0,
  tx: x,
  tz: 0,
  facing: 0,
  seen: 0,
  sampledAt: Date.now(),
  ...more,
});
/** A straight walk along x: four blocks a second. */
const walk = (fromAgo: number, toAgo: number): TrailSample[] =>
  Array.from({ length: fromAgo - toAgo + 1 }, (_, i) => [
    (fromAgo - i) * -4,
    0,
    NOW - (fromAgo - i) * 1000,
  ]);
const history = (points: TrailSample[], mine = false) => ({
  nickname: "Me",
  now: Date.now(),
  tracks: [{ mine, points }],
});

describe("the paths behind the players", () => {
  beforeEach(() => void vi.useFakeTimers({ now: NOW }));
  afterEach(() => void vi.useRealTimers());

  it("rubs a path out from its far end until nothing is left", () => {
    const layer = new TrailLayer();
    layer.replace("overworld", history(walk(300, 0)));
    const tail = TAIL_MS / 1000;
    expect(drawn(layer)).toMatchObject([
      { from: [-4 * tail - 2, 0], to: [-0, 0] },
    ]);
    vi.setSystemTime(NOW + 60_000);
    expect(drawn(layer)[0].from[0]).toBe(-4 * (tail - 60) - 2);
    vi.setSystemTime(NOW + TAIL_MS + 1000);
    expect(drawn(layer)).toEqual([]);
  });

  it("keeps the dashes in place while the far end goes away", () => {
    const layer = new TrailLayer();
    layer.replace("overworld", history(walk(300, 120)));
    const [before] = drawn(layer);
    vi.setSystemTime(NOW + 20_000);
    // the next answer of the server starts later and knows more
    layer.replace("overworld", history(walk(280, 100)));
    const [after] = drawn(layer);
    expect(after.offset - before.offset).toBeCloseTo(
      after.from[0] - before.from[0],
    );
    expect(after.from[0]).toBeGreaterThan(before.from[0]);
  });

  it("follows everybody the live map shows and breaks at a teleport or another world", () => {
    const layer = new TrailLayer();
    layer.replace("overworld", history([]));
    for (let s = 0; s < 6; s++) {
      vi.setSystemTime(NOW + s * 1000);
      layer.observe([
        dot("Me", s * 4),
        dot("Peer", s < 3 ? s * 4 : 1000 + s * 4),
        dot("Miner", s * 4, { dim: s < 3 ? "overworld" : "nether" }),
      ]);
    }
    const lines = drawn(layer);
    expect(lines.filter((l) => l.color === "peer").map((l) => l.to[0])).toEqual(
      [8, 8, 1020],
    );
    expect(lines.at(-1)).toMatchObject({ color: "own", to: [20, 0] });
    expect(drawn(layer, "nether")).toHaveLength(1);
  });

  it("draws no stretch twice: the history ends where the live positions begin", () => {
    const layer = new TrailLayer();
    layer.observe([dot("Me", 0)]);
    vi.setSystemTime(NOW + 10_000);
    const later: TrailSample[] = [
      [4, 0, NOW + 1000],
      [40, 0, NOW + 10_000],
    ];
    layer.replace("overworld", history([...walk(60, 1), ...later], true));
    layer.observe([dot("Me", 40)]);
    expect(drawn(layer).map((l) => l.to[0])).toEqual([40, -4]);

    // without live positions the history is all there is
    vi.setSystemTime(NOW + 50_000);
    expect(drawn(layer).map((l) => l.to[0])).toContain(40);
  });

  it("goes by the server's clock when this computer's is wrong", () => {
    const layer = new TrailLayer();
    layer.replace("overworld", history(walk(300, 0)));
    const right = drawn(layer);
    vi.setSystemTime(NOW - 3_600_000);
    layer.replace("overworld", { ...history(walk(300, 0)), now: NOW });
    expect(drawn(layer)).toEqual(right);
  });
});
