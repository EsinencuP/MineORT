// What the pages, the calendar in the browser and the server share about events; no I/O.
import type { BadgeTone } from "@/components/ui/status-badge";

export const EVENT_CATEGORIES = {
  build: "Стройка",
  meetup: "Встреча",
  contest: "Конкурс",
  other: "Другое",
} as const;
export type EventCategory = keyof typeof EVENT_CATEGORIES;

/** The colour of a kind, the same in the calendar and in the lists. */
export const EVENT_TONE: Record<EventCategory, BadgeTone> = {
  build: "warn",
  meetup: "ok",
  contest: "info",
  other: "neutral",
};

export const EVENT_AUDIENCE = {
  public: "Все, даже без входа",
  signed_in: "Вошедшие игроки",
  guild: "Моя гильдия",
  private: "Черновик: только я и приглашённые",
} as const;
export type EventVisibility = keyof typeof EVENT_AUDIENCE;

export const EVENT_DURATIONS = [30, 60, 90, 120, 180, 240, 360, 480, 720, 1440];
export function durationText(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return [h && `${h} ч`, m && `${m} мин`].filter(Boolean).join(" ");
}

export const MAX_EVENT_IMAGES = 10;
export const MAX_WINNERS = 10;

type EventFacts = {
  startsAt: string;
  endsAt: string;
  cancelled: boolean;
  joined: boolean;
  waiting: boolean;
  offeredUntil: string | null;
  seatsLimit: number | null;
  attendees: number;
  reserved: number;
  hasResults: boolean;
};

/** What to tell the viewer about an event in one word, the most important thing first. */
export function eventState(
  e: EventFacts,
  now = Date.now(),
): { tone: BadgeTone; text: string; closed: boolean } {
  const start = Date.parse(e.startsAt);
  const over = Date.parse(e.endsAt) <= now;
  const full =
    e.seatsLimit !== null && e.attendees + e.reserved >= e.seatsLimit;
  if (e.cancelled) return { tone: "danger", text: "Отменено", closed: true };
  if (over)
    return {
      tone: "neutral",
      text: e.hasResults ? "Завершено, есть итоги" : "Завершено",
      closed: true,
    };
  if (e.joined)
    return {
      tone: "ok",
      text: start <= now ? "Идёт сейчас, вы записаны" : "Вы записаны",
      closed: false,
    };
  if (start <= now) return { tone: "info", text: "Идёт сейчас", closed: true };
  if (e.offeredUntil)
    return { tone: "warn", text: "Для вас есть место", closed: false };
  if (e.waiting)
    return { tone: "info", text: "Вы в листе ожидания", closed: false };
  if (full)
    return {
      tone: "neutral",
      text: "Мест нет, есть лист ожидания",
      closed: false,
    };
  return { tone: "ok", text: "Регистрация открыта", closed: false };
}
