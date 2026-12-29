import { plural } from "./plural";

const PARTS: [string, [string, string, string]][] = [
  ["players", ["игрок заходил", "игрока заходили", "игроков заходили"]],
  ["builds", ["новая постройка", "новые постройки", "новых построек"]],
  ["projects", ["проект завершён", "проекта завершены", "проектов завершено"]],
  ["events", ["событие прошло", "события прошли", "событий прошло"]],
  ["discoveries", ["новое открытие", "новых открытия", "новых открытий"]],
];

/** The week in one line; what did not happen is left out. */
export const weekLine = (numbers: Record<string, number>) =>
  PARTS.filter(([key]) => numbers[key] > 0)
    .map(([key, forms]) => plural(numbers[key], ...forms))
    .join(", ");
