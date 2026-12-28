import { beforeEach, describe, expect, it, vi } from "vitest";
import { loadStrokes } from "./drawing";
import { Sketch } from "./sketch";

const view = {
  camera: { x: 0, z: 0, scale: 1 },
  viewport: { width: 200, height: 200 },
  g: 1,
};
const line = (s: Sketch, dim: string, x: number) => {
  s.begin(dim, view, x, 10);
  s.move(dim, view, x, 90);
  return s.end(dim, view);
};

describe("drawings on the map", () => {
  beforeEach(() => {
    const saved = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => saved.get(k) ?? null,
      setItem: (k: string, v: string) => void saved.set(k, v),
    });
  });

  it("saves a line and takes it back", () => {
    const s = new Sketch();
    expect(line(s, "overworld", 50)).toBe(true);
    expect(loadStrokes("overworld")).toHaveLength(1);
    s.undo();
    expect(loadStrokes("overworld")).toHaveLength(0);
    s.undo(); // nothing left to take back
  });

  it("ignores a shape without a size", () => {
    const s = new Sketch();
    s.tool = "rect";
    s.begin("overworld", view, 50, 50);
    expect(s.end("overworld", view)).toBe(false);
    expect(loadStrokes("overworld")).toHaveLength(0);
  });

  it("brings erased and cleared lines back", () => {
    const s = new Sketch();
    line(s, "overworld", 50);
    line(s, "overworld", 150);
    s.tool = "eraser";
    s.begin("overworld", view, 50, 50);
    s.end("overworld", view);
    expect(loadStrokes("overworld")).toHaveLength(1);
    s.clear("overworld");
    expect(loadStrokes("overworld")).toHaveLength(0);
    s.undo();
    s.undo();
    expect(loadStrokes("overworld")).toHaveLength(2);
  });

  it("saves the step back in the dimension it was made in", () => {
    const s = new Sketch();
    line(s, "nether", 50);
    line(s, "end", 50);
    s.undo();
    s.undo();
    expect(loadStrokes("nether")).toHaveLength(0);
    expect(loadStrokes("end")).toHaveLength(0);
  });
});
