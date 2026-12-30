import { describe, expect, it } from "vitest";
import { phaseOf, skyLight } from "./world-time";

describe("the time of the world", () => {
  it("knows the part of the day", () => {
    expect(phaseOf(0)).toBe("dawn");
    expect(phaseOf(6_000)).toBe("day");
    expect(phaseOf(12_500)).toBe("dusk");
    expect(phaseOf(18_000)).toBe("night");
    expect(phaseOf(23_500)).toBe("dawn");
  });

  it("keeps the sun by day and the moon by night inside the picture", () => {
    expect(skyLight(6_000).moon).toBe(false);
    expect(skyLight(18_000).moon).toBe(true);
    // the sun crosses midnight of the counter on its way up
    expect(skyLight(23_900)).toEqual({ ...skyLight(23_900), moon: false });
    for (let ticks = 0; ticks < 24_000; ticks += 100) {
      const { left, top } = skyLight(ticks);
      expect(left).toBeGreaterThanOrEqual(42);
      expect(left).toBeLessThanOrEqual(92);
      expect(top).toBeGreaterThanOrEqual(10);
      expect(top).toBeLessThanOrEqual(56);
    }
  });
});
