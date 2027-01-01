import { describe, expect, it, vi } from "vitest";

vi.mock("next/server", () => ({ connection: async () => {} }));

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

import { flagGuard, isEnabled, requireFlag, WAVE_FLAGS } from "./flags";
import { ACCOUNT, MENU, pagesOf, visibleAccount, visibleMenu } from "./menu";
import { activeIndex } from "./nav/active";

describe("flags", () => {
  it("is off by default and on when the env var is set", () => {
    expect(isEnabled("ff_p1a", {})).toBe(false);
    expect(isEnabled("ff_p1a", { FF_P1A: "true" })).toBe(true);
    expect(isEnabled("ff_p1b", { FF_P1B: "1" })).toBe(true);
    expect(isEnabled("ff_p1c", { FF_P1C: "false" })).toBe(false);
    expect(isEnabled(undefined, {})).toBe(true);
  });

  it("module flag needs its wave flag", () => {
    expect(isEnabled("ff_p1b_guilds", { FF_P1B_GUILDS: "true" })).toBe(false);
    expect(
      isEnabled("ff_p1b_guilds", { FF_P1B_GUILDS: "true", FF_P1B: "true" }),
    ).toBe(true);
  });

  it("invitations are off until asked for, and need no wave", () => {
    expect(isEnabled("ff_invitations", {})).toBe(false);
    expect(isEnabled("ff_invitations", { FF_INVITATIONS: "true" })).toBe(true);
  });

  it("route handler guard answers 404 when off, passes when on", () => {
    expect(flagGuard("ff_p1c", {})?.status).toBe(404);
    expect(flagGuard("ff_p1c", { FF_P1C: "true" })).toBeNull();
  });

  it("page guard throws notFound when off", async () => {
    await expect(requireFlag("ff_p1c")).rejects.toThrow("NEXT_NOT_FOUND");
  });
});

describe("menu", () => {
  const every = [...MENU, ...pagesOf(MENU), ...ACCOUNT];
  const on = Object.fromEntries(
    [...WAVE_FLAGS, ...every.map((i) => i.flag)].flatMap((flag) =>
      flag ? [[flag.toUpperCase(), "true"]] : [],
    ),
  );
  const pages = (env: Record<string, string>) => [
    ...pagesOf(visibleMenu(env)),
    ...visibleAccount(env),
  ];

  it("shows only P0 blocks with every flag off", () => {
    expect(visibleMenu({}).map((b) => b.label)).toEqual(["Главная", "Помощь"]);
    expect(pages({}).map((i) => i.href)).toEqual([
      "/",
      "/start",
      "/guide",
      "/rules",
      "/dashboard?tab=settings",
    ]);
  });

  it("adds blocks as waves turn on", () => {
    const env = { FF_P1A: "true", FF_P1C: "true", FF_P1C_ATLAS: "true" };
    expect(visibleMenu(env).map((b) => b.label)).toEqual([
      "Главная",
      "Общение",
      "Планы",
      "Карта",
      "Игроки",
      "Помощь",
    ]);
  });

  it("keeps the talk without the polls while they are off", () => {
    const talk = visibleMenu({ FF_P1A: "true" }).find(
      (b) => b.label === "Общение",
    );
    expect(talk?.href).toBe("/social");
    expect(talk?.children?.map((i) => i.label)).toEqual(["Лента", "Галерея"]);
  });

  it("offers every page once and four of them in the phone bar", () => {
    const items = pages(on);
    expect(items).toHaveLength(pagesOf(MENU).length + ACCOUNT.length);
    expect(new Set(items.map((i) => i.href)).size).toBe(items.length);
    expect(items.flatMap((i) => i.dock ?? [])).toEqual([
      "Главная",
      "Лента",
      "Планы",
      "Карта",
    ]);
  });

  it("does not offer what the owner took away", () => {
    const hrefs = pages(on).map((i) => i.href);
    for (const gone of [
      "/wiki",
      "/map/collections",
      "/social/builds",
      "/social/chronicle",
    ])
      expect(hrefs).not.toContain(gone);
  });

  it("marks the page of the block a detail page belongs to", () => {
    const items = pages(on);
    const at = (path: string) => {
      const [pathname, query] = path.split("?");
      return items[activeIndex(items, pathname, new URLSearchParams(query))]
        ?.label;
    };
    expect(at("/social/post/1")).toBe("Лента");
    expect(at("/social/builds/1")).toBe("Галерея");
    expect(at("/social/calendar/1/edit")).toBe("Планы");
    expect(at("/social/projects/1")).toBe("Планы");
    expect(at("/guilds/masons")).toBe("Игроки");
    expect(at("/dashboard/notifications/settings")).toBe("Настройки");
    expect(at("/dashboard/privacy")).toBe("Настройки");
    expect(at("/dashboard?tab=settings")).toBe("Настройки");
    expect(at("/login")).toBeUndefined();
  });
});
