import Link from "next/link";
import { mapHref, PlaceCard } from "@/components/map/mini-map";
import { Card } from "@/components/ui/card";
import { fullDate } from "@/lib/site/dates";
import { plural } from "@/lib/site/plural";
import type { Place } from "@/lib/social/builds";
import {
  WIKI,
  WIKI_GROUPS,
  wikiKind,
  type WikiEntry,
} from "@/lib/wiki/catalogue";
import type { WikiFacts } from "@/lib/wiki/facts";
import { WIKI_TEXTS } from "@/lib/wiki/texts";

/** Null when the site could not read what the server knows: the articles stay complete without it. */
export type Facts = Map<string, WikiFacts> | null;

const TILE =
  "border-line bg-surface hover:border-brand-500 rounded-btn flex h-full items-center gap-3 border p-3";

function Icon({ entry, size = 32 }: { entry: WikiEntry; size?: number }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/map/ui/markers/${entry.icon}.png`}
      alt=""
      width={size}
      height={size}
      className="pixelated shrink-0"
    />
  );
}

function EntryTile({
  entry,
  facts,
  current,
}: {
  entry: WikiEntry;
  facts: Facts;
  current?: boolean;
}) {
  const f = facts?.get(entry.code);
  return (
    <Link
      href={`/wiki/${entry.code}`}
      aria-current={current ? "page" : undefined}
      className={`${TILE} aria-[current=page]:border-brand-500 aria-[current=page]:bg-well`}
    >
      <Icon entry={entry} />
      <span className="min-w-0">
        <b className="block font-semibold break-words hyphens-auto">
          {entry.name}
        </b>
        {facts && facts.size > 0 && (
          <span className="text-ink-muted block text-sm">
            {!f
              ? "Не найдено"
              : f.mineAt
                ? "✓ Вы были"
                : plural(
                    f.visitors,
                    "игрок был",
                    "игрока были",
                    "игроков были",
                  )}
          </span>
        )}
      </span>
    </Link>
  );
}

/** All the articles, by the part of the world they are about. */
export function WikiIndex({ facts }: { facts: Facts }) {
  const count = (kind: string) => {
    const all = WIKI.filter((e) => wikiKind(e) === kind);
    const found = all.filter((e) => facts?.has(e.code)).length;
    const mine = all.filter((e) => facts?.get(e.code)?.mineAt).length;
    return { all: all.length, found, mine };
  };
  const totals = [
    { label: "Биомы", ...count("biome") },
    { label: "Строения", ...count("structure") },
  ];
  const visited = totals.some((t) => t.mine > 0);
  return (
    <>
      <h1 className="text-[clamp(1.5rem,4vw,2.1rem)] leading-tight">
        Энциклопедия мира
      </h1>
      <p className="mt-2 max-w-[62ch]">
        Биомы и строения: чем они интересны и что там взять. Открытия
        записываются сами, пока вы играете.
      </p>
      {facts && facts.size > 0 && (
        <dl className="mt-5 grid max-w-2xl grid-cols-2 gap-2.5">
          {totals.map((t) => (
            <div
              key={t.label}
              className="border-line bg-surface rounded-btn flex flex-col border px-4 py-3"
            >
              <dt className="text-ink-muted order-1 text-sm">
                {t.label}: открыто на сервере
                {visited && `, у вас ${t.mine}`}
              </dt>
              <dd className="text-xl font-semibold">
                {t.found} из {t.all}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {Object.entries(WIKI_GROUPS).map(([group, title]) => (
        <section key={group} aria-labelledby={group} className="mt-7">
          <h2 id={group} className="mb-3 text-xl">
            {title}
          </h2>
          <ul className="grid grid-cols-2 gap-2.5 max-[359px]:grid-cols-1 sm:grid-cols-3 lg:grid-cols-4">
            {WIKI.filter((e) => e.group === group).map((e) => (
              <li key={e.code}>
                <EntryTile entry={e} facts={facts} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}

export type Nearby = {
  id: string;
  href: string;
  title: string;
  note: string;
};

export type WikiArticleProps = {
  entry: WikiEntry;
  facts: Facts;
  places: Place[];
  /** Builds and events at those places. */
  nearby: Nearby[];
  /** The page itself, to come back to from the map. */
  here: string;
  hasMap: boolean;
};

/** One article (approved screen A): the picture, what the server knows and where it is on the map. */
export function WikiArticle({
  entry: e,
  facts,
  places,
  nearby,
  here,
  hasMap,
}: WikiArticleProps) {
  const f = facts?.get(e.code);
  const text = WIKI_TEXTS[e.code];
  const slots = f && [
    [fullDate(f.firstAt), "первое открытие"],
    [f.finder ?? "Имя скрыто", "кто нашёл"],
    [String(f.visitors), "побывали здесь"],
    f.mineAt
      ? ["Вы тоже", `с ${fullDate(f.mineAt)}`]
      : ["Вы ещё нет", "всё впереди"],
  ];
  return (
    <div className="mt-4 grid items-start gap-7 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="min-w-0">
        <div className="art-bg grid h-56 place-items-center overflow-hidden rounded-(--radius-card) sm:h-72">
          {e.art ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={`/art/${e.art}.webp`}
              alt=""
              className="h-full object-contain p-4"
            />
          ) : (
            <Icon entry={e} size={128} />
          )}
        </div>
        <h1 className="mt-5 text-[clamp(1.5rem,4vw,2.1rem)] leading-tight">
          {e.name}
        </h1>
        <p className="mt-2 max-w-[62ch]">{text.about}</p>
        {slots ? (
          <dl className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {slots.map(([value, label]) => (
              <div
                key={label}
                className="border-line bg-surface rounded-btn flex flex-col border px-4 py-3"
              >
                <dt className="text-ink-muted order-1 text-sm">{label}</dt>
                <dd className="font-semibold break-words">{value}</dd>
              </div>
            ))}
          </dl>
        ) : (
          facts && (
            <p className="text-ink-muted mt-4">
              На сервере здесь ещё никто не был.
            </p>
          )
        )}
        <h2 className="mt-6 mb-2 text-xl">Что взять</h2>
        <p className="max-w-[62ch]">{text.take}</p>
      </div>
      <Card className="flex flex-col gap-3 sm:p-5">
        <h2 className="text-lg">Где на карте</h2>
        {places.length > 0 ? (
          <>
            <PlaceCard place={places[0]} back={here} />
            {places.slice(1).map((p) => (
              <a
                key={p.id}
                href={mapHref(p.id, here)}
                className="inline-flex min-h-11 items-center break-words underline underline-offset-4"
              >
                {p.name}
              </a>
            ))}
          </>
        ) : (
          <p className="text-ink-muted">
            Пока не отмечено. Участник может связать со статьёй свою метку в
            Atlas.
          </p>
        )}
        {hasMap && (
          <a
            href={`/map?wiki=${e.code}&back=${encodeURIComponent(here)}`}
            className="inline-flex min-h-11 items-center underline underline-offset-4"
          >
            Статья в Atlas
          </a>
        )}
        {nearby.length > 0 && (
          <>
            <h2 className="mt-2 text-lg">Рядом</h2>
            <ul className="flex flex-col gap-1">
              {nearby.map((n) => (
                <li key={n.id}>
                  <Link
                    href={n.href}
                    className="hover:bg-well rounded-btn -mx-2 flex min-h-11 flex-col justify-center px-2 py-1"
                  >
                    <span className="font-medium break-words">{n.title}</span>
                    <span className="text-ink-muted text-sm">{n.note}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>
      <section
        aria-labelledby="group"
        className="border-line min-w-0 border-t pt-6 lg:col-span-2"
      >
        <h2 id="group" className="mb-3 text-xl">
          {WIKI_GROUPS[e.group]}
        </h2>
        <ul className="grid grid-cols-2 gap-2.5 max-[359px]:grid-cols-1 sm:grid-cols-3 lg:grid-cols-4">
          {WIKI.filter((x) => x.group === e.group).map((x) => (
            <li key={x.code}>
              <EntryTile entry={x} facts={facts} current={x === e} />
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
