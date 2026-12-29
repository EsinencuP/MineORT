"use client";

import { useState } from "react";
import { DIM_NAMES } from "@/lib/map/dims";
import type { PlaceOption } from "@/lib/map/collections";

const ROUND =
  "border-line hover:bg-well rounded-btn grid size-11 shrink-0 place-items-center border disabled:opacity-40";
const SHOWN = 8;

function Place({ place }: { place: PlaceOption }) {
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`/map/ui/markers/${place.icon}.png`}
        alt=""
        width={24}
        height={24}
        className="pixelated shrink-0"
      />
      <span className="min-w-0 flex-1 text-left break-words">
        {place.name || "Без названия"}
        {place.dim !== "overworld" && (
          <span className="text-ink-muted text-sm">
            {" "}
            · {DIM_NAMES[place.dim]}
          </span>
        )}
      </span>
    </>
  );
}

/** Chooses places of the map and puts them in order. The form gets one `place` per choice. */
export function PlacePicker({
  options,
  initial = [],
  max,
}: {
  options: PlaceOption[];
  initial?: string[];
  max: number;
}) {
  const byId = new Map(options.map((o) => [o.id, o]));
  const [chosen, setChosen] = useState(() =>
    initial.filter((id) => byId.has(id)),
  );
  const [query, setQuery] = useState("");
  const wanted = query.trim().toLocaleLowerCase("ru");
  const found = options.filter(
    (o) =>
      !chosen.includes(o.id) && o.name.toLocaleLowerCase("ru").includes(wanted),
  );
  const move = (from: number, to: number) => {
    const next = [...chosen];
    next.splice(to, 0, ...next.splice(from, 1));
    setChosen(next);
  };

  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-1 text-sm font-medium">
        Места, {chosen.length} из {max}
      </legend>
      {chosen.length > 0 && (
        <ol className="flex flex-col gap-2">
          {chosen.map((id, i) => {
            const place = byId.get(id)!;
            return (
              <li key={id} className="flex items-center gap-2">
                <input type="hidden" name="place" value={id} />
                <Place place={place} />
                <button
                  type="button"
                  className={ROUND}
                  disabled={i === 0}
                  onClick={() => move(i, i - 1)}
                  aria-label={`Выше: ${place.name}`}
                >
                  ↑
                </button>
                <button
                  type="button"
                  className={ROUND}
                  disabled={i === chosen.length - 1}
                  onClick={() => move(i, i + 1)}
                  aria-label={`Ниже: ${place.name}`}
                >
                  ↓
                </button>
                <button
                  type="button"
                  className={ROUND}
                  onClick={() => setChosen(chosen.filter((c) => c !== id))}
                  aria-label={`Убрать: ${place.name}`}
                >
                  ✕
                </button>
              </li>
            );
          })}
        </ol>
      )}
      {chosen.length < max && (
        <>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
            placeholder="Найти метку"
            aria-label="Найти метку"
            className="bg-paper text-ink border-line min-h-11 rounded-xl border px-3 text-base"
          />
          <ul className="grid gap-2 sm:grid-cols-2">
            {found.slice(0, SHOWN).map((place) => (
              <li key={place.id}>
                <button
                  type="button"
                  onClick={() => setChosen([...chosen, place.id])}
                  className="border-line hover:border-brand-500 rounded-btn flex min-h-11 w-full items-center gap-2 border px-3 py-1.5"
                >
                  <Place place={place} />
                  <span aria-hidden="true">+</span>
                </button>
              </li>
            ))}
          </ul>
          <p className="text-ink-muted text-sm" aria-live="polite">
            {!options.length
              ? "На карте пока нет меток, которые вы видите."
              : !found.length
                ? "Таких меток нет."
                : found.length > SHOWN &&
                  `Ещё ${found.length - SHOWN}: уточните название.`}
          </p>
        </>
      )}
    </fieldset>
  );
}
