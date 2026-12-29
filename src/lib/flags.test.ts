import { describe, expect, it, vi } from "vitest";

vi.mock("next/server", () => ({ connection: async () => {} }));

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

import { flagGuard, isEnabled, requireFlag, WAVE_FLAGS } from "./flags";
import { MENU, visibleMenu } from "./menu";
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

  it("route handler guard answers 404 when off, passes when on", () => {
    expect(flagGuard("ff_p1c", {})?.status).toBe(404);
    expect(flagGuard("ff_p1c", { FF_P1C: "true" })).toBeNull();
  });

  it("page guard throws notFound when off", async () => {
    await expect(requireFlag("ff_p1c")).rejects.toThrow("NEXT_NOT_FOUND");
  });
});

describe("menu", () => {
  const on = Object.fromEntries(
    [...WAVE_FLAGS, ...MENU.flatMap((b) => [b, ...(b.children ?? [])])].flatMap(
      (i) => {
        const flag = typeof i === "string" ? i : i.flag;
        return flag ? [[flag.toUpperCase(), "true"]] : [];
      },
    ),
  );
  const pages = (env: Record<string, string>) =>
    visibleMenu(env).flatMap((b) => b.children);

  it("shows only P0 blocks with every flag off", () => {
    expect(visibleMenu({}).map((b) => b.label)).toEqual([
      "Главная",
      "Помощь",
      "Кабинет",
    ]);
    expect(pages({}).map((i) => i.href)).toEqual([
      "/",
      "/start",
      "/guide",
      "/rules",
      "/dashboard",
      "/dashboard?tab=settings",
    ]);
  });

  it("adds blocks as waves turn on", () => {
    const env = { FF_P1A: "true", FF_P1C: "true", FF_P1C_ATLAS: "true" };
    const labels = visibleMenu(env).map((b) => b.label);
    expect(labels).toEqual(
      expect.arrayContaining(["Общение", "Игроки", "Карта"]),
    );
  });

  it("opens the first page of a block that is switched on", () => {
    const plans = visibleMenu({ FF_P1A: "true" }).find(
      (b) => b.label === "Планы",
    );
    expect(plans?.href).toBe("/social/projects");
    expect(plans?.children.map((i) => i.label)).toEqual(["Проекты"]);
  });

  it("offers every page once and four of them in the phone bar", () => {
    const items = pages(on);
    expect(items).toHaveLength(MENU.flatMap((b) => b.children).length);
    expect(new Set(items.map((i) => i.href)).size).toBe(items.length);
    expect(items.flatMap((i) => i.dock ?? [])).toEqual([
      "Главная",
      "Лента",
      "События",
      "Карта",
    ]);
    // the owner took builds out of the menu
    expect(items.some((i) => i.href === "/social/builds")).toBe(false);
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
    expect(at("/social/calendar/1/edit")).toBe("События");
    expect(at("/guilds/masons")).toBe("Гильдии");
    expect(at("/dashboard/notifications/settings")).toBe("Настройки");
    expect(at("/dashboard/privacy")).toBe("Настройки");
    expect(at("/dashboard?tab=settings")).toBe("Настройки");
    expect(at("/login")).toBeUndefined();
  });
});
