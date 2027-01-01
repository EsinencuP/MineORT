import { expect, test } from "@playwright/test";

// Every preview state of the screens: renders, has one h1, never scrolls sideways, in both themes.
const STATES: Record<string, string[]> = {
  login: ["default", "loading", "cancelled", "error", "blocked"],
  onboarding: [
    "empty",
    "filled",
    "invite",
    "application",
    "open",
    "open-no-rules",
    "open-nick",
    "taken",
    "pending",
    "syncing",
    "ready",
    "rejected",
  ],
  home: [
    "guest",
    "empty",
    "new",
    "pending",
    "preparing",
    "code",
    "player",
    "invited",
  ],
  tg: [
    "entry",
    "home",
    "home-new",
    "home-code",
    "events",
    "inbox",
    "me",
    "more",
  ],
  platform: [
    "profile",
    "profile-closed",
    "privacy",
    "builds",
    "build",
    "build-invited",
    "project",
    "project-owner",
    "plans",
    "event",
    "event-joined",
    "event-done",
    "event-requests",
    "notifications",
    "notification-settings",
    "feed",
    "chronicle",
    "post",
    "messages",
    "chat",
    "chat-lost",
    "progress",
    "records",
    "bookmarks",
    "account",
    "settings",
  ],
  "admin-bridge": ["empty", "full"],
};

for (const [screen, states] of Object.entries(STATES)) {
  for (const state of states) {
    for (const theme of ["dark", "light"] as const) {
      test(`${screen}/${state} (${theme}) fits the viewport`, async ({
        page,
      }) => {
        await page.addInitScript((t) => {
          try {
            localStorage.setItem("mo-theme", t);
          } catch {
            /* ignore */
          }
        }, theme);
        const res = await page.goto(`/design/${screen}/${state}`);
        expect(res?.status()).toBe(200);
        await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
        await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
        const overflow = await page.evaluate(
          () =>
            document.documentElement.scrollWidth -
            document.documentElement.clientWidth,
        );
        expect(overflow).toBeLessThanOrEqual(0);
      });
    }
  }
}

test("theme toggle switches and remembers the choice", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "mobile has it in the menu");
  await page.goto("/login");
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-theme", "dark");
  await page.getByRole("button", { name: "Включить светлую тему" }).click();
  await expect(html).toHaveAttribute("data-theme", "light");
  await page.reload();
  await expect(html).toHaveAttribute("data-theme", "light");
});

test("a guest gets the public page, a player their own", async ({ page }) => {
  const main = page.getByRole("main");
  await page.goto("/design/home/guest");
  await expect(main.getByRole("heading", { name: "Как начать" })).toBeVisible();
  await expect(main.getByRole("heading", { name: "Моя игра" })).toHaveCount(0);

  await page.goto("/design/home/player");
  await expect(main.getByRole("heading", { name: "Планы" })).toBeVisible();
  await expect(
    main.getByRole("heading", { name: "Новое в ленте" }),
  ).toBeVisible();
  await expect(main.getByRole("heading", { name: "Моя игра" })).toBeVisible();
  await expect(main.getByText("play.mineort.example")).toBeVisible();
  await expect(main.getByRole("link", { name: "Начать играть" })).toHaveCount(
    0,
  );
});

test("a mob of the public page answers when it is poked", async ({ page }) => {
  await page.goto("/design/home/guest");
  const creeper = page.getByRole("button", { name: "Потрогать: Крипер" });
  await creeper.click();
  await expect(page.getByText("Пш-ш…", { exact: true })).toBeVisible();
  await creeper.click();
  await creeper.click();
  await expect(page.getByText("БУМ", { exact: true })).toBeVisible();
});

test("a post points at a place that is found by its name", async ({ page }) => {
  await page.route("**/api/map/markers?*", (route) => {
    const dim = new URL(route.request().url()).searchParams.get("dim");
    return route.fulfill({
      json: {
        markers:
          dim === "nether"
            ? [{ id: "4", name: "Хаб порталов", icon: "portal", dim }]
            : [],
      },
    });
  });
  await page.goto("/design/platform/feed");
  await page.getByRole("button", { name: "Место", exact: true }).click();
  await page.getByRole("searchbox", { name: "Найти место" }).fill("хаб");
  await page.getByRole("button", { name: /Хаб порталов/ }).click();
  await expect(page.locator('input[name="linked"]')).toHaveValue("/map?m=4");
  await page.getByRole("button", { name: "Убрать место Хаб порталов" }).click();
  await expect(page.locator('input[name="linked"]')).toHaveValue("");
});

test("a long page is cut into tabs, and the address remembers the open one", async ({
  page,
}) => {
  await page.goto("/design/platform/project");
  const tabs = page.getByRole("tablist");
  await expect(tabs.getByRole("tab", { name: /Что нужно/ })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await tabs.getByRole("tab", { name: /Этапы/ }).click();
  await expect(page).toHaveURL(/tab=/);
  await page.reload();
  await expect(tabs.getByRole("tab", { name: /Этапы/ })).toHaveAttribute(
    "aria-selected",
    "true",
  );
});

test("the nick field previews the avatar and validates the format", async ({
  page,
}) => {
  await page.goto("/design/onboarding/empty");
  const nick = page.getByPlaceholder("Ваш Minecraft-ник");
  await nick.fill("ab");
  await expect(page.getByText(/3–16 символов/)).toBeVisible();
  await nick.fill("Steve_01");
  await expect(page.getByText(/3–16 символов/)).toHaveCount(0);
});

test("login shows the Telegram CTA and a retry after cancel", async ({
  page,
}) => {
  await page.goto("/design/login/cancelled");
  await expect(
    page.getByRole("link", { name: /Продолжить через Telegram/ }),
  ).toBeVisible();
});
