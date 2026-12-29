import { expect, test } from "@playwright/test";

test.skip(
  process.env.FF_COMMUNITY_EVENTS !== "true",
  "community modules are off",
);

test("the calendar fits and guest-only boundaries hold", async ({
  page,
  request,
}) => {
  expect((await page.goto("/social/calendar"))?.status()).toBe(200);
  await expect(
    page.getByRole("heading", { name: "События", exact: true }),
  ).toBeVisible();
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
  expect((await request.get("/api/calendar/event/invalid")).status()).toBe(404);
  expect(
    (await request.get("/api/calendar/subscription/invalid")).status(),
  ).toBe(404);
  expect(
    (
      await request.get("/dashboard/notifications", { maxRedirects: 0 })
    ).status(),
  ).toBe(307);
  expect(
    (await request.get("/dashboard/messages", { maxRedirects: 0 })).status(),
  ).toBe(307);
  expect(
    (await request.get("/dashboard/progress", { maxRedirects: 0 })).status(),
  ).toBe(307);
  expect(
    (await request.post("/api/telegram/webhook", { data: {} })).status(),
  ).toBe(404);
});

test("one menu leads from every page to every other, also from the map", async ({
  page,
}, info) => {
  const phone = info.project.name !== "desktop";
  const menu = page.getByRole("navigation", { name: "Главное меню" });
  /** A phone lists every page in the sheet; on a computer a block opens first and shows its pages. */
  const open = async (block: string, name: string, first = false) => {
    if (phone) await menu.getByRole("button", { name: "Ещё" }).click();
    const list = phone
      ? page.getByRole("dialog", { name: "Все разделы" })
      : menu;
    const link = list.getByRole("link", { name, exact: true });
    if (!phone && !(await link.isVisible())) {
      await menu.getByRole("link", { name: block, exact: true }).click();
      // the block itself leads to its first page, and a block of one page shows no list
      if (first) return;
    }
    await link.click();
  };
  await page.goto("/social/gallery");
  // on a computer the panel shows the pages of the block, on a phone a row over the content does
  await expect(menu).toHaveCount(1);
  await expect(page.getByRole("navigation", { name: "Общение" })).toHaveCount(
    phone ? 1 : 0,
  );
  await open("Общение", "Хроника");
  await expect(page).toHaveURL(/\/social\/chronicle$/, { timeout: 30_000 });

  await open("Карта", "Карта мира", true);
  await expect(page).toHaveURL(/\/map$/, { timeout: 30_000 });
  await expect(
    page.getByRole("button", { name: /Список меток/ }),
  ).toBeVisible();
  // the map and the menu stand side by side
  const map = (await page.locator(".atlas").boundingBox())!;
  const bar = (await menu.boundingBox())!;
  if (phone) expect(map.y + map.height).toBeLessThanOrEqual(bar.y + 1);
  else expect(map.x).toBeGreaterThanOrEqual(bar.x + bar.width);

  await open("Планы", "Голосования");
  await expect(page).toHaveURL(/\/social\/polls$/, { timeout: 30_000 });
  await expect(page.locator(".atlas")).toHaveCount(0);
});
