/**
 * Achievements of a player. Each one also gives a title that can be worn in the profile.
 * `icon` is a sprite of the Atlas map.
 */
export const ACHIEVEMENTS = {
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
export type AchievementCode = keyof typeof ACHIEVEMENTS;
export const isAchievement = (v: unknown): v is AchievementCode =>
  typeof v === "string" && Object.hasOwn(ACHIEVEMENTS, v);
