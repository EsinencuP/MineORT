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
const radio =
  "m-2.5 size-5.5 cursor-pointer accent-[color:var(--brand-600)] align-middle";
const cell = "border-line h-14 border-b text-center";
const field =
  "bg-paper text-ink border-line w-full rounded-xl border px-3 py-2 text-base";

function Preview({ title, items }: { title: string; items: string[] }) {
  return (
    <Card className="sm:p-5" aria-live="polite">
      <h2 className="text-lg">{title}</h2>
      <ul className="mt-2">
        {["Ник, постройки и публикации", ...items].map((item) => (
          <li key={item} className="py-1">
            <span aria-hidden="true" className="text-brand-700 font-bold">
              ✓{" "}
            </span>
            {item}
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** "Кто что видит" (approved screen A): a table of levels and what a guest and a member will get. */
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
  const visible = (allowed: Level[]) =>
    rows.filter(([row]) => allowed.includes(seen[row])).map(([, name]) => name);

  return (
    <form
      action={savePrivacyAction}
      className="grid items-start gap-7 lg:grid-cols-[minmax(0,1fr)_316px]"
    >
      <input type="hidden" name="return_to" value="/dashboard/privacy" />
      <div className="flex min-w-0 flex-col gap-4">
        <Card className="sm:p-5">
          <table className="w-full border-collapse">
            <caption className="sr-only">
              Для каждой строки выберите, кто её видит
            </caption>
            <thead>
              <tr className="text-ink-muted text-sm max-sm:text-xs">
                <th scope="col">
                  <span className="sr-only">Что</span>
                </th>
                {levels.map(([level, name]) => (
                  <th key={level} scope="col" className="h-10 font-medium">
                    {name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(([row, name]) => (
                <tr key={row}>
                  <th
                    scope="row"
                    className="border-line border-b pr-2 text-left font-medium"
                  >
                    {name}
                  </th>
                  {levels.map(([level, who]) => (
                    <td key={level} className={cell}>
                      <input
                        type="radio"
                        name={`level_${row}`}
                        value={level}
                        checked={seen[row] === level}
                        onChange={() => setSeen({ ...seen, [row]: level })}
                        aria-label={`${name}: ${who}`}
                        className={radio}
                      />
                    </td>
                  ))}
                </tr>
              ))}
              <tr>
                <th
                  scope="row"
                  className="border-line border-b pr-2 text-left font-medium"
                >
                  {MAP_LABEL}
                </th>
                <td className={`${cell} text-ink-muted`}>
                  <span title="Гости живую карту не видят">—</span>
                  <span className="sr-only">Гости живую карту не видят</span>
                </td>
                {(["all", "me"] as const).map((level) => (
                  <td key={level} className={cell}>
                    <input
                      type="radio"
                      name="map_visibility"
                      value={
                        level === "all" && map === "guild" ? "guild" : level
                      }
                      checked={level === "me" ? map === "me" : map !== "me"}
                      onChange={() => setMap(level)}
                      aria-label={`${MAP_LABEL}: ${LEVELS[level === "all" ? "members" : "me"]}`}
                      className={radio}
                    />
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
          {(inGuild || map === "guild") && (
            <label className="mt-2 flex min-h-11 items-center gap-3">
              <input
                type="checkbox"
                checked={map === "guild"}
                disabled={map === "me"}
                onChange={(e) => setMap(e.target.checked ? "guild" : "all")}
                className="size-5.5 shrink-0 accent-[color:var(--brand-600)]"
              />
              На живой карте меня видит только моя гильдия
            </label>
          )}
          <p className="text-ink-muted mt-3 text-sm">
            Администраторы и модераторы видят эти данные всегда: они нужны для
            разбора жалоб.
          </p>
        </Card>

        <Card className="flex flex-col gap-4 sm:p-5">
          <label className="flex flex-col gap-1.5 font-medium">
            О себе, до 300 символов
            <textarea
              name="bio"
              rows={3}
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
              Титул даёт каждое полученное достижение.
            </span>
          </label>
          <PendingButton className="self-start" pendingText="Сохраняем…">
            Сохранить
          </PendingButton>
        </Card>
      </div>
      <div className="flex flex-col gap-4">
        <Preview title="Гость увидит" items={visible(["all"])} />
        <Preview
          title="Участник увидит"
          items={[
            ...visible(["all", "members"]),
            ...(map === "all" ? ["Вас на живой карте"] : []),
          ]}
        />
      </div>
    </form>
  );
}
