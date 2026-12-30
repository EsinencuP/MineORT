"use client";

import { useState } from "react";
import { PlaceField } from "@/components/map/place-field";
import { DIM_NAMES, DIMS } from "@/lib/map/dims";

const LABEL = "flex flex-col gap-1.5 font-medium";
const FIELD = "field min-h-11 w-full font-normal";

type Place = {
  place?: string;
  dimension?: string;
  x?: number | null;
  y?: number | null;
  z?: number | null;
};

/** Where the work goes on: a place chosen on the map fills in the rest. */
export function ProjectPlace({ value, map }: { value?: Place; map: boolean }) {
  const [at, setAt] = useState({
    place: value?.place ?? "",
    dimension: value?.dimension ?? "overworld",
    x: String(value?.x ?? ""),
    y: String(value?.y ?? ""),
    z: String(value?.z ?? ""),
  });
  const bind = (name: keyof typeof at) => ({
    name,
    value: at[name],
    onChange: (e: { target: { value: string } }) =>
      setAt({ ...at, [name]: e.target.value }),
    className: FIELD,
  });
  return (
    <>
      {map && (
        <div className="flex flex-wrap items-center gap-2">
          <PlaceField
            name=""
            label="Выбрать на карте"
            onChoose={(m) =>
              setAt({
                place: m.name,
                dimension: m.dim,
                x: String(m.x),
                y: "",
                z: String(m.z),
              })
            }
          />
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className={LABEL}>
          Место
          <input
            {...bind("place")}
            maxLength={120}
            placeholder="Например: спавн, берег озера"
          />
        </label>
        <label className={LABEL}>
          Мир
          <select {...bind("dimension")}>
            {DIMS.map((dim) => (
              <option key={dim} value={dim}>
                {DIM_NAMES[dim]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <fieldset className="grid grid-cols-3 gap-3">
        <legend className="mb-1.5 font-medium">Координаты, по желанию</legend>
        {(["x", "y", "z"] as const).map((name) => (
          <label key={name} className={LABEL}>
            {name.toUpperCase()}
            <input {...bind(name)} type="number" />
          </label>
        ))}
      </fieldset>
    </>
  );
}
