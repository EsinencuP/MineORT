import { describe, expect, it } from "vitest";
import { layerOf } from "./layers";

const marker = { kind: "point", icon: "house", visibility: "public" };

describe("layers of the map", () => {
  it("puts every marker into one layer", () => {
    expect(layerOf(marker, undefined)).toBe("places");
    expect(layerOf(marker, "builds")).toBe("builds");
    expect(layerOf({ ...marker, icon: "portal" }, undefined)).toBe("transport");
    expect(layerOf({ ...marker, icon: "station" }, undefined)).toBe(
      "transport",
    );
    expect(layerOf({ ...marker, icon: "portal" }, "events")).toBe("events");
    expect(layerOf({ ...marker, icon: "witch_hut" }, undefined)).toBe("nature");
    expect(layerOf({ ...marker, icon: "cherry" }, undefined)).toBe("nature");
    expect(layerOf({ ...marker, kind: "route" }, undefined)).toBe("projects");
  });
  it("keeps private notes apart from public places", () => {
    expect(layerOf({ ...marker, visibility: "private" }, "builds")).toBe(
      "mine",
    );
    expect(layerOf({ ...marker, visibility: "guild" }, undefined)).toBe(
      "guild",
    );
  });
});
