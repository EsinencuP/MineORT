import type { AchievementCode } from "./achievements";

// Who sees what (approved screen "Приватность"). Shared by the form and the server, no I/O.

export const LEVELS = { all: "Все", members: "Участники", me: "Только я" };
export type Level = keyof typeof LEVELS;
export const isLevel = (v: unknown): v is Level =>
  typeof v === "string" && Object.hasOwn(LEVELS, v);

export const PRIVACY_ROWS = {
  about: "Описание и титул",
  joined: "С какого времени я здесь",
  guild: "Гильдия и ранг",
  stats: "Игровая статистика",
  events: "Участие в событиях",
  discoveries: "Открытия в мире",
};
export type PrivacyRow = keyof typeof PRIVACY_ROWS;

export type Privacy = {
  bio: string;
  title: AchievementCode | null;
  levels: Record<PrivacyRow, Level>;
  /** The live map is for members only, so its widest audience is "all members". */
  map: "all" | "guild" | "me";
};

/** The same defaults as in the database: numbers and habits are closed until the player opens them. */
export const DEFAULT_PRIVACY: Privacy = {
  bio: "",
  title: null,
  levels: {
    about: "all",
    joined: "all",
    guild: "all",
    stats: "me",
    events: "me",
    discoveries: "me",
  },
  map: "all",
};
