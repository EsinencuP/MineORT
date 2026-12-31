import { expect, test, type Page } from "@playwright/test";

// The chat room on demonstration data. The answers of the site are made here, so the test writes
// nothing anywhere.
type Sent = { text: string; operation: string };

const reply = (id: number, name: string, source: string, text: string) => ({
  id,
  name,
  look: null,
  source,
  text,
  at: new Date().toISOString(),
});

async function open(page: Page) {
  const site = {
    news: [] as ReturnType<typeof reply>[],
    sent: [] as Sent[],
    /** How many of the next messages get no answer. */
    lose: 0,
    refuse: null as string | null,
  };
  await page.route("**/api/chat/token", (r) => r.fulfill({ json: {} }));
  await page.route(/\/api\/chat(\?|$)/, async (route) => {
    const request = route.request();
    if (request.method() === "GET") {
      const after = Number(new URL(request.url()).searchParams.get("after"));
      const messages = site.news.filter((m) => m.id > after);
      return route.fulfill({ json: { messages } });
    }
    const body = request.postDataJSON() as Sent;
    site.sent.push(body);
    if (site.lose-- > 0) return route.abort();
    if (site.refuse)
      return route.fulfill({ status: 429, json: { message: site.refuse } });
    const message = reply(50 + site.sent.length, "Steve_01", "site", body.text);
    return route.fulfill({ json: { message } });
  });
  await page.goto("/design/platform/chat-lost");
  return site;
}

test("what is said in the game appears by itself", async ({ page }) => {
  const site = await open(page);
  const log = page.getByRole("log");
  await expect(log).toContainText("Собираемся у портала");
  site.news.push(reply(40, "Noor_K", "game", "Я уже у портала"));
  await expect(log).toContainText("Я уже у портала", { timeout: 15_000 });
  await expect(log.getByText("из игры").last()).toBeVisible();
});

test("a message is sent once even when the answer is lost", async ({
  page,
}) => {
  const site = await open(page);
  site.lose = 1;
  const field = page.getByRole("textbox", { name: "Сообщение" });
  await field.fill("Иду к вам");
  await field.press("Enter");
  await expect(page.getByText("Сайт не отвечает")).toBeVisible();
  await expect(field).toHaveValue("Иду к вам");
  await field.press("Enter");
  await expect(page.getByRole("log")).toContainText("Иду к вам");
  await expect(field).toHaveValue("");
  expect(site.sent).toHaveLength(2);
  expect(site.sent[1].operation).toBe(site.sent[0].operation);

  // other words are another message
  await field.fill("Уже рядом");
  await field.press("Enter");
  await expect(page.getByRole("log")).toContainText("Уже рядом");
  expect(site.sent[2].operation).not.toBe(site.sent[0].operation);

  site.refuse = "Слишком много сообщений. Попробуйте через минуту.";
  await field.fill("И ещё");
  await field.press("Enter");
  await expect(page.getByText(site.refuse)).toBeVisible();
  await expect(field).toHaveValue("И ещё");
});

test("a player deletes only their own words, after a second press", async ({
  page,
}) => {
  await open(page);
  await page.route("**/api/chat/5", (r) => r.fulfill({ json: { ok: true } }));
  const log = page.getByRole("log");
  const remove = log.getByRole("button", { name: /^Удалить сообщение/ });
  await expect(remove).toHaveCount(1);
  await remove.click();
  await expect(log).toContainText("Буду через десять минут");
  await log.getByRole("button", { name: "Удалить", exact: true }).click();
  await expect(log).not.toContainText("Буду через десять минут");
});
