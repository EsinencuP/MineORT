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
  await expect(
    page.getByRole("navigation", { name: "Вид календаря" }),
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
  const open = async (name: string) => {
    if (phone) await menu.getByRole("button", { name: "Ещё" }).click();
    const list = phone
      ? page.getByRole("dialog", { name: "Все разделы" })
      : menu;
    await list.getByRole("link", { name, exact: true }).click();
  };
  await page.goto("/social/gallery");
  // the pages of a section are not repeated in a row above the content
  await expect(menu).toHaveCount(1);
  await expect(page.getByRole("navigation", { name: /^Раздел «/ })).toHaveCount(
    0,
  );
  await open("Хроника");
  await expect(page).toHaveURL(/\/social\/chronicle$/, { timeout: 30_000 });

  await open("Карта");
  await expect(page).toHaveURL(/\/map$/, { timeout: 30_000 });
  await expect(
    page.getByRole("button", { name: /Список меток/ }),
  ).toBeVisible();
  // the map and the menu stand side by side
  const map = (await page.locator(".atlas").boundingBox())!;
  const bar = (await menu.boundingBox())!;
  if (phone) expect(map.y + map.height).toBeLessThanOrEqual(bar.y + 1);
  else expect(map.x).toBeGreaterThanOrEqual(bar.x + bar.width);

  await open("Голосования");
  await expect(page).toHaveURL(/\/social\/polls$/, { timeout: 30_000 });
  await expect(page.locator(".atlas")).toHaveCount(0);
});
