import { createHmac, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { adminCode, ensureAdminTotp } from "./support";

// Projects end to end against a real staging database: create with needs, place and coordinates,
// guests and non-members, signing up for support, progress, status, moderation and the cabinet.
// Needs FF_P1A=true.
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const secret = process.env.TEST_LOGIN_SECRET;
const enabled =
  !!url &&
  !!key &&
  !!secret &&
  process.env.TEST_LOGIN_ENABLED === "true" &&
  !!process.env.BRIDGE_KEK &&
  process.env.FF_P1A === "true";

test.skip(!enabled, "needs staging, keys and FF_P1A=true");
test.describe.configure({ mode: "serial", timeout: 120_000 });
test.beforeEach(async ({}, info) => {
  test.skip(info.project.name !== "desktop", "one project is enough");
});

const db = enabled
  ? createClient(url!, key!, { auth: { persistSession: false } })
  : null!;
const TG = {
  alice: "9990000001",
  bob: "9990000002",
  carol: "9990000003",
  dave: "9990000004",
} as const;
type Who = keyof typeof TG;
const RUN = Date.now().toString(36);
const TITLE = `Мост через ущелье ${RUN}`;
const ids = {} as Record<Who, string>;

function loginUrl(u: Who) {
  const body = Buffer.from(
    JSON.stringify({
      u,
      exp: Math.floor(Date.now() / 1000) + 60,
      jti: randomUUID(),
    }),
  ).toString("base64url");
  return `/api/test-login?token=${body}.${createHmac("sha256", secret!).update(body).digest("base64url")}`;
}
async function asUser(browser: Browser, who: Who): Promise<Page> {
  const ctx = await browser.newContext({
    baseURL: test.info().project.use.baseURL,
  });
  const page = await ctx.newPage();
  await page.goto(loginUrl(who));
  await expect(page).toHaveURL(/:\d+\/$/);
  return page;
}
const guestPage = async (browser: Browser) =>
  (
    await browser.newContext({ baseURL: test.info().project.use.baseURL })
  ).newPage();

async function wipe() {
  const all = Object.values(ids);
  await db.from("projects").delete().in("author_id", all);
}
const projectId = async () =>
  (await db.from("projects").select("id").eq("title", TITLE).single()).data!
    .id as string;

test.beforeAll(async () => {
  for (const who of Object.keys(TG) as Who[]) {
    const { data } = await db.rpc("upsert_telegram_user", {
      p_telegram_id: TG[who],
      p_username: `test_${who}`,
      p_display_name: `Test ${who}`,
    });
    ids[who] = (Array.isArray(data) ? data[0] : data).user_id as string;
  }
  await db.from("users").update({ site_role: "admin" }).eq("id", ids.alice);
  await ensureAdminTotp(db, ids.alice);
  await adminCode(db, ids.alice);
  await wipe();
  for (const who of ["bob", "carol", "dave"] as Who[]) {
    await db.from("access_memberships").delete().eq("user_id", ids[who]);
    await db.from("minecraft_identities").delete().eq("user_id", ids[who]);
    await db.from("minecraft_identities").insert({
      user_id: ids[who],
      nickname: `${who[0].toUpperCase()}${who.slice(1)}_${RUN}`.slice(0, 16),
    });
  }
  for (const who of ["bob", "carol"] as Who[])
    await db.from("access_memberships").insert({
      user_id: ids[who],
      status: "approved",
      decided_at: new Date().toISOString(),
    });
  await db.from("rate_limit_counters").delete().like("key", "project:%");
});
test.afterAll(async () => {
  await wipe();
  for (const who of ["bob", "carol", "dave"] as Who[]) {
    await db.from("access_memberships").delete().eq("user_id", ids[who]);
    await db.from("minecraft_identities").delete().eq("user_id", ids[who]);
  }
});

test("a member creates a project with needs, a place and coordinates", async ({
  browser,
}) => {
  const bob = await asUser(browser, "bob");
  await bob.goto("/social/projects/new");
  await bob.getByLabel("Название", { exact: true }).fill(TITLE);
  await bob
    .getByLabel("Описание", { exact: true })
    .fill("Соединим два берега, чтобы ходить без обхода.");
  await bob.getByText(/^Место, обложка/).click();
  await bob.locator('[name="place"]').fill("Ущелье у спавна");
  await bob.locator('[name="dimension"]').selectOption("overworld");
  await bob.locator('[name="x"]').fill("120");
  await bob.locator('[name="y"]').fill("70");
  await bob.locator('[name="z"]').fill("-340");
  await bob.getByLabel("Потребность 1", { exact: true }).fill("Железо");
  await bob.getByLabel("Количество 1").fill("192");
  await bob.getByLabel("Единица 1").fill("шт.");
  await bob.getByRole("button", { name: /Добавить/ }).click();
  await bob
    .getByLabel("Потребность 2", { exact: true })
    .fill("Дизайнер ограждений");
  await bob.getByRole("button", { name: "Создать проект" }).click();

  await expect(bob.getByText("Проект создан.")).toBeVisible();
  await expect(bob.getByRole("heading", { name: TITLE })).toBeVisible();
  await expect(
    bob.getByText("Нужна помощь", { exact: false }).first(),
  ).toBeVisible();
  await expect(bob.getByText("Ущелье у спавна")).toBeVisible();
  await expect(bob.getByText("120 70 -340")).toBeVisible();
  await expect(bob.getByRole("button", { name: "Копировать" })).toBeVisible();
  const iron = bob.locator("[data-need-id]", { hasText: "Железо" });
  await expect(iron.getByText("0 из 192 шт.")).toBeVisible();
  await expect(
    bob
      .locator("[data-need-id]", { hasText: "Дизайнер ограждений" })
      .getByText("Нужно", { exact: true }),
  ).toBeVisible();
  // the author takes part already and gets the settings instead
  await expect(
    bob.getByRole("link", { name: "Настроить", exact: true }),
  ).toBeVisible();
  await expect(bob.getByRole("button", { name: "Присоединиться" })).toHaveCount(
    0,
  );
});

test("a guest and a player without admission read the project but cannot sign up", async ({
  browser,
}) => {
  const guest = await guestPage(browser);
  await guest.goto("/social/projects");
  await expect(
    guest.getByRole("link", { name: new RegExp(TITLE) }),
  ).toBeVisible();
  await guest.getByRole("link", { name: new RegExp(TITLE) }).click();
  await expect(guest.getByRole("heading", { name: TITLE })).toBeVisible();
  await expect(
    guest.getByRole("link", { name: "Войти и помочь" }),
  ).toBeVisible();
  await expect(
    guest.getByRole("button", { name: "Присоединиться" }),
  ).toHaveCount(0);
  await expect(
    guest.getByRole("link", { name: "Настроить", exact: true }),
  ).toHaveCount(0);

  const dave = await asUser(browser, "dave");
  await dave.goto(`/social/projects/${await projectId()}`);
  await expect(
    dave.getByText("Помогать могут участники сервера."),
  ).toBeVisible();
  await expect(
    dave.getByRole("link", { name: "Создать", exact: true }),
  ).toHaveCount(0);
  await dave.goto("/social/projects/new");
  await expect(dave.getByText("Планы создают участники сервера")).toBeVisible();
});

test("a member joins, promises a share, leaves and brings something that waits for the organiser", async ({
  browser,
}) => {
  const id = await projectId();
  const carol = await asUser(browser, "carol");
  const open = () => carol.goto(`/social/projects/${id}`);
  const menu = async (item: string) => {
    await carol.getByRole("button", { name: "Действия с проектом" }).click();
    await carol.getByRole("button", { name: item, exact: true }).click();
  };
  await open();
  await carol.getByRole("button", { name: "Присоединиться" }).click();
  await expect(carol.getByText("Вы участвуете в проекте.")).toBeVisible();

  await menu("Чем я помогу");
  await carol.getByLabel("Чем помогу").selectOption({ label: "Железо" });
  await carol.getByLabel("Сколько принесу").fill("100");
  await carol.getByLabel("Заметка организатору").fill("Принесу в субботу");
  await carol.getByRole("button", { name: "Сохранить" }).click();
  await expect(carol.getByText(/Обещали принести: Железо 100/)).toBeVisible();
  const { count } = await db
    .from("project_supporters")
    .select("user_id", { count: "exact", head: true })
    .eq("project_id", id);
  expect(count).toBe(1);
  // a participant sees no management controls and cannot open the settings
  expect(
    (await carol.request.get(`/social/projects/${id}/edit`)).status(),
  ).toBe(404);

  // the cabinet lists the project with the role
  await carol.goto("/dashboard");
  const mine = carol.getByRole("main").getByRole("link", { name: TITLE });
  await expect(mine).toBeVisible();
  await expect(mine).toContainText("Поддерживаю");

  await open();
  await menu("Выйти из проекта");
  await expect(carol.getByText("Вы вышли из проекта.")).toBeVisible();

  // what somebody brought does not count before the organiser confirms
  await carol.getByRole("button", { name: "Присоединиться" }).click();
  await carol.getByRole("button", { name: "Отметить вклад" }).click();
  await carol
    .getByLabel("Что вы принесли или сделали")
    .selectOption({ label: "Железо" });
  await carol.getByLabel("Сколько", { exact: true }).fill("90");
  await carol.getByRole("button", { name: "Отправить организатору" }).click();
  await expect(
    carol.getByRole("region", { name: "Ждёт организатора" }),
  ).toContainText("Ваш вклад: Железо 90 шт.");
  await expect(carol.getByText("0 из 192 шт.")).toBeVisible();
});

test("the organiser confirms a share, tells the news, keeps stages and needs; progress is weighted by quantity", async ({
  browser,
}) => {
  const id = await projectId();
  const bob = await asUser(browser, "bob");
  await bob.goto(`/social/projects/${id}`);
  await bob.getByLabel(/^Сколько принято: Железо/).fill("96");
  await bob.getByRole("button", { name: "Подтвердить" }).click();
  await expect(bob.getByText("Вклад подтверждён.")).toBeVisible();
  await expect(bob.getByText("96 из 192 шт.")).toBeVisible();

  await bob.getByRole("tab", { name: /^Новости/ }).click();
  await bob.getByRole("button", { name: "Рассказать новость" }).click();
  await bob.getByLabel("Что сделали").fill("Опоры моста готовы.");
  await bob.getByRole("button", { name: "Опубликовать" }).click();
  await expect(bob.getByText("Опоры моста готовы.")).toBeVisible();

  const settings = `/social/projects/${id}/edit`;
  const need = (title: string) =>
    bob.locator("[data-need-edit]", { hasText: title });
  await bob.goto(settings);
  await need("Дизайнер ограждений")
    .getByRole("button", { name: "Отметить сделанным" })
    .click();
  await expect(bob.getByText("Прогресс сохранён.")).toBeVisible();
  // 96 of 192 and a yes/no need: 97 / 193
  const progress = async (value: string) => {
    await bob.goto("/social/projects?mine=1");
    await expect(
      bob.getByRole("progressbar", { name: `Готовность ${TITLE}` }),
    ).toHaveAttribute("aria-valuenow", value);
    await bob.goto(settings);
  };
  await progress("50");
  await need("Железо")
    .getByLabel(/^Собрано из/)
    .fill("192");
  await need("Железо").getByRole("button", { name: "Сохранить" }).click();
  await expect(need("Железо").getByText("закрыто")).toBeVisible();
  await progress("100");

  // a new need and its removal
  await bob.getByLabel("Новая потребность").fill("Факелы");
  await bob.getByLabel("Сколько", { exact: true }).fill("64");
  await bob.getByRole("button", { name: "Добавить", exact: true }).click();
  await expect(bob.getByText("Потребность добавлена.")).toBeVisible();
  await need("Факелы").getByRole("button", { name: "Удалить" }).click();
  await expect(bob.getByText("Потребность удалена.")).toBeVisible();

  await bob.getByRole("tab", { name: "Этапы" }).click();
  await bob.getByLabel("Этап").last().fill("Опоры");
  await bob.getByLabel("Состояние").last().selectOption({ label: "Готово" });
  await bob.getByRole("button", { name: "Добавить этап" }).click();
  await expect(bob.getByText("Этапы сохранены.")).toBeVisible();

  await bob.goto(`/social/projects/${id}`);
  await expect(bob.getByRole("tab", { name: /^Этапы/ })).toBeVisible();
  await bob.getByRole("tab", { name: /^Участники/ }).click();
  await bob
    .getByRole("button", { name: /^Действия с участником Carol_/ })
    .click();
  await bob
    .getByRole("button", { name: "Убрать из проекта", exact: true })
    .click();
  await expect(bob.getByText("Участник убран из проекта.")).toBeVisible();
  await expect(bob.getByRole("tab", { name: /^Участники 1$/ })).toBeVisible();
});

test("the author changes the status; a finished project takes no more participants", async ({
  browser,
}) => {
  const id = await projectId();
  const bob = await asUser(browser, "bob");
  await bob.goto(`/social/projects/${id}/edit`);
  for (const status of ["В работе", "Готово"]) {
    const button = bob.getByRole("button", { name: status, exact: true });
    await button.click();
    await expect(button).toBeDisabled();
  }

  const carol = await asUser(browser, "carol");
  await carol.goto(`/social/projects/${id}`);
  await expect(
    carol.getByText("Готово", { exact: true }).first(),
  ).toBeVisible();
  await expect(
    carol.getByRole("button", { name: "Присоединиться" }),
  ).toHaveCount(0);
  // back to recruiting for the moderation step
  await bob.getByRole("button", { name: "Нужна помощь" }).click();
  await expect
    .poll(async () => {
      const { data: row } = await db
        .from("projects")
        .select("status, completed_at")
        .eq("id", id)
        .single();
      return row;
    })
    .toEqual({ status: "recruiting", completed_at: null });
});

test("a moderator closes a project with a reason; it disappears for others; the author still sees why", async ({
  browser,
}) => {
  const id = await projectId();
  const alice = await asUser(browser, "alice");
  await alice.goto(`/social/projects/${id}`);
  const close = async (reason: string) => {
    await alice.getByRole("button", { name: "Действия с проектом" }).click();
    await alice.getByRole("button", { name: "Закрыть проект" }).click();
    const window = alice.getByRole("dialog");
    await window.getByLabel("Причина закрытия").fill(reason);
    await window.getByRole("button", { name: "Закрыть проект" }).click();
  };
  await close("");
  await expect(
    alice.getByText("Укажите причину (не короче 3 символов)."),
  ).toBeVisible();
  await alice.goto(`/social/projects/${id}`);
  await close("Нарушает правила сервера");
  await expect(alice.getByText("Проект закрыт.")).toBeVisible();

  const guest = await guestPage(browser);
  expect((await guest.request.get(`/social/projects/${id}`)).status()).toBe(
    404,
  );
  await guest.goto("/social/projects");
  await expect(guest.getByText(TITLE)).toHaveCount(0);
  const bob = await asUser(browser, "bob");
  await bob.goto(`/social/projects/${id}`);
  await expect(
    bob.getByText(/Проект закрыт: Нарушает правила сервера/),
  ).toBeVisible();
  const { data: audit } = await db
    .from("audit_log")
    .select("action")
    .eq("action", "project.cancelled_by_moderator")
    .limit(1);
  expect(audit?.length).toBe(1);
});

test("a double click on «Создать проект» sends the form once", async ({
  browser,
}) => {
  const bob = await asUser(browser, "bob");
  const title = `Двойной клик ${RUN}`;
  let sent = 0;
  await bob.route("**/social/projects/new", async (route) => {
    if (route.request().method() === "POST") {
      sent += 1;
      await new Promise((r) => setTimeout(r, 1200)); // a slow server
    }
    await route.continue();
  });
  await bob.goto("/social/projects/new");
  await bob.getByLabel("Название", { exact: true }).fill(title);
  await bob.getByLabel("Потребность 1", { exact: true }).fill("Камень");
  // The label changes to «Создаём…» while sending, so find the button by its type.
  const submit = bob.locator('form button[type="submit"]');
  await submit.dblclick();
  await expect(submit).toBeDisabled();
  await expect(submit).toHaveAttribute("aria-busy", "true");
  await expect(bob.getByText("Проект создан.")).toBeVisible();
  expect(sent).toBe(1);
  const { count } = await db
    .from("projects")
    .select("id", { count: "exact", head: true })
    .eq("title", title);
  expect(count).toBe(1);
});
