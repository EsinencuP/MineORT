/** Biomes and structures of the vanilla world that players discover. */
export type Discovery = {
  code: string;
  name: string;
  kind: "biome" | "structure";
  /** What the game calls it, when that is not the code alone. */
  covers: string[];
};

const entry =
  (kind: Discovery["kind"]) =>
  (code: string, name: string, covers = [code]): Discovery => ({
    code,
    name,
    kind,
    covers,
  });
const biome = entry("biome");
const structure = entry("structure");

export const DISCOVERIES: Discovery[] = [
  biome("plains", "Равнины", ["plains", "sunflower_plains"]),
  biome("meadow", "Луг"),
  biome("forest", "Лес"),
  biome("flower_forest", "Цветочный лес"),
  biome("birch_forest", "Берёзовый лес", [
    "birch_forest",
    "old_growth_birch_forest",
  ]),
  biome("dark_forest", "Тёмный лес"),
  biome("pale_garden", "Бледный сад"),
  biome("dappled_forest", "Пёстрый лес"),
  biome("cherry_grove", "Вишнёвая роща"),
  biome("taiga", "Тайга", ["taiga", "snowy_taiga"]),
  biome("old_growth_taiga", "Реликтовая тайга", [
    "old_growth_pine_taiga",
    "old_growth_spruce_taiga",
  ]),
  biome("snowy_plains", "Снежная равнина"),
  biome("ice_spikes", "Ледяные пики"),
  biome("snowy_slopes", "Заснеженные склоны", ["snowy_slopes", "grove"]),
  biome("peaks", "Горные вершины", [
    "jagged_peaks",
    "frozen_peaks",
    "stony_peaks",
  ]),
  biome("windswept_hills", "Выветренные холмы", [
    "windswept_hills",
    "windswept_forest",
    "windswept_gravelly_hills",
  ]),
  biome("desert", "Пустыня"),
  biome("savanna", "Саванна", [
    "savanna",
    "savanna_plateau",
    "windswept_savanna",
  ]),
  biome("badlands", "Бесплодные земли", [
    "badlands",
    "eroded_badlands",
    "wooded_badlands",
  ]),
  biome("jungle", "Джунгли", ["jungle", "sparse_jungle", "bamboo_jungle"]),
  biome("swamp", "Болото"),
  biome("mangrove_swamp", "Мангровое болото"),
  biome("mushroom_fields", "Грибные поля"),
  biome("beach", "Берег", ["beach", "snowy_beach", "stony_shore"]),
  biome("river", "Река", ["river", "frozen_river"]),
  biome("ocean", "Океан", [
    "ocean",
    "deep_ocean",
    "cold_ocean",
    "deep_cold_ocean",
  ]),
  biome("warm_ocean", "Тёплый океан", [
    "warm_ocean",
    "lukewarm_ocean",
    "deep_lukewarm_ocean",
  ]),
  biome("frozen_ocean", "Замёрзший океан", [
    "frozen_ocean",
    "deep_frozen_ocean",
  ]),
  biome("lush_caves", "Пышные пещеры"),
  biome("dripstone_caves", "Карстовые пещеры"),
  biome("sulfur_caves", "Серные пещеры"),
  biome("deep_dark", "Тёмные глубины"),
  biome("nether_wastes", "Пустоши Незера"),
  biome("soul_sand_valley", "Долина песка душ"),
  biome("crimson_forest", "Багровый лес"),
  biome("warped_forest", "Искажённый лес"),
  biome("basalt_deltas", "Базальтовые дельты"),
  biome("the_end", "Остров дракона"),
  biome("end_islands", "Дальние острова Энда", [
    "end_highlands",
    "end_midlands",
    "end_barrens",
    "small_end_islands",
  ]),
  structure("village", "Деревня", [
    "village_plains",
    "village_desert",
    "village_savanna",
    "village_snowy",
    "village_taiga",
  ]),
  structure("abandoned_camp", "Заброшенный лагерь", [
    "abandoned_camp_bamboo_jungle",
    "abandoned_camp_birch_forest",
    "abandoned_camp_cherry_grove",
    "abandoned_camp_dappled_forest",
    "abandoned_camp_flower_forest",
    "abandoned_camp_forest",
    "abandoned_camp_meadow",
    "abandoned_camp_old_growth_birch_forest",
    "abandoned_camp_old_growth_pine_taiga",
    "abandoned_camp_old_growth_spruce_taiga",
    "abandoned_camp_pale_garden",
    "abandoned_camp_savanna",
    "abandoned_camp_snowy_taiga",
    "abandoned_camp_sparse_jungle",
    "abandoned_camp_swamp",
    "abandoned_camp_taiga",
    "abandoned_camp_windswept_forest",
    "abandoned_camp_wooded_badlands",
  ]),
  structure("pillager_outpost", "Аванпост разбойников"),
  structure("desert_pyramid", "Пирамида в пустыне"),
  structure("jungle_pyramid", "Храм в джунглях"),
  structure("swamp_hut", "Хижина ведьмы"),
  structure("igloo", "Иглу"),
  structure("mansion", "Лесной особняк"),
  structure("monument", "Подводная крепость"),
  structure("ocean_ruin", "Океанские руины", [
    "ocean_ruin_cold",
    "ocean_ruin_warm",
  ]),
  structure("shipwreck", "Затонувший корабль", [
    "shipwreck",
    "shipwreck_beached",
  ]),
  structure("buried_treasure", "Зарытый клад"),
  structure("mineshaft", "Заброшенная шахта", ["mineshaft", "mineshaft_mesa"]),
  structure("trail_ruins", "Занесённые руины"),
  structure("ruined_portal", "Разрушенный портал", [
    "ruined_portal",
    "ruined_portal_desert",
    "ruined_portal_jungle",
    "ruined_portal_mountain",
    "ruined_portal_nether",
    "ruined_portal_ocean",
    "ruined_portal_swamp",
  ]),
  structure("trial_chambers", "Испытательные камеры"),
  structure("ancient_city", "Древний город"),
  structure("stronghold", "Крепость с порталом"),
  structure("fortress", "Адская крепость"),
  structure("bastion_remnant", "Руины бастиона"),
  structure("end_city", "Город Энда"),
];

/** What the database functions take to tell one place from another. */
export const ARTICLES = DISCOVERIES.map(({ code, kind, covers }) => ({
  code,
  kind,
  covers,
}));

const names = new Map(DISCOVERIES.map((d) => [d.code, d.name]));
export const discoveryName = (code: string) => names.get(code);
