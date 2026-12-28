// Shared by the pages, the map and the server; no I/O.
export const BUILD_CATEGORIES = {
  home: "Дом",
  farm: "Хозяйство",
  public: "Общее место",
  road: "Дорога",
  decor: "Украшение",
  redstone: "Механизм",
  other: "Другое",
} as const;
export type BuildCategory = keyof typeof BUILD_CATEGORIES;
export const isBuildCategory = (v: string): v is BuildCategory =>
  Object.hasOwn(BUILD_CATEGORIES, v);
export const MAX_BUILD_IMAGES = 10;
