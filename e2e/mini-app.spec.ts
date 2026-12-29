import { expect, test, type Page } from "@playwright/test";

// The Mini App in a made-up window of Telegram: the script of Telegram and the sign-in are answered
// here, so the test needs neither the bot nor the network. Runs only where the flag is on.
const LAUNCH = "#tgWebAppData=user%3D1&tgWebAppVersion=8.0";

/** What the page asked Telegram to do, in order. */
const calls = (page: Page) =>
  page.evaluate(() => (window as unknown as { calls: string[] }).calls);

async function insideTelegram(
  page: Page,
  {
    start = "",
    status = 200,
    body = { changed: false } as object,
  }: { start?: string; status?: number; body?: object } = {},
) {
  await page.route("https://telegram.org/js/**", (route) =>
    route.fulfill({
      contentType: "text/javascript",
      body: `
        window.calls = [];
        const log = (name) => (...a) => window.calls.push([name, ...a.filter((x) => typeof x === "string")].join(" "));
        let back = [];
        window.pressBack = () => back.forEach((fn) => fn());
        window.Telegram = { WebApp: {
          initData: "hash=launch", initDataUnsafe: { start_param: ${JSON.stringify(start)} },
          colorScheme: "light", isVersionAtLeast: () => true,
          ready: log("ready"), expand: log("expand"), disableVerticalSwipes: log("noSwipes"),
          setHeaderColor: log("header"), setBackgroundColor: log("background"), setBottomBarColor: log("bottom"),
          onEvent() {}, offEvent() {}, openLink: log("openLink"), openTelegramLink: log("openTelegramLink"),
          BackButton: { show: log("backShow"), hide: log("backHide"),
            onClick: (fn) => back.push(fn), offClick: (fn) => { back = back.filter((x) => x !== fn) } },
          HapticFeedback: { selectionChanged() {}, notificationOccurred: log("haptic") },
        } };`,
    }),
  );
  await page.route("**/api/auth/telegram/miniapp", (route) =>
    route.fulfill({ status, json: body }),
  );
  await page.route("**/api/notifications/unread", (route) =>
    route.fulfill({ json: { unread: 5 } }),
  );
}

test.beforeEach(async ({ request }) => {
  const on = (await request.get("/tg")).status() === 200;
  test.skip(!on, "FF_TELEGRAM_MINIAPP is off");
});

test("a page of the site takes the look of the app", async ({ page }) => {
  await insideTelegram(page);
  await page.goto(`/rules${LAUNCH}`);
  const dock = page.getByRole("navigation", { name: "Разделы приложения" });
  await expect(dock).toContainText("5");
  await expect(page.locator(".site-chrome").first()).toBeHidden();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect
    .poll(() => calls(page))
    .toEqual(
      expect.arrayContaining(["ready", "expand", "noSwipes", "backShow"]),
    );

  // the look stays after a reload, when the address has no data of Telegram any more
  await page.goto("/rules");
  await expect(page.locator("html")).toHaveAttribute("data-app", "tg");

  // there is nothing before this page, so "Назад" opens the start of the app
  await expect.poll(() => calls(page)).toContain("backShow");
  await page.evaluate(() =>
    (window as unknown as { pressBack(): void }).pressBack(),
  );
  await expect(page).toHaveURL(/\/tg$/);
  await expect.poll(() => calls(page)).toContain("backHide");
});

test("a link that opened the app leads to its page", async ({ page }) => {
  await insideTelegram(page, { start: "events", body: { changed: true } });
  await page.goto(`/tg?to=%2Frules${LAUNCH}`);
  await expect(page).toHaveURL(/\/rules$/);
});

test("other sites open outside of the app", async ({ page }) => {
  await insideTelegram(page);
  await page.goto(`/rules${LAUNCH}`);
  await expect.poll(() => calls(page)).toContain("ready");
  await page.evaluate(() => {
    for (const [id, href] of [
      ["away", "https://example.org/x"],
      ["chat", "https://t.me/x"],
    ]) {
      const link = document.createElement("a");
      Object.assign(link, { id, href, textContent: id });
      document.querySelector("main")!.prepend(link);
    }
  });
  await page.click("#away");
  await page.click("#chat");
  expect(await calls(page)).toEqual(
    expect.arrayContaining([
      "openLink https://example.org/x",
      "openTelegramLink https://t.me/x",
    ]),
  );
  await expect(page).toHaveURL(/\/rules/);
});

test("somebody who is blocked learns why", async ({ page }) => {
  await insideTelegram(page, {
    status: 403,
    body: { error: "blocked", reason: "спам" },
  });
  await page.goto(`/tg${LAUNCH}`);
  await expect(page.getByText("Причина: спам")).toBeVisible();
  await expect(page.getByRole("button", { name: /снова/ })).toHaveCount(0);
});

test("in a browser the app says where it opens", async ({ page }) => {
  await page.goto("/tg");
  await expect(page.getByText("открывается внутри Telegram")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Перейти на сайт" }),
  ).toBeVisible();
});

test("only Telegram may frame the site, nobody frames the admin pages", async ({
  request,
}) => {
  const policy = async (path: string) =>
    (await request.get(path, { maxRedirects: 0 })).headers();
  expect((await policy("/tg"))["content-security-policy"]).toContain(
    "frame-ancestors https://web.telegram.org",
  );
  const admin = await policy("/admin");
  expect(admin["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(admin["x-frame-options"]).toBe("DENY");
});
