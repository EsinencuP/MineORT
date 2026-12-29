"use client";

import { useState } from "react";
import { savePrivacyAction } from "@/app/actions/guilds";
import { PendingButton } from "@/components/social/pending-button";
import { Card } from "@/components/ui/card";
import {
  ACHIEVEMENTS,
  type AchievementCode,
} from "@/lib/community/achievements";
import {
  LEVELS,
  PRIVACY_ROWS,
  type Level,
  type Privacy,
  type PrivacyRow,
} from "@/lib/community/privacy";

const rows = Object.entries(PRIVACY_ROWS) as [PrivacyRow, string][];
const levels = Object.entries(LEVELS) as [Level, string][];
const MAP_LABEL = "Я на живой карте";
const target =
  "hover:bg-well flex min-h-12 cursor-pointer items-center justify-center";
const field = "field w-full font-normal";

/** "Кто что видит": a table of levels, and beside it what a player says about themselves. */
export function PrivacyForm({
  value,
  titles,
  inGuild,
}: {
  value: Privacy;
  /** Achievements the player has: each one gives a title. */
  titles: AchievementCode[];
  inGuild: boolean;
}) {
  const [seen, setSeen] = useState(value.levels);
  const [map, setMap] = useState(value.map);

  const pick = (
    key: string,
    who: string,
    input: React.ComponentProps<"input">,
  ) => (
    <td key={key} className="p-0">
      <label className={target}>
        <input type="radio" aria-label={who} {...input} />
      </label>
    </td>
  );

  return (
    <form
      action={savePrivacyAction}
      className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_21rem] lg:gap-6"
    >
      <input type="hidden" name="return_to" value="/dashboard/privacy" />
      <Card aria-label="Кто что видит" className="py-2 sm:py-2">
        <table className="w-full border-collapse">
          <caption className="sr-only">
            Для каждой строки выберите, кто её видит
          </caption>
          <thead>
            <tr className="text-ink-muted text-sm">
              <th scope="col" className="text-left font-medium">
                <span className="sr-only">Что показывать</span>
              </th>
              {levels.map(([level, name]) => (
                <th
                  key={level}
                  scope="col"
                  className="h-10 w-24 font-medium max-sm:w-18"
                >
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(([row, name]) => (
              <tr key={row} className="border-line border-t">
                <th scope="row" className="pr-2 text-left font-medium">
                  {name}
                </th>
                {levels.map(([level, who]) =>
                  pick(level, `${name}: ${who}`, {
                    name: `level_${row}`,
                    value: level,
                    checked: seen[row] === level,
                    onChange: () => setSeen({ ...seen, [row]: level }),
                  }),
                )}
              </tr>
            ))}
            <tr className="border-line border-t">
              <th scope="row" className="pr-2 text-left font-medium">
                {MAP_LABEL}
              </th>
              <td>
                <span className="sr-only">Гости живую карту не видят</span>
              </td>
              {(["all", "me"] as const).map((level) =>
                pick(
                  level,
                  `${MAP_LABEL}: ${LEVELS[level === "all" ? "members" : "me"]}`,
                  {
                    name: "map_visibility",
                    value: level === "all" && map === "guild" ? "guild" : level,
                    checked: level === "me" ? map === "me" : map !== "me",
                    onChange: () => setMap(level),
                  },
                ),
              )}
            </tr>
          </tbody>
        </table>
        {(inGuild || map === "guild") && (
          <label className="border-line flex min-h-12 items-center gap-2.5 border-t">
            <input
              type="checkbox"
              checked={map === "guild"}
              disabled={map === "me"}
              onChange={(e) => setMap(e.target.checked ? "guild" : "all")}
            />
            На живой карте меня видит только моя гильдия
          </label>
        )}
        <p className="text-ink-muted border-line border-t py-3 text-sm">
          Координаты домов и личных точек сайт сам не показывает. Модераторы
          видят эти данные всегда: они нужны для разбора жалоб.
        </p>
      </Card>
      <div className="flex flex-col gap-4">
        <Card aria-label="Обо мне" className="flex flex-col gap-4">
          <label className="flex flex-col gap-1.5 font-medium">
            О себе
            <textarea
              name="bio"
              rows={4}
              maxLength={300}
              defaultValue={value.bio}
              className={field}
            />
          </label>
          <label className="flex flex-col gap-1.5 font-medium">
            Титул
            <select
              name="title"
              defaultValue={value.title ?? ""}
              className={`${field} min-h-11`}
            >
              <option value="">Без титула</option>
              {titles.map((code) => (
                <option key={code} value={code}>
                  {ACHIEVEMENTS[code].wear}
                </option>
              ))}
            </select>
            <span className="text-ink-muted text-sm font-normal">
              Титулы дают достижения.
            </span>
          </label>
        </Card>
        <PendingButton pendingText="Сохраняем…">Сохранить</PendingButton>
      </div>
    </form>
  );
}
