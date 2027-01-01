import { createHmac, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { expect, test, type Browser, type Page } from "@playwright/test";

// The rewards of the heavy achievements under a signed-in player. Writes to the database, so it needs
// the service key and the test sign-in; skipped otherwise.
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const secret = process.env.TEST_LOGIN_SECRET;
const enabled =
  !!url && !!key && !!secret && process.env.TEST_LOGIN_ENABLED === "true";

test.skip(!enabled, "needs a test database and the test-login secret");
test.describe.configure({ mode: "serial", timeout: 60_000 });
test.beforeEach(async ({}, info) => {
  test.skip(info.project.name !== "desktop", "one project is enough");
});

const db = enabled
  ? createClient(url!, key!, { auth: { persistSession: false } })
  : null!;
const TG = { bob: "9990000002", carol: "9990000003" } as const;
type Who = keyof typeof TG;
const NICK = { bob: "Feat_Bob", carol: "Feat_Carol" };
const ids = {} as Record<Who, string>;
const MARK = `Запись ${Date.now()}`;

async function asUser(browser: Browser, who: Who): Promise<Page> {
  const body = Buffer.from(
    JSON.stringify({
      u: who,
      exp: Math.floor(Date.now() / 1000) + 60,
      jti: randomUUID(),
    }),
  ).toString("base64url");
  const mac = createHmac("sha256", secret!).update(body).digest("base64url");
  const ctx = await browser.newContext({
    baseURL: test.info().project.use.baseURL,
  });
  const page = await ctx.newPage();
  await page.goto(`/api/test-login?token=${body}.${mac}`);
  await expect(page).toHaveURL(/:\d+\/$/);
  return page;
}

async function wipe() {
  const all = Object.values(ids);
  if (!all.length) return;
  await db.from("posts").delete().in("author_id", all);
  for (const table of [
    "game_achievements",
    "privacy_settings",
    "sms_preferences",
    "access_memberships",
    "minecraft_identities",
  ])
    await db.from(table).delete().in("user_id", all);
}

test.beforeAll(async ({ browser }) => {
  if (!enabled) return;
  for (const who of Object.keys(TG) as Who[]) {
    const page = await asUser(browser, who);
    await page.context().close();
    const { data } = await db
      .from("telegram_identities")
      .select("user_id")
      .eq("telegram_id", TG[who])
      .single();
    ids[who] = data!.user_id;
  }
  await wipe();
  for (const who of Object.keys(TG) as Who[]) {
    const identity = await db.from("minecraft_identities").insert({
      user_id: ids[who],
      nickname: NICK[who],
      binding_status: "confirmed",
      game_identity: "confirmed",
      mc_uuid: randomUUID(),
    });
    expect(identity.error).toBeNull();
    const member = await db
      .from("access_memberships")
      .insert({ user_id: ids[who], status: "approved" });
    expect(member.error).toBeNull();
  }
  const earned = await db
    .from("game_achievements")
    .insert({ user_id: ids.bob, code: "feat_dragon" });
  expect(earned.error).toBeNull();
});
test.afterAll(async () => {
  if (enabled) await wipe();
});

test("a player puts on the reward, and everybody sees the tag", async ({
  browser,
}) => {
  const bob = await asUser(browser, "bob");
  await bob.goto("/dashboard/progress");
  const dragon = bob.locator("li", { hasText: "Dragonborn" }).first();
  for (const part of ["Тег", "Цвет ника"]) {
    await dragon.getByRole("button", { name: part }).click();
    await expect(dragon.getByRole("button", { name: part })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  }
  const { data: look } = await db
    .from("privacy_settings")
    .select("title, nick_color")
    .eq("user_id", ids.bob)
    .single();
  expect(look).toEqual({ title: "feat_dragon", nick_color: "feat_dragon" });
  await expect(
    bob.getByText(`[Dragonborn] ${NICK.bob}: Всем привет!`),
  ).toBeVisible();

  await bob.goto("/social?new=1");
  await bob.getByLabel("Текст записи").fill(MARK);
  await bob.getByRole("button", { name: "Опубликовать" }).click();
  const carol = await asUser(browser, "carol");
  await carol.goto("/social");
  await expect(
    carol.locator("[data-post-id]", { hasText: MARK }).getByText("Dragonborn"),
  ).toBeVisible();
  await carol.goto(`/players/${NICK.bob}`);
  await expect(
    carol.getByRole("main").getByText("Dragonborn").first(),
  ).toBeVisible();

  // what is not earned cannot be put on
  await carol.goto("/dashboard/progress");
  await expect(
    carol
      .locator("li", { hasText: "Dragonborn" })
      .first()
      .getByRole("button", { name: "Тег" }),
  ).toHaveCount(0);
});

test("a comment is on the page as soon as it is sent, the second one too", async ({
  browser,
}) => {
  const carol = await asUser(browser, "carol");
  const { data } = await db
    .from("posts")
    .select("id")
    .eq("body", MARK)
    .single();
  await carol.goto(`/social/post/${data!.id}`);
  for (const text of ["Поздравляю с драконом", "Возьми меня в Край"]) {
    await carol.getByLabel("Ваш комментарий").fill(text);
    await carol.getByRole("button", { name: "Отправить" }).click();
    await expect(carol.getByText(text)).toBeVisible();
    await expect(carol.getByLabel("Ваш комментарий")).toHaveValue("");
  }
});

test("a player who chose nothing accepts messages; a refused one stays in the form", async ({
  browser,
}) => {
  const bob = await asUser(browser, "bob");
  await bob.goto(`/dashboard/messages?with=${NICK.carol}`);
  const text = bob.getByLabel("Сообщение");
  for (const words of ["Привет", "Идём на дракона?"]) {
    await text.fill(words);
    await bob.getByRole("button", { name: "Отправить" }).click();
    await expect(bob.getByRole("main").getByText(words)).toBeVisible();
    await expect(text).toHaveValue("");
  }
  await db
    .from("sms_preferences")
    .upsert({ user_id: ids.carol, receive_mode: "none" });
  await text.fill("Ты здесь?");
  await bob.getByRole("button", { name: "Отправить" }).click();
  await expect(
    bob.getByText("Этот игрок ограничил, кто может ему писать."),
  ).toBeVisible();
  await expect(text).toHaveValue("Ты здесь?");
});

test("an event with a mistake keeps everything typed", async ({ browser }) => {
  const bob = await asUser(browser, "bob");
  await bob.goto("/social/calendar/new");
  await bob.getByLabel("Название").fill("Поход в Энд");
  await bob.getByLabel("Начало").fill("2020-01-01T19:00");
  await bob.getByLabel("Что будет").fill("Берём луки и кровати");
  await bob.getByLabel("Категория").selectOption({ index: 1 });
  const category = await bob.getByLabel("Категория").inputValue();
  await bob.getByRole("button", { name: "Создать событие" }).click();
  await expect(bob.getByText("Дата и время уже прошли")).toBeVisible();
  await expect(bob.getByLabel("Название")).toHaveValue("Поход в Энд");
  await expect(bob.getByLabel("Начало")).toHaveValue("2020-01-01T19:00");
  await expect(bob.getByLabel("Что будет")).toHaveValue("Берём луки и кровати");
  await expect(bob.getByLabel("Категория")).toHaveValue(category);

  // the name goes along to the other kind of plan
  await bob.getByRole("link", { name: "Проект, без даты" }).click();
  await expect(bob.getByLabel("Название", { exact: true })).toHaveValue(
    "Поход в Энд",
  );
});
