// The articles of the encyclopedia: the biomes and structures of the vanilla world. The texts are in
// texts.ts, so that the map editor, which only offers the names, does not carry them.
import type { Dim } from "@/lib/map/dims";

export const WIKI_GROUPS = {
  land: "Биомы верхнего мира",
  caves: "Пещеры",
  nether: "Биомы Незера",
  end: "Биомы Энда",
  places: "Строения",
} as const;
export type WikiGroup = keyof typeof WIKI_GROUPS;

export type WikiEntry = {
  code: string;
  name: string;
  group: WikiGroup;
  dim: Dim;
  /** A sprite of the Atlas map. */
  icon: string;
  /** A picture of the site that shows such a place. */
  art?: string;
  /** What the game calls it, when that is not the code of the article alone. */
  covers: string[];
};

const entry =
  (group: WikiGroup, dim: Dim) =>
  (
    code: string,
    name: string,
    icon: string,
    covers: string[] = [code],
    art?: string,
  ): WikiEntry => ({ code, name, group, dim, icon, covers, art });
const land = entry("land", "overworld");
const cave = entry("caves", "overworld");
const nether = entry("nether", "nether");
const end = entry("end", "end");
const place = entry("places", "overworld");
const netherPlace = entry("places", "nether");
const endPlace = entry("places", "end");

export const WIKI: WikiEntry[] = [
  land("plains", "Равнины", "horse", ["plains", "sunflower_plains"], "meadow"),
  land("meadow", "Луг", "bee", ["meadow"], "meadow"),
  land("forest", "Лес", "tree"),
  land("flower_forest", "Цветочный лес", "flower"),
  land("birch_forest", "Берёзовый лес", "log", [
    "birch_forest",
    "old_growth_birch_forest",
  ]),
  land("dark_forest", "Тёмный лес", "mushroom"),
  land("pale_garden", "Бледный сад", "wither"),
  land("dappled_forest", "Пёстрый лес", "tree"),
  land("cherry_grove", "Вишнёвая роща", "flower", ["cherry_grove"], "cherry"),
  land("taiga", "Тайга", "pine", ["taiga", "snowy_taiga"]),
  land("old_growth_taiga", "Реликтовая тайга", "pine", [
    "old_growth_pine_taiga",
    "old_growth_spruce_taiga",
  ]),
  land(
    "snowy_plains",
    "Снежная равнина",
    "snowflake",
    ["snowy_plains"],
    "snow",
  ),
  land("ice_spikes", "Ледяные пики", "snowflake", ["ice_spikes"], "snow"),
  land(
    "snowy_slopes",
    "Заснеженные склоны",
    "snowflake",
    ["snowy_slopes", "grove"],
    "snow",
  ),
  land("peaks", "Горные вершины", "mountain", [
    "jagged_peaks",
    "frozen_peaks",
    "stony_peaks",
  ]),
  land("windswept_hills", "Выветренные холмы", "mountain", [
    "windswept_hills",
    "windswept_forest",
    "windswept_gravelly_hills",
  ]),
  land("desert", "Пустыня", "cactus"),
  land("savanna", "Саванна", "sun", [
    "savanna",
    "savanna_plateau",
    "windswept_savanna",
  ]),
  land("badlands", "Бесплодные земли", "volcano", [
    "badlands",
    "eroded_badlands",
    "wooded_badlands",
  ]),
  land("jungle", "Джунгли", "palm", [
    "jungle",
    "sparse_jungle",
    "bamboo_jungle",
  ]),
  land("swamp", "Болото", "slime", ["swamp"], "slime"),
  land("mangrove_swamp", "Мангровое болото", "tree"),
  land("mushroom_fields", "Грибные поля", "mushroom"),
  land("beach", "Берег", "palm", ["beach", "snowy_beach", "stony_shore"]),
  land("river", "Река", "fish", ["river", "frozen_river"]),
  land("ocean", "Океан", "wave", [
    "ocean",
    "deep_ocean",
    "cold_ocean",
    "deep_cold_ocean",
  ]),
  land("warm_ocean", "Тёплый океан", "fish", [
    "warm_ocean",
    "lukewarm_ocean",
    "deep_lukewarm_ocean",
  ]),
  land("frozen_ocean", "Замёрзший океан", "snowflake", [
    "frozen_ocean",
    "deep_frozen_ocean",
  ]),

  cave("lush_caves", "Пышные пещеры", "cave"),
  cave("dripstone_caves", "Карстовые пещеры", "cave"),
  cave("sulfur_caves", "Серные пещеры", "cave"),
  cave("deep_dark", "Тёмные глубины", "cave"),

  nether("nether_wastes", "Пустоши Незера", "fire", ["nether_wastes"], "lava"),
  nether("soul_sand_valley", "Долина песка душ", "ghast"),
  nether("crimson_forest", "Багровый лес", "mushroom"),
  nether("warped_forest", "Искажённый лес", "enderman"),
  nether("basalt_deltas", "Базальтовые дельты", "volcano"),

  end("the_end", "Остров дракона", "end"),
  end("end_islands", "Дальние острова Энда", "enderman", [
    "end_highlands",
    "end_midlands",
    "end_barrens",
    "small_end_islands",
  ]),

  place(
    "village",
    "Деревня",
    "house",
    [
      "village_plains",
      "village_desert",
      "village_savanna",
      "village_snowy",
      "village_taiga",
    ],
    "house",
  ),
  place(
    "abandoned_camp",
    "Заброшенный лагерь",
    "tent",
    [
      "bamboo_jungle",
      "birch_forest",
      "cherry_grove",
      "dappled_forest",
      "flower_forest",
      "forest",
      "meadow",
      "old_growth_birch_forest",
      "old_growth_pine_taiga",
      "old_growth_spruce_taiga",
      "pale_garden",
      "savanna",
      "snowy_taiga",
      "sparse_jungle",
      "swamp",
      "taiga",
      "windswept_forest",
      "wooded_badlands",
    ].map((biome) => `abandoned_camp_${biome}`),
  ),
  place("pillager_outpost", "Аванпост разбойников", "tower"),
  place("desert_pyramid", "Пирамида в пустыне", "temple"),
  place("jungle_pyramid", "Храм в джунглях", "temple"),
  place("swamp_hut", "Хижина ведьмы", "cauldron"),
  place("igloo", "Иглу", "igloo"),
  place("mansion", "Лесной особняк", "castle"),
  place("monument", "Подводная крепость", "temple"),
  place("ocean_ruin", "Океанские руины", "ruins", [
    "ocean_ruin_cold",
    "ocean_ruin_warm",
  ]),
  place("shipwreck", "Затонувший корабль", "boat", [
    "shipwreck",
    "shipwreck_beached",
  ]),
  place("buried_treasure", "Зарытый клад", "chest"),
  place("mineshaft", "Заброшенная шахта", "minecart", [
    "mineshaft",
    "mineshaft_mesa",
  ]),
  place("trail_ruins", "Занесённые руины", "ruins"),
  place("ruined_portal", "Разрушенный портал", "portal", [
    "ruined_portal",
    "ruined_portal_desert",
    "ruined_portal_jungle",
    "ruined_portal_mountain",
    "ruined_portal_nether",
    "ruined_portal_ocean",
    "ruined_portal_swamp",
  ]),
  place("trial_chambers", "Испытательные камеры", "key"),
  place("ancient_city", "Древний город", "ruins"),
  place("stronghold", "Крепость с порталом", "castle"),
  netherPlace("fortress", "Адская крепость", "castle"),
  netherPlace("bastion_remnant", "Руины бастиона", "gold"),
  endPlace("end_city", "Город Энда", "elytra"),
];

const byCode = new Map(WIKI.map((entry) => [entry.code, entry]));
export const wikiEntry = (code: unknown) =>
  typeof code === "string" ? (byCode.get(code) ?? null) : null;
export const wikiKind = (e: WikiEntry) =>
  e.group === "places" ? "structure" : "biome";
