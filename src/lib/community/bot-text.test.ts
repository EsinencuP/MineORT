import { describe, expect, it } from "vitest";
import type { EventView } from "@/lib/social/events";
import { BOT_COMMANDS } from "./bot-menu";
import {
  digestText,
  esc,
  eventKeys,
  eventsText,
  groupOn,
  nextQuiet,
  noticeText,
  opener,
  settingsGroup,
  settingsText,
  type Button,
  type Notice,
} from "./bot-text";
import { DEFAULT_PREFERENCES, NOTIFICATION_TYPES } from "./preferences";

const ID = "0f0f0f0f-1111-4222-8333-444444444444";
const DAY = 86_400_000;
const event = (over: Partial<EventView> = {}): EventView => ({
  id: ID,
  title: "Ярмарка <b>",
  description: "",
  startsAt: new Date(Date.now() + 2 * DAY).toISOString(),
  endsAt: new Date(Date.now() + 2 * DAY + 3_600_000).toISOString(),
  durationMinutes: 60,
  place: "",
  category: "meetup",
  seatsLimit: 10,
  attendees: 4,
  joined: false,
  organizerId: "o",
  organizerName: "Ann",
  organizerNick: null,
  organizerTz: "UTC",
  cancelled: false,
  cancelReason: null,
  rescheduledFrom: null,
  past: false,
  started: false,
  canManage: false,
  visibility: "public",
  markerId: null,
  projectId: null,
  sequence: 0,
  updatedAt: "",
  reserved: 0,
  waiting: false,
  offeredUntil: null,
  rules: "",
  coverMediaId: null,
  results: "",
  hasResults: false,
  approval: false,
  publicList: false,
  requested: false,
  requests: 0,
  ...over,
});
const open = opener("https://mineort.example", false);
const labels = (keys: Button[][] = []) => keys.flat().map((b) => b.text);
const data = (keys: Button[][] = []) =>
  keys.flat().flatMap((b) => ("callback_data" in b ? b.callback_data : []));

describe("opener", () => {
  it("opens a page in the Mini App only over https", () => {
    expect(opener("https://a.example", true)("x", "/wiki?a=1")).toEqual({
      text: "x",
      web_app: { url: "https://a.example/tg?to=%2Fwiki%3Fa%3D1" },
    });
    expect(opener("http://localhost:3000", true)("x", "/wiki")).toEqual({
      text: "x",
      url: "http://localhost:3000/wiki",
    });
  });
});

describe("events", () => {
  it("offers what the player can do now", () => {
    const first = (over: Partial<EventView>) =>
      labels(eventKeys(event(over), open))[0];
    expect(first({})).toBe("Записаться");
    expect(first({ joined: true })).toBe("Отменить запись");
    expect(first({ approval: true })).toBe("Подать заявку");
    expect(first({ requested: true, approval: true })).toBe("Отозвать заявку");
    expect(first({ attendees: 10 })).toBe("Встать в очередь");
    expect(first({ waiting: true })).toBe("Выйти из очереди");
    expect(first({ offeredUntil: "2030-01-01T00:00:00Z" })).toBe(
      "Занять место",
    );
    expect(first({ started: true })).toBe("Открыть событие");
    expect(first({ cancelled: true })).toBe("Открыть событие");
  });

  it("keeps names of players harmless and button data within 64 bytes", () => {
    const reply = eventsText([event(), event({ joined: true })], "UTC", open);
    expect(reply.text).toContain("Ярмарка &lt;b&gt;");
    expect(reply.text).toContain("есть 6 мест");
    expect(labels(reply.keys)).toEqual([
      "1. Записаться",
      "2. Подробнее",
      "Все события",
    ]);
    for (const d of data(eventKeys(event({ offeredUntil: "x" }), open)))
      expect(Buffer.byteLength(d)).toBeLessThanOrEqual(64);
  });
});

describe("notifications", () => {
  const notice = (over: Partial<Notice>): Notice => ({
    kind: "event_rescheduled",
    label: "Событие перенесено",
    title: "Ярмарка",
    href: `/social/calendar/${ID}`,
    deadline: null,
    ...over,
  });

  it("shows both times of a moved event and asks whether the player still comes", () => {
    const reply = noticeText(
      notice({
        event: event({
          joined: true,
          rescheduledFrom: "2030-01-02T18:00:00Z",
          startsAt: "2030-01-03T17:00:00Z",
        }),
      }),
      "UTC",
      open,
    );
    expect(reply.text).toMatch(/Было: .*2 янв.*18:00/);
    expect(reply.text).toMatch(/Стало: .*3 янв.*17:00/);
    expect(labels(reply.keys)).toEqual([
      "Приду",
      "Не смогу",
      "Открыть событие",
    ]);
  });

  it("puts a sign-up button under a new event and only a link under the rest", () => {
    expect(
      labels(
        noticeText(
          notice({ kind: "event_announced", event: event() }),
          "UTC",
          open,
        ).keys,
      ),
    ).toEqual(["Записаться", "Открыть событие"]);
    const plain = noticeText(
      notice({ kind: "announcement", title: "a < b & c" }),
      "UTC",
      open,
    );
    expect(plain.text).toContain("a &lt; b &amp; c");
    expect(labels(plain.keys)).toEqual(["Открыть"]);
  });

  it("joins several into one digest", () => {
    const { text } = digestText(
      [
        notice({ event: event({ title: "Поход" }) }),
        notice({ label: "Итоги недели", title: "3 новых постройки" }),
      ],
      "UTC",
      open,
    );
    expect(text).toContain("Событие перенесено: Поход");
    expect(text).toContain("Итоги недели: 3 новых постройки");
  });
});

describe("settings", () => {
  it("reaches every kind from some button", () => {
    const keys = data(settingsText(DEFAULT_PREFERENCES, true, open).keys)
      .filter((d) => d.startsWith("set:"))
      .map((d) => d.slice(4));
    const kinds = keys.flatMap((key) => settingsGroup(key)?.kinds ?? []);
    const missing = Object.keys(NOTIFICATION_TYPES).filter(
      (kind) => !kinds.includes(kind as (typeof kinds)[number]),
    );
    // less important: they are in the full settings on the site
    expect(missing).toEqual(["event_joined", "event_results", "achievement"]);
    expect(new Set(kinds).size).toBe(kinds.length);
  });

  it("hides the staff row from players and marks what is on", () => {
    const rows = labels(settingsText(DEFAULT_PREFERENCES, false, open).keys);
    expect(rows).toContain("✅ Напоминания о моих событиях");
    expect(rows).toContain("⬜ Анонсы новых событий");
    expect(rows.join()).not.toContain("модерация");
    expect(groupOn(DEFAULT_PREFERENCES, ["event_reminder"])).toBe(true);
  });

  it("walks through the quiet hours and back to none", () => {
    let p = DEFAULT_PREFERENCES;
    const seen: (string | null)[] = [];
    for (let i = 0; i < 4; i++) {
      const { from, to } = nextQuiet(p);
      p = { ...p, quiet_from: from && `${from}:00`, quiet_to: to };
      seen.push(from);
    }
    expect(seen).toEqual(["22:00", "23:00", "00:00", null]);
    expect(nextQuiet({ ...p, quiet_from: "21:15:00" }).from).toBeNull();
  });
});

it("describes the commands within the limits of Telegram", () => {
  for (const { command, description } of BOT_COMMANDS) {
    expect(command).toMatch(/^[a-z0-9_]{1,32}$/);
    expect(description.length).toBeLessThanOrEqual(256);
  }
  expect(esc("<&>")).toBe("&lt;&amp;&gt;");
});
