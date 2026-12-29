import { describe, expect, it } from "vitest";
import { firstPath, isTab, startPath, tabOf, TABS } from "./paths";

const ID = "0f0f0f0f-1111-4222-8333-444444444444";
const tab = (path: string) => TABS[tabOf(path)]?.label;

describe("links that open the Mini App", () => {
  it("lead to the page of an object", () => {
    expect(startPath(`event_${ID}`)).toBe(`/social/calendar/${ID}`);
    expect(startPath(`marker_${ID}`)).toBe(`/map?m=${ID}`);
    expect(startPath("wiki_cherry_grove")).toBe("/wiki/cherry_grove");
    expect(startPath("player_Steve_01")).toBe("/players/Steve_01");
    expect(startPath("events")).toBe("/tg/events");
  });

  it("ignore what is not a link of ours", () => {
    for (const bad of [
      "",
      null,
      "event_1",
      "constructor",
      "toString_x",
      `event_${ID}/../admin`,
      "https://evil.test",
      "wiki_../admin",
    ])
      expect(startPath(bad)).toBeNull();
  });

  it("prefer the page a button names and stay on the site", () => {
    expect(firstPath("?to=%2Fwiki%3Fq%3D1", `event_${ID}`)).toBe("/wiki?q=1");
    expect(firstPath("", "map")).toBe("/map");
    expect(firstPath("?to=%2Ftg", null)).toBeNull();
    expect(firstPath("?to=https%3A%2F%2Fevil.test", null)).toBe("/dashboard");
    expect(firstPath("", undefined)).toBeNull();
  });
});

describe("tabs", () => {
  it("mark the section a page of the platform belongs to", () => {
    expect(tab("/tg")).toBe("Главная");
    expect(tab(`/social/calendar/${ID}`)).toBe("События");
    expect(tab("/social/builds")).toBe("Ещё");
    expect(tab("/dashboard/notifications/settings")).toBe("Входящие");
    expect(tab("/dashboard/privacy")).toBe("Профиль");
    expect(tab("/wiki/plains")).toBe("Ещё");
  });

  it("are the only pages without a way back", () => {
    expect(isTab("/tg/me")).toBe(true);
    expect(isTab("/social/calendar")).toBe(false);
  });
});
