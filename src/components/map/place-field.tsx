"use client";

import { useId, useState } from "react";
import { buttonClass } from "@/components/ui/button-styles";
import { Icon } from "@/components/ui/icon";
import { DIM_NAMES, DIMS, type Dim } from "@/lib/map/dims";

export type PlaceChoice = { id: string; name: string; icon: string; dim: Dim };
/** On the list a place also has its point. */
type Listed = PlaceChoice & { x: number; z: number };

/** So many places are offered at once; the rest are found by name. */
const SHOWN = 30;

let known: Promise<Listed[]> | null = null;
/** Every place this player may see, read once, when somebody is about to choose. */
const readPlaces = () =>
  (known ??= Promise.all(
    DIMS.map(async (dim) => {
      const res = await fetch(`/api/map/markers?dim=${dim}`);
      if (!res.ok) throw new Error(String(res.status));
      return ((await res.json()) as { markers: Listed[] }).markers;
    }),
  )
    .then((all) =>
      all
        .flat()
        .filter((place) => place.name)
        .reverse(),
    )
    .catch((error) => {
      known = null; // the next press asks again
      throw error;
    }));

export const PlaceIcon = ({
  icon,
  size = 24,
}: {
  icon: string;
  size?: number;
}) => (
  // eslint-disable-next-line @next/next/no-img-element
  <img
    src={`/map/ui/markers/${icon}.png`}
    alt=""
    width={size}
    height={size}
    className="pixelated shrink-0"
  />
);

/**
 * Ties what is written or shown to a place of the map. Its parts lie in the row of the form that
 * holds it (`contents`), and the list of places opens under that row.
 */
export function PlaceField({
  name,
  link = false,
  value = null,
  label = "Место на карте",
  onChoose,
}: {
  name: string;
  /** Sends the address of the place on the map, not its id. */
  link?: boolean;
  value?: PlaceChoice | null;
  label?: string;
  onChoose?: (place: Listed) => void;
}) {
  const id = useId();
  const [chosen, choose] = useState(value);
  const [open, setOpen] = useState(false);
  const [places, setPlaces] = useState<Listed[] | "failed" | null>(null);
  const [query, setQuery] = useState("");
  const term = query.trim().toLowerCase();
  const found = Array.isArray(places)
    ? places.filter((place) => place.name.toLowerCase().includes(term))
    : [];
  const take = (place: Listed) => {
    choose(place);
    setOpen(false);
    onChoose?.(place);
  };
  return (
    <div className="contents">
      <input
        type="hidden"
        name={name}
        value={chosen ? (link ? `/map?m=${chosen.id}` : chosen.id) : ""}
      />
      {chosen ? (
        <span className="bg-brand-50 inline-flex min-h-11 max-w-full items-center gap-2 rounded-full pl-3 font-semibold">
          <PlaceIcon icon={chosen.icon} />
          <span className="truncate">{chosen.name}</span>
          <button
            type="button"
            aria-label={`Убрать место ${chosen.name}`}
            onClick={() => choose(null)}
            className="inline-flex size-11 shrink-0 items-center justify-center"
          >
            <Icon name="close" size={16} />
          </button>
        </span>
      ) : (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => {
            setOpen(!open);
            if (!open) readPlaces().then(setPlaces, () => setPlaces("failed"));
          }}
          className={buttonClass("secondary", "rounded-full!")}
        >
          <Icon name="pin" />
          {label}
        </button>
      )}
      {open && !chosen && (
        <div
          id={id}
          className="border-line rounded-card order-last basis-full border p-2"
        >
          <input
            type="search"
            autoFocus
            aria-label="Найти место"
            placeholder="Название места"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            // Enter chooses the first one, it must not send the form
            onKeyDown={(e) => {
              if (e.key === "Escape") setOpen(false);
              if (e.key !== "Enter") return;
              e.preventDefault();
              if (found[0]) take(found[0]);
            }}
            className="field min-h-11 w-full"
          />
          {found.length > 0 ? (
            <ul className="mt-2 grid max-h-60 gap-0.5 overflow-y-auto sm:grid-cols-2">
              {found.slice(0, SHOWN).map((place) => (
                <li key={place.id}>
                  <button
                    type="button"
                    onClick={() => {
                      take(place);
                    }}
                    className="hover:bg-well rounded-btn flex min-h-11 w-full items-center gap-3 px-2 text-left"
                  >
                    <PlaceIcon icon={place.icon} size={32} />
                    <span className="min-w-0">
                      <span className="block truncate font-medium">
                        {place.name}
                      </span>
                      <span className="text-ink-muted block text-sm">
                        {DIM_NAMES[place.dim]}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p role="status" className="text-ink-muted px-2 py-3">
              {places === null
                ? "Читаем карту…"
                : places === "failed"
                  ? "Карта сейчас не отвечает. Попробуйте позже."
                  : term
                    ? "Такого места нет."
                    : "На карте пока нет меток."}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
