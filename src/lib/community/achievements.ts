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
};

/**
 * Heavy achievements: weeks of one occupation. Each gives a tag and a colour of the nickname on its
 * theme. The codes start with "feat_" for the database.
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
  },
  feat_bee: {
    title: "Пасечник",
    rule: "Собрать мёд или соты из 2500 полных ульев",
    wear: "Пасечник",
    icon: "bee",
    metric: "honey_harvests",
    goal: 2500,
    ink: ["#7a5600", "#ffd24a"],
  },
  feat_diamond: {
    title: "Алмазная рука",
    rule: "Добыть 3000 блоков алмазной руды",
    wear: "Алмазная рука",
    icon: "diamond",
    metric: "diamond_ore",
    goal: 3000,
    ink: ["#0a6a70", "#6fe6e0"],
  },
  feat_midas: {
    title: "Рука Мидаса",
    rule: "Добыть 8000 блоков золотой руды",
    wear: "Мидас",
    icon: "gold",
    metric: "gold_ore",
    goal: 8000,
    ink: ["#8f4a00", "#ffb347"],
  },
  feat_debris: {
    title: "Король Незера",
    rule: "Добыть 1000 древних обломков",
    wear: "Король Незера",
    icon: "crown",
    metric: "ancient_debris",
    goal: 1000,
    ink: ["#7a3b2c", "#e8ad9b"],
  },
  feat_warden: {
    title: "Гроза глубин",
    rule: "Победить вардена 10 раз",
    wear: "Гроза глубин",
    icon: "warden",
    metric: "warden_kills",
    goal: 10,
    ink: ["#0b5f7d", "#55c3e6"],
  },
  feat_wither: {
    title: "Тень визера",
    rule: "Победить визера 25 раз",
    wear: "Тень визера",
    icon: "wither",
    metric: "wither_kills",
    goal: 25,
    ink: ["#a02a3a", "#ff8f95"],
  },
  feat_fish: {
    title: "Старый рыбак",
    rule: "Поймать 5000 рыб",
    wear: "Рыбак",
    icon: "fishing_rod",
    metric: "fish_caught",
    goal: 5000,
    ink: ["#1d4f9e", "#7db4ff"],
  },
  feat_farm: {
    title: "Хозяин фермы",
    rule: "Развести 5000 животных",
    wear: "Фермер",
    icon: "chicken",
    metric: "animals_bred",
    goal: 5000,
    ink: ["#a82f6a", "#ffa6cf"],
  },
  feat_raid: {
    title: "Защитник деревень",
    rule: "Отбить 50 набегов",
    wear: "Защитник",
    icon: "shield",
    metric: "raids_won",
    goal: 50,
    ink: ["#2a6b34", "#7ee08a"],
  },
  feat_sky: {
    title: "Небесный странник",
    rule: "Пролететь на элитрах 2 000 000 блоков",
    wear: "Странник",
    icon: "elytra",
    metric: "elytra_blocks",
    goal: 2_000_000,
    ink: ["#3f45b0", "#aab2ff"],
  },
  feat_miner: {
    title: "Миллион блоков",
    rule: "Сломать 1 000 000 блоков",
    wear: "Горняк",
    icon: "mine",
    metric: "mined_blocks",
    goal: 1_000_000,
    ink: ["#6b5428", "#dcc191"],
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

/** What a player shows of the earned: the tag and the colour of the nickname. */
export type Look = {
  title: AchievementCode | null;
  color: FeatCode | null;
};
export const NO_LOOK: Look = { title: null, color: null };

export type LookPart = keyof Look;

/** The look after a tag or a colour is put on or taken off. */
export function dress(
  look: Look,
  code: AchievementCode,
  part: LookPart,
  on: boolean,
): Look {
  if (part === "title") return { ...look, title: on ? code : null };
  return isFeat(code) ? { ...look, color: on ? code : null } : look;
}

/** A look in words and colours, as the game and its dark chat need it. Null for a plain nickname. */
export function gameLook({ title, color }: Look) {
  if (!title && !color) return null;
  return {
    tag: title && ACHIEVEMENTS[title].wear,
    tag_color: isFeat(title) ? FEATS[title].ink[1] : null,
    tag_about: title && ACHIEVEMENTS[title].rule,
    color: color && FEATS[color].ink[1],
  };
}
export type GameLook = NonNullable<ReturnType<typeof gameLook>>;

/** The colour of the nickname for both themes. */
export const inkOf = (code: FeatCode) =>
  `light-dark(${FEATS[code].ink[0]}, ${FEATS[code].ink[1]})`;
