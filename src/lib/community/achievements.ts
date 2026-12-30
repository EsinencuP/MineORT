/** Small achievements: the first steps on the site and in the world. Each gives a tag. */
const MARKS = {
  marker: {
    title: "След на карте",
    rule: "Первая одобренная публичная метка",
    wear: "Следопыт",
    icon: "pin",
  },
  cartographer: {
    title: "Картограф",
    rule: "Открыть район и опубликовать одобренную метку в нём",
    wear: "Картограф",
    icon: "compass",
  },
  build: {
    title: "Первая постройка",
    rule: "Опубликовать постройку",
    wear: "Строитель",
    icon: "house",
  },
  raid_contribution: {
    title: "Вклад в стройку",
    rule: "Организатор подтвердил вклад в общий проект",
    wear: "Мастер стройки",
    icon: "axe",
  },
  explorer: {
    title: "Дальние земли",
    rule: "Побывать в 10 биомах",
    wear: "Первопроходец",
    icon: "boat",
  },
  winner: {
    title: "Призёр события",
    rule: "Занять место в итогах события, где было от трёх участников",
    wear: "Призёр",
    icon: "trophy",
  },
} as const;

/** Where a thing sits on the player. One thing for a place. */
export type Place = "back" | "shoulder" | "arm" | "head" | "around" | "trail";

type Feat = {
  title: string;
  rule: string;
  /** The tag next to the nickname. */
  wear: string;
  icon: string;
  /** What the game server counts and how much of it is needed. */
  metric: string;
  goal: number;
  /** Colour of the nickname: on light, on dark and in the game. */
  ink: readonly [light: string, dark: string];
  place: Place;
  item: string;
};

/**
 * Heavy achievements: weeks of one occupation. Each gives a set on its theme: a tag, a colour of the
 * nickname and one thing to wear. The game server draws the things by these codes
 * (plugin, wardrobe/Things.java); the codes start with "feat_" for the database.
 */
export const FEATS = {
  feat_dragon: {
    title: "Драконоборец",
    rule: "Победить дракона Края 10 раз",
    wear: "Dragonborn",
    icon: "dragon",
    metric: "dragon_kills",
    goal: 10,
    ink: ["#6a2fb5", "#c9a2ff"],
    place: "back",
    item: "Драконьи крылья",
  },
  feat_bee: {
    title: "Пасечник",
    rule: "Собрать мёд или соты из 2500 полных ульев",
    wear: "Пасечник",
    icon: "bee",
    metric: "honey_harvests",
    goal: 2500,
    ink: ["#7a5600", "#ffd24a"],
    place: "shoulder",
    item: "Пчела на плече",
  },
  feat_diamond: {
    title: "Алмазная рука",
    rule: "Добыть 3000 блоков алмазной руды",
    wear: "Алмазная рука",
    icon: "diamond",
    metric: "diamond_ore",
    goal: 3000,
    ink: ["#0a6a70", "#6fe6e0"],
    place: "arm",
    item: "Алмазная рука",
  },
  feat_midas: {
    title: "Рука Мидаса",
    rule: "Добыть 8000 блоков золотой руды",
    wear: "Мидас",
    icon: "gold",
    metric: "gold_ore",
    goal: 8000,
    ink: ["#8f4a00", "#ffb347"],
    place: "arm",
    item: "Золотая рука",
  },
  feat_debris: {
    title: "Король Незера",
    rule: "Добыть 1000 древних обломков",
    wear: "Король Незера",
    icon: "crown",
    metric: "ancient_debris",
    goal: 1000,
    ink: ["#7a3b2c", "#e8ad9b"],
    place: "head",
    item: "Незеритовая корона",
  },
  feat_warden: {
    title: "Гроза глубин",
    rule: "Победить вардена 10 раз",
    wear: "Гроза глубин",
    icon: "warden",
    metric: "warden_kills",
    goal: 10,
    ink: ["#0b5f7d", "#55c3e6"],
    place: "head",
    item: "Рога вардена",
  },
  feat_wither: {
    title: "Тень визера",
    rule: "Победить визера 25 раз",
    wear: "Тень визера",
    icon: "wither",
    metric: "wither_kills",
    goal: 25,
    ink: ["#a02a3a", "#ff8f95"],
    place: "around",
    item: "Черепа вокруг",
  },
  feat_fish: {
    title: "Старый рыбак",
    rule: "Поймать 5000 рыб",
    wear: "Рыбак",
    icon: "fishing_rod",
    metric: "fish_caught",
    goal: 5000,
    ink: ["#1d4f9e", "#7db4ff"],
    place: "around",
    item: "Рыбки вокруг",
  },
  feat_farm: {
    title: "Хозяин фермы",
    rule: "Развести 5000 животных",
    wear: "Фермер",
    icon: "chicken",
    metric: "animals_bred",
    goal: 5000,
    ink: ["#a82f6a", "#ffa6cf"],
    place: "shoulder",
    item: "Цыплёнок на плече",
  },
  feat_raid: {
    title: "Защитник деревень",
    rule: "Отбить 50 набегов",
    wear: "Защитник",
    icon: "shield",
    metric: "raids_won",
    goal: 50,
    ink: ["#2a6b34", "#7ee08a"],
    place: "back",
    item: "Знамя за спиной",
  },
  feat_sky: {
    title: "Небесный странник",
    rule: "Пролететь на элитрах 2 000 000 блоков",
    wear: "Странник",
    icon: "elytra",
    metric: "elytra_blocks",
    goal: 2_000_000,
    ink: ["#3f45b0", "#aab2ff"],
    place: "trail",
    item: "Облачный след",
  },
  feat_miner: {
    title: "Миллион блоков",
    rule: "Сломать 1 000 000 блоков",
    wear: "Горняк",
    icon: "mine",
    metric: "mined_blocks",
    goal: 1_000_000,
    ink: ["#6b5428", "#dcc191"],
    place: "back",
    item: "Кирка за спиной",
  },
} as const satisfies Record<`feat_${string}`, Feat>;

export type FeatCode = keyof typeof FEATS;
export const FEAT_CODES = Object.keys(FEATS) as FeatCode[];
export const isFeat = (v: unknown): v is FeatCode =>
  typeof v === "string" && Object.hasOwn(FEATS, v);

/** All achievements. `wear` is the tag for the nickname, `icon` is a sprite of the Atlas map. */
export const ACHIEVEMENTS = { ...FEATS, ...MARKS };
export type AchievementCode = keyof typeof ACHIEVEMENTS;
export const MARK_CODES = Object.keys(MARKS) as (keyof typeof MARKS)[];
export const isAchievement = (v: unknown): v is AchievementCode =>
  typeof v === "string" && Object.hasOwn(ACHIEVEMENTS, v);

/** What a player shows of the earned: next to the nickname and on the figure. */
export type Look = {
  title: AchievementCode | null;
  color: FeatCode | null;
  worn: FeatCode[];
};
export type NameLook = Pick<Look, "title" | "color">;
export const NO_LOOK: Look = { title: null, color: null, worn: [] };

export type LookPart = "title" | "color" | "worn";

/** The look after one thing is put on or taken off; a thing takes the place of another one. */
export function dress(
  look: Look,
  code: AchievementCode,
  part: LookPart,
  on: boolean,
): Look {
  if (part === "title") return { ...look, title: on ? code : null };
  if (!isFeat(code)) return look;
  if (part === "color") return { ...look, color: on ? code : null };
  const place = FEATS[code].place;
  const others = look.worn.filter((c) => FEATS[c].place !== place);
  return { ...look, worn: on ? [...others, code] : others };
}

/** The colour of the nickname for both themes. */
export const inkOf = (code: FeatCode) =>
  `light-dark(${FEATS[code].ink[0]}, ${FEATS[code].ink[1]})`;
