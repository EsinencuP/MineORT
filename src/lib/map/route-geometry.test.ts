import { describe, expect, it } from "vitest";
import { routeLength, routeStart } from "./route-geometry";
import type { TrailPoint } from "./trail-geometry";

const route: TrailPoint[][] = [
  [
    [0, 0],
    [10, 0],
    [10, 10],
  ],
  [
    [50, 0],
    [70, 0],
  ],
];
const length = (parts: TrailPoint[][]) =>
  parts.reduce((sum, part) => sum + routeLength(part), 0);

describe("the finished part of a route", () => {
  it("is cut inside a stretch, by length and not by the number of points", () => {
    expect(routeStart(route, 0.125)).toEqual([
      [
        [0, 0],
        [5, 0],
      ],
    ]);
  });
  it("goes on over a gap without counting it", () => {
    expect(routeStart(route, 0.75)).toEqual([
      route[0],
      [
        [50, 0],
        [60, 0],
      ],
    ]);
  });
  it("is nothing at 0 and everything at 1 and above", () => {
    expect(routeStart(route, 0)).toEqual([]);
    expect(length(routeStart(route, 1))).toBeCloseTo(length(route));
    expect(length(routeStart(route, 3))).toBeCloseTo(length(route));
  });
});
