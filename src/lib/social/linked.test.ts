import { describe, expect, it } from "vitest";
import { linkedFrom } from "./linked";

const ID = "3f2b8c1e-0c4d-4a55-9d3e-7b1a2c3d4e5f";

describe("linkedFrom", () => {
  it("knows the pages a post can be about", () => {
    for (const [path, type] of [
      [`/map?m=${ID}`, "marker"],
      [`/map?m=${ID}&back=%2Fsocial`, "marker"],
      [`/social/calendar/${ID}`, "event"],
      [`/social/projects/${ID}?ok=joined`, "project"],
      [`/social/builds/${ID}`, "build"],
      [`/map/collections/${ID}`, "collection"],
      [`https://mineort.test/social/projects/${ID}`, "project"],
    ])
      expect(linkedFrom(path), path).toEqual({ type, id: ID });
  });

  it("takes nothing else", () => {
    for (const path of [
      "",
      "/map",
      "/social/projects/new",
      "/players/Kai",
      "/social/post/1",
    ])
      expect(linkedFrom(path), path).toBeNull();
  });
});
