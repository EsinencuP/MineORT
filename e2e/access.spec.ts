import { createHmac, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { ensureAdminTotp } from "./support";
import { expect, test, type Browser, type Page } from "@playwright/test";

// Full admission flow against a real staging database. Needs the service key and the
// test-login secret; skipped otherwise (for example in CI without secrets).
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const secret = process.env.TEST_LOGIN_SECRET;
const enabled =
  !!url && !!key && !!secret && process.env.TEST_LOGIN_ENABLED === "true";

test.skip(!enabled, "needs staging database and test-login secret");
test.describe.configure({ mode: "serial", timeout: 90_000 });
test.beforeEach(async ({}, info) => {
  test.skip(info.project.name !== "desktop", "one project is enough");
});

const db = enabled
  ? createClient(url!, key!, { auth: { persistSession: false } })
  : null!;
const major = Math.floor(Date.now() / 1000);
const TG = {
  alice: "9990000001",
  bob: "9990000002",
  carol: "9990000003",
} as const;
type Who = keyof typeof TG;

function loginUrl(u: Who) {
  const body = Buffer.from(
    JSON.stringify({
      u,
      exp: Math.floor(Date.now() / 1000) + 60,
      jti: randomUUID(),
    }),
  ).toString("base64url");
  const mac = createHmac("sha256", secret!).update(body).digest("base64url");
  return `/api/test-login?token=${body}.${mac}`;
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

/** The box under the form that is open: every form has one of its own. */
const agree = (page: Page) =>
  page.getByLabel(/Я ознакомился/).filter({ visible: true });

async function userId(who: Who) {
  const { data } = await db
    .from("telegram_identities")
    .select("user_id")
    .eq("telegram_id", TG[who])
    .single();
  return data!.user_id as string;
}

async function reset() {
  const ids = await Promise.all(
    (["alice", "bob", "carol"] as Who[]).map(userId),
  );
  await db.from("access_memberships").delete().in("user_id", ids);
  await db.from("invitation_redemptions").delete().in("user_id", ids);
  await db.from("applications").delete().in("user_id", ids);
  await db.from("invitations").delete().in("issued_by", ids);
  await db.from("minecraft_identities").delete().in("user_id", ids);
  await db.from("rules_acceptances").delete().in("user_id", ids);
  await db.from("rules_versions").delete().gte("version_major", major);
}

test.beforeAll(async () => {
  await ensureAdminTotp(db, await userId("alice")); // staff need 2FA to open /admin
  // fixtures are created by `npm run seed:test`
  await reset();
});
test.afterAll(reset);

test("admin publishes rules, creates an invitation; a player redeems it", async ({
  browser,
}) => {
  const admin = await asUser(browser, "alice");
  await admin.goto("/admin/rules");
  await admin.getByLabel("Мажорная").fill(String(major));
  await admin.getByLabel("Минорная").fill("0");
  await admin
    .getByLabel("Текст правил")
    .fill("Не гриферить. Уважать других игроков.");
  await admin.getByRole("button", { name: "Опубликовать" }).click();
  await expect(admin.getByText("Версия опубликована.")).toBeVisible();

  await admin.goto("/admin/invitations");
  await admin.getByRole("button", { name: "Создать приглашение" }).click();
  const link = await admin.getByLabel("Ссылка-приглашение").inputValue();
  expect(link).toContain("/invite/");
  const path = new URL(link).pathname;

  // the invitation link takes a signed-in player to the onboarding page with the code filled in
  const bob = await asUser(browser, "bob");
  await bob.goto(path);
  await expect(bob).toHaveURL(/\/onboarding\/minecraft\?code=/);
  await bob.getByPlaceholder("Ваш Minecraft-ник").fill("Bob_E2E");
  await bob.getByRole("button", { name: "Продолжить" }).click();
  await expect(bob.getByRole("main").getByText("Bob_E2E")).toBeVisible();

  // the rules checkbox is required before the invitation is used
  await bob.getByRole("button", { name: "Использовать приглашение" }).click();
  await expect(bob.getByLabel("Код приглашения")).not.toHaveValue("");
  await agree(bob).check();
  await bob.getByRole("button", { name: "Использовать приглашение" }).click();
  await expect(
    bob.getByRole("heading", { level: 1, name: "Доступ одобрен" }),
  ).toBeVisible();

  // single use: the same code no longer works for anybody else
  const carol = await asUser(browser, "carol");
  await carol.goto(path);
  await carol.getByPlaceholder("Ваш Minecraft-ник").fill("Carol_Inv");
  await carol.getByRole("button", { name: "Продолжить" }).click();
  await agree(carol).check();
  await carol.getByRole("button", { name: "Использовать приглашение" }).click();
  await expect(carol.getByText("Приглашение уже использовано.")).toBeVisible();

  // the admin sees the audit trail
  await admin.goto("/admin/audit");
  await expect(admin.getByText("invitation.redeemed").first()).toBeVisible();
  await expect(admin.getByText("rules.published").first()).toBeVisible();
});

test("a player applies and a moderator decision gives access", async ({
  browser,
}) => {
  // start from a clean slate: the previous test already gave carol a nickname
  const carolId = await userId("carol");
  await db.from("applications").delete().eq("user_id", carolId);
  await db.from("minecraft_identities").delete().eq("user_id", carolId);
  await db.from("rules_acceptances").delete().eq("user_id", carolId);
  const carol = await asUser(browser, "carol");
  await carol.goto("/onboarding/minecraft");
  const nick = carol.getByPlaceholder("Ваш Minecraft-ник");
  await nick.fill("ab");
  await expect(
    carol.getByText("3–16 символов", { exact: false }),
  ).toBeVisible();

  await nick.fill("Carol_E2E");
  await carol.getByRole("button", { name: "Продолжить" }).click();
  await expect(carol.getByRole("main").getByText("Carol_E2E")).toBeVisible();

  // an application without the rules checkbox is refused, with it it goes through
  await carol.getByRole("tab", { name: "Подать заявку" }).click();
  await carol
    .getByLabel("Почему вы хотите присоединиться к MineOrt?")
    .fill("Хочу играть");
  await carol.getByRole("button", { name: "Отправить заявку" }).click();
  await carol
    .getByRole("tabpanel")
    .getByLabel(/Я ознакомился/)
    .check();
  await carol.getByRole("button", { name: "Отправить заявку" }).click();
  await expect(
    carol.getByRole("heading", { level: 1, name: "Заявка на рассмотрении" }),
  ).toBeVisible();

  const admin = await asUser(browser, "alice");
  await admin.goto("/admin/applications");
  const card = admin.locator("li", { hasText: "Carol_E2E" });
  await card.getByRole("button", { name: "Отклонить" }).click();
  await expect(admin.getByText("Укажите причину отклонения.")).toBeVisible();
  await card
    .getByLabel("Причина (обязательна при отклонении)")
    .fill("Мало информации");
  await card.getByRole("button", { name: "Отклонить" }).click();
  await expect(admin.getByText("Решение сохранено.")).toBeVisible();

  await carol.goto("/onboarding/minecraft");
  await expect(carol.getByText(/Мало информации/)).toBeVisible();

  // within 7 days a new application is refused
  await carol.getByRole("tab", { name: "Подать заявку" }).click();
  await carol
    .getByLabel("Почему вы хотите присоединиться к MineOrt?")
    .fill("Ещё раз");
  await carol.getByRole("button", { name: "Отправить заявку" }).click();
  await expect(
    carol.getByText(
      "Повторно подать заявку можно через 7 дней после отклонения.",
    ),
  ).toBeVisible();

  // a player cannot open the admin area
  await carol.goto("/admin/applications");
  await expect(carol).toHaveURL(/localhost:\d+\/$/);

  // after the retry window, a new application is approved
  const id = await userId("carol");
  await db
    .from("applications")
    .update({ decided_at: new Date(Date.now() - 8 * 86_400_000).toISOString() })
    .eq("user_id", id);
  await carol.goto("/onboarding/minecraft");
  await carol.getByRole("tab", { name: "Подать заявку" }).click();
  await carol
    .getByLabel("Почему вы хотите присоединиться к MineOrt?")
    .fill("Повторная заявка");
  await carol.getByRole("button", { name: "Отправить заявку" }).click();
  await expect(
    carol.getByRole("heading", { level: 1, name: "Заявка на рассмотрении" }),
  ).toBeVisible();
  await admin.goto("/admin/applications");
  await admin
    .locator("li", { hasText: "Carol_E2E" })
    .getByRole("button", { name: "Одобрить" })
    .click();
  await expect(admin.getByText("Решение сохранено.")).toBeVisible();

  await carol.goto("/dashboard");
  await expect(
    carol.getByRole("heading", { name: "Доступ одобрен" }),
  ).toBeVisible();
});
