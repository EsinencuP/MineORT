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
  land(
    "plains",
    "Равнины",
    "sunflower",
    ["plains", "sunflower_plains"],
    "meadow",
  ),
  land("meadow", "Луг", "bee", ["meadow"], "meadow"),
  land("forest", "Лес", "tree"),
  land("flower_forest", "Цветочный лес", "tulips"),
  land("birch_forest", "Берёзовый лес", "birch", [
    "birch_forest",
    "old_growth_birch_forest",
  ]),
  land("dark_forest", "Тёмный лес", "dark_oak"),
  land("pale_garden", "Бледный сад", "pale_oak"),
  land("dappled_forest", "Пёстрый лес", "poplar"),
  land("cherry_grove", "Вишнёвая роща", "cherry", ["cherry_grove"], "cherry"),
  land("taiga", "Тайга", "pine", ["taiga", "snowy_taiga"]),
  land("old_growth_taiga", "Реликтовая тайга", "forest", [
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
  land("ice_spikes", "Ледяные пики", "ice_spikes", ["ice_spikes"], "snow"),
  land(
    "snowy_slopes",
    "Заснеженные склоны",
    "snow_mountain",
    ["snowy_slopes", "grove"],
    "snow",
  ),
  land("peaks", "Горные вершины", "mountain", [
    "jagged_peaks",
    "frozen_peaks",
    "stony_peaks",
  ]),
  land("windswept_hills", "Выветренные холмы", "hills", [
    "windswept_hills",
    "windswept_forest",
    "windswept_gravelly_hills",
  ]),
  land("desert", "Пустыня", "dunes"),
  land("savanna", "Саванна", "acacia", [
    "savanna",
    "savanna_plateau",
    "windswept_savanna",
  ]),
  land("badlands", "Бесплодные земли", "canyon", [
    "badlands",
    "eroded_badlands",
    "wooded_badlands",
  ]),
  land("jungle", "Джунгли", "jungle_tree", [
    "jungle",
    "sparse_jungle",
    "bamboo_jungle",
  ]),
  land("swamp", "Болото", "swamp", ["swamp"], "slime"),
  land("mangrove_swamp", "Мангровое болото", "mangrove"),
  land("mushroom_fields", "Грибные поля", "mushroom"),
  land("beach", "Берег", "beach", ["beach", "snowy_beach", "stony_shore"]),
  land("river", "Река", "river", ["river", "frozen_river"]),
  land("ocean", "Океан", "wave", [
    "ocean",
    "deep_ocean",
    "cold_ocean",
    "deep_cold_ocean",
  ]),
  land("warm_ocean", "Тёплый океан", "coral", [
    "warm_ocean",
    "lukewarm_ocean",
    "deep_lukewarm_ocean",
  ]),
  land("frozen_ocean", "Замёрзший океан", "iceberg", [
    "frozen_ocean",
    "deep_frozen_ocean",
  ]),

  cave("lush_caves", "Пышные пещеры", "lush_cave"),
  cave("dripstone_caves", "Карстовые пещеры", "dripstone"),
  cave("sulfur_caves", "Серные пещеры", "sulfur_cave"),
  cave("deep_dark", "Тёмные глубины", "sculk"),

  nether(
    "nether_wastes",
    "Пустоши Незера",
    "nether",
    ["nether_wastes"],
    "lava",
  ),
  nether("soul_sand_valley", "Долина песка душ", "soul_fire"),
  nether("crimson_forest", "Багровый лес", "crimson_fungus"),
  nether("warped_forest", "Искажённый лес", "warped_fungus"),
  nether("basalt_deltas", "Базальтовые дельты", "basalt"),

  end("the_end", "Остров дракона", "dragon"),
  end("end_islands", "Дальние острова Энда", "chorus", [
    "end_highlands",
    "end_midlands",
    "end_barrens",
    "small_end_islands",
  ]),

  place(
    "village",
    "Деревня",
    "town",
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
    "abandoned_camp",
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
  place("pillager_outpost", "Аванпост разбойников", "outpost"),
  place("desert_pyramid", "Пирамида в пустыне", "desert_pyramid"),
  place("jungle_pyramid", "Храм в джунглях", "jungle_temple"),
  place("swamp_hut", "Хижина ведьмы", "witch_hut"),
  place("igloo", "Иглу", "igloo"),
  place("mansion", "Лесной особняк", "mansion"),
  place("monument", "Подводная крепость", "monument"),
  place("ocean_ruin", "Океанские руины", "ocean_ruin", [
    "ocean_ruin_cold",
    "ocean_ruin_warm",
  ]),
  place("shipwreck", "Затонувший корабль", "shipwreck", [
    "shipwreck",
    "shipwreck_beached",
  ]),
  place("buried_treasure", "Зарытый клад", "buried_treasure"),
  place("mineshaft", "Заброшенная шахта", "mineshaft", [
    "mineshaft",
    "mineshaft_mesa",
  ]),
  place("trail_ruins", "Занесённые руины", "trail_ruins"),
  place("ruined_portal", "Разрушенный портал", "ruined_portal", [
    "ruined_portal",
    "ruined_portal_desert",
    "ruined_portal_jungle",
    "ruined_portal_mountain",
    "ruined_portal_nether",
    "ruined_portal_ocean",
    "ruined_portal_swamp",
  ]),
  place("trial_chambers", "Испытательные камеры", "trial_chamber"),
  place("ancient_city", "Древний город", "ancient_city"),
  place("stronghold", "Крепость с порталом", "stronghold"),
  netherPlace("fortress", "Адская крепость", "nether_fortress"),
  netherPlace("bastion_remnant", "Руины бастиона", "bastion"),
  endPlace("end_city", "Город Энда", "end_city"),
];

const byCode = new Map(WIKI.map((entry) => [entry.code, entry]));
export const wikiEntry = (code: unknown) =>
  typeof code === "string" ? (byCode.get(code) ?? null) : null;
export const wikiKind = (e: WikiEntry) =>
  e.group === "places" ? "structure" : "biome";
