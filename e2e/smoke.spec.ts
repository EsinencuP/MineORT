import { expect, test } from "@playwright/test";

test("home renders with main CTA", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "MineOrt V",
  );
  await expect(
    page.getByRole("list", { name: "Состояние сервера" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Начать играть" }).first(),
  ).toBeVisible();
});

test("P0 pages open", async ({ page }) => {
  for (const path of ["/guide", "/start", "/login", "/rules"]) {
    const res = await page.goto(path);
    expect(res?.status(), path).toBe(200);
  }
});

test("dashboard sends guests to login instead of leaking data", async ({
  request,
}) => {
  const res = await request.get("/dashboard", { maxRedirects: 0 });
  expect(res.status()).toBe(307);
  expect(res.headers()["location"]).toContain("/api/auth/telegram/start");
});

test("admin area is closed to guests", async ({ request }) => {
  const res = await request.get("/admin/applications", { maxRedirects: 0 });
  expect(res.status()).toBe(307);
  expect(new URL(res.headers()["location"], "http://x").pathname).toBe("/");
});

test("flagged routes are 404 when waves are off", async ({ request }) => {
  test.skip(
    process.env.FF_P1A === "true" ||
      process.env.FF_P1B_SOCIAL === "true" ||
      process.env.FF_P1B_GUILDS === "true",
    "waves are switched on",
  );
  for (const path of ["/social", "/players", "/map", "/social/polls"]) {
    const res = await request.get(path);
    expect(res.status(), path).toBe(404);
  }
});

test("an unknown address gets our own 404 page with a way back", async ({
  page,
}) => {
  const res = await page.goto("/no-such-page");
  expect(res?.status()).toBe(404);
  await expect(
    page.getByRole("heading", { name: "Страница не найдена" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "На главную", exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
});

test("every answer carries the security headers", async ({ request }) => {
  for (const path of ["/", "/login", "/no-such-page", "/api/map/regions"]) {
    const headers = (await request.get(path)).headers();
    expect(headers["content-security-policy"], path).toContain(
      "frame-ancestors 'none'",
    );
    expect(headers["x-frame-options"], path).toBe("DENY");
    expect(headers["x-content-type-options"], path).toBe("nosniff");
    expect(headers["referrer-policy"], path).toBe(
      "strict-origin-when-cross-origin",
    );
    expect(headers["x-powered-by"], path).toBeUndefined();
  }
});

test("the health check answers without telling a guest any details", async ({
  request,
}) => {
  const res = await request.get("/api/health");
  expect([200, 503]).toContain(res.status());
  const body = await res.json();
  expect(Object.keys(body)).toEqual(["status"]);
  expect(body.status === "down").toBe(res.status() === 503);
  expect(res.headers()["cache-control"]).toContain("no-store");
});

test("scheduled jobs are closed without the secret", async ({ request }) => {
  for (const path of ["/api/cron/community", "/api/cron/purge-media"]) {
    expect((await request.get(path)).status(), path).toBe(404);
    const wrong = await request.get(path, {
      headers: { authorization: "Bearer wrong" },
    });
    expect(wrong.status(), path).toBe(404);
  }
});

test("search engines are kept out of anything but production", async ({
  request,
}) => {
  const robots = await request.get("/robots.txt");
  expect(await robots.text()).toMatch(/Disallow: \/\s*$/);
  expect((await request.get("/favicon.ico")).status()).toBe(200);
});

test("no horizontal scroll at 320 px on public pages", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "mobile-320");
  for (const path of ["/", "/start", "/guide", "/rules", "/login"]) {
    await page.goto(path);
    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    );
    expect(overflow, path).toBe(0);
  }
});

test("menu hides unavailable items and has no dead links", async ({
  page,
  request,
}, info) => {
  await page.goto("/rules");
  if (info.project.name === "mobile-320") {
    await page.getByRole("button", { name: "Ещё", exact: true }).click();
  }
  const nav =
    info.project.name === "mobile-320"
      ? page.getByRole("dialog", { name: "Все разделы" })
      : page
          .getByRole("navigation", { name: "Главное меню" })
          .filter({ visible: true });
  const atlasOn =
    process.env.FF_P1C === "true" && process.env.FF_P1C_ATLAS === "true";
  await expect(
    nav.getByRole("link", { name: "Карта", exact: true }),
  ).toHaveCount(atlasOn ? 1 : 0);
  const hrefs = await nav
    .getByRole("link")
    .evaluateAll((a) => a.map((x) => x.getAttribute("href")!));
  expect(hrefs.length).toBeGreaterThan(0);
  for (const href of hrefs) {
    expect([200, 307], href).toContain(
      (await request.get(href, { maxRedirects: 0 })).status(),
    );
  }
});

test("only the scripts of the site run on its pages", async ({ page }) => {
  const refused: string[] = [];
  page.on("console", (m) => {
    if (/Content Security Policy/i.test(m.text())) refused.push(m.text());
  });
  await page.goto("/rules");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  expect(refused).toEqual([]);
  // what a text with a hole in its cleaning could bring into the page
  await page.evaluate(() => {
    const box = document.createElement("div");
    box.innerHTML = `<img src="/none" onerror="document.title='hacked'">`;
    document.body.append(box);
  });
  await expect.poll(() => refused.length).toBeGreaterThan(0);
  await expect(page).not.toHaveTitle("hacked");
});
