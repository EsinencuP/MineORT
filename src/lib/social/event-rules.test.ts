import { describe, expect, it } from "vitest";
import { durationText, eventState } from "./event-rules";

const now = Date.parse("2026-12-28T12:00:00Z");
const state = (over: Partial<Parameters<typeof eventState>[0]> = {}) =>
  eventState(
    {
      startsAt: "2026-12-31T17:00:00Z",
      endsAt: "2026-12-31T19:00:00Z",
      cancelled: false,
      joined: false,
      waiting: false,
      offeredUntil: null,
      seatsLimit: 8,
      attendees: 3,
      reserved: 0,
      hasResults: false,
      ...over,
    },
    now,
  ).text;
const past = {
  startsAt: "2026-12-20T17:00:00Z",
  endsAt: "2026-12-20T19:00:00Z",
};

describe("one line about an event", () => {
  it("puts the end and a cancellation above everything else", () => {
    expect(state({ cancelled: true, joined: true })).toBe("Отменено");
    expect(state({ ...past, joined: true })).toBe("Завершено");
    expect(state({ ...past, hasResults: true })).toBe("Завершено, есть итоги");
  });
  it("counts seats kept for the waiting list as taken", () => {
    expect(state()).toBe("Регистрация открыта");
    expect(state({ attendees: 7, reserved: 1 })).toBe(
      "Мест нет, есть лист ожидания",
    );
    expect(state({ seatsLimit: null, attendees: 400 })).toBe(
      "Регистрация открыта",
    );
  });
  it("tells the viewer about their own place first", () => {
    expect(state({ joined: true, attendees: 8 })).toBe("Вы записаны");
    expect(state({ waiting: true, attendees: 8 })).toBe("Вы в листе ожидания");
    expect(state({ waiting: true, offeredUntil: "2026-12-28T12:15:00Z" })).toBe(
      "Для вас есть место",
    );
    expect(state({ startsAt: "2026-12-28T11:00:00Z" })).toBe("Идёт сейчас");
  });
});

it("writes a length of time in hours and minutes", () => {
  expect([30, 60, 90, 1440].map(durationText)).toEqual([
    "30 мин",
    "1 ч",
    "1 ч 30 мин",
    "24 ч",
  ]);
});
