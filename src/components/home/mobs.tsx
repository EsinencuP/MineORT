"use client";

import { useState } from "react";

type Mob = { id: string; name: string; says: string[] };

/** Sprites of the map; each answers a press, and the creeper does not like the third one. */
const MOBS: Mob[] = [
  { id: "cow", name: "Корова", says: ["Му-у", "Му?", "Есть пшеница?"] },
  { id: "chicken", name: "Курица", says: ["Ко-ко", "Кудах!"] },
  { id: "villager", name: "Житель", says: ["Хм-м", "Хм", "Изумруды есть?"] },
  { id: "creeper", name: "Крипер", says: ["Пш-ш…", "Пш-ш-ш-ш!", "БУМ"] },
  { id: "cat", name: "Кот", says: ["Мяу", "Крипер, уходи"] },
  { id: "pig", name: "Свинья", says: ["Хрю", "Морковку бы"] },
  { id: "zombie", name: "Зомби", says: ["Э-э-э", "Открой дверь"] },
  { id: "enderman", name: "Эндермен", says: ["Не смотри", "Верни блок"] },
  { id: "bee", name: "Пчела", says: ["Бж-ж", "Не трогай улей"] },
  { id: "warden", name: "Варден", says: ["Я тебя слышу", "Тише"] },
];

/** A toy: the dwellers of the world stand on the grass and answer when they are poked. */
export function Mobs() {
  const [poked, setPoked] = useState<{ id: string; count: number } | null>(
    null,
  );
  const saying = (mob: Mob) =>
    poked?.id === mob.id ? mob.says[(poked.count - 1) % mob.says.length] : null;
  return (
    <ul className="mobs" aria-label="Мобы, которые отвечают на нажатие">
      {MOBS.map((mob) => {
        const says = saying(mob);
        return (
          <li key={mob.id} className="mob">
            <span role="status" className="mob-bubble">
              {says}
            </span>
            <button
              type="button"
              aria-label={`Потрогать: ${mob.name}`}
              title={mob.name}
              onClick={() =>
                setPoked({
                  id: mob.id,
                  count: poked?.id === mob.id ? poked.count + 1 : 1,
                })
              }
            >
              {/* a new key starts the hop again */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                key={says ? poked?.count : "still"}
                src={`/map/ui/markers/${mob.id}.png`}
                alt=""
                width={64}
                height={64}
                className={`pixelated ${says === "БУМ" ? "mob-boom" : says ? "mob-hop" : ""}`}
              />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
