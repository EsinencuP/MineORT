import Link from "next/link";
import { mapHref, PlaceCard } from "@/components/map/mini-map";
import { buttonClass } from "@/components/ui/button-styles";
import { Card } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { PageHead } from "@/components/ui/page";
import { RowLink, RowList } from "@/components/ui/row";
import { SearchForm } from "@/components/ui/search-form";
import { StatLine } from "@/components/ui/stat-line";
import { Tabs } from "@/components/ui/tabs";
import { fullDate } from "@/lib/site/dates";
import { plural } from "@/lib/site/plural";
import type { Place } from "@/lib/social/builds";
import { WIKI, type WikiEntry, type WikiGroup } from "@/lib/wiki/catalogue";
import type { WikiFacts } from "@/lib/wiki/facts";
import { WIKI_TEXTS } from "@/lib/wiki/texts";

/** Null when the site could not read what the server knows: the articles stay complete without it. */
export type Facts = Map<string, WikiFacts> | null;

/** Short names of the groups: the map writes them in full. */
const TABS: Record<WikiGroup, string> = {
  land: "Верхний мир",
  caves: "Пещеры",
  nether: "Незер",
  end: "Энд",
  places: "Строения",
};

const TILE =
  "border-line bg-surface hover:border-brand-600 rounded-btn flex h-full items-center gap-3 border p-3";

function ItemPicture({
  entry,
  size = 32,
  dim,
}: {
  entry: WikiEntry;
  size?: number;
  /** Not found yet: drawn in grey. */
  dim?: boolean;
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/map/ui/markers/${entry.icon}.png`}
      alt=""
      width={size}
      height={size}
      className={`pixelated shrink-0 ${dim ? "opacity-50 grayscale" : ""}`}
    />
  );
}

function EntryTile({ entry, facts }: { entry: WikiEntry; facts: Facts }) {
  const f = facts?.get(entry.code);
  const known = !!facts && facts.size > 0;
  return (
    <Link href={`/wiki/${entry.code}`} className={TILE}>
      <ItemPicture entry={entry} dim={known && !f} />
      <span className="min-w-0">
        <b className="block leading-snug font-semibold break-words hyphens-auto">
          {entry.name}
        </b>
        {known && (
          <span className="text-ink-muted block text-sm">
            {!f ? (
              "Не найдено"
            ) : f.mineAt ? (
              <span className="text-ok inline-flex items-center gap-1">
                <Icon name="check" size={16} />
                Вы были
              </span>
            ) : (
              plural(f.visitors, "игрок был", "игрока были", "игроков были")
            )}
          </span>
        )}
      </span>
    </Link>
  );
}

function Tiles({ entries, facts }: { entries: WikiEntry[]; facts: Facts }) {
  return (
    <ul className="grid grid-cols-2 gap-2.5 max-[359px]:grid-cols-1 sm:grid-cols-3 lg:grid-cols-4">
      {entries.map((e) => (
        <li key={e.code}>
          <EntryTile entry={e} facts={facts} />
        </li>
      ))}
    </ul>
  );
}

/** All the articles: a tab for each part of the world, or what the search has found. */
export function WikiIndex({ facts, q = "" }: { facts: Facts; q?: string }) {
  const wanted = q.trim().toLocaleLowerCase("ru");
  const found = wanted
    ? WIKI.filter((e) => e.name.toLocaleLowerCase("ru").includes(wanted))
    : null;
  const known = WIKI.filter((e) => facts?.has(e.code)).length;
  const mine = WIKI.filter((e) => facts?.get(e.code)?.mineAt).length;
  return (
    <>
      <PageHead
        title="Энциклопедия"
        action={
          <SearchForm
            action="/wiki"
            label="Биом или строение"
            value={q}
            className="w-full sm:w-80"
          />
        }
      >
        {known > 0
          ? `Открыто на сервере ${known} из ${WIKI.length}${mine ? `, вами ${mine}` : ""}`
          : "Биомы и строения: чем интересны и что там взять"}
      </PageHead>
      {found ? (
        <>
          {found.length ? (
            <Tiles entries={found} facts={facts} />
          ) : (
            <p>Ничего не нашли по запросу «{q}».</p>
          )}
          <Link
            href="/wiki"
            className="text-brand-700 mt-3 inline-flex min-h-11 items-center font-semibold"
          >
            Показать всё
          </Link>
        </>
      ) : (
        <Tabs
          label="Части мира"
          tabs={Object.entries(TABS).map(([group, label]) => ({
            id: group,
            label,
            content: (
              <Tiles
                entries={WIKI.filter((e) => e.group === group)}
                facts={facts}
              />
            ),
          }))}
        />
      )}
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

/** One article: what it is and what to take there, beside it the picture and the map. */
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
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-8">
      <div className="min-w-0">
        <h1>{e.name}</h1>
        <p className="mt-2 max-w-[68ch] text-lg leading-7">{text.about}</p>
        <h2 className="mt-5 mb-1">Что взять</h2>
        <p className="max-w-[68ch]">{text.take}</p>
        {f ? (
          <StatLine
            className="border-line mt-6 border-t pt-4"
            items={[
              { label: "первое открытие", value: fullDate(f.firstAt) },
              { label: "кто нашёл", value: f.finder ?? "Имя скрыто" },
              { label: "побывали здесь", value: String(f.visitors) },
              {
                label: "вы здесь",
                value: f.mineAt ? fullDate(f.mineAt) : "Ещё не были",
              },
            ]}
          />
        ) : (
          facts && (
            <p className="text-ink-muted mt-5">
              На сервере здесь ещё никто не был.
            </p>
          )
        )}
      </div>
      <div className="flex min-w-0 flex-col gap-4">
        <div className="bg-well rounded-card grid h-40 place-items-center overflow-hidden max-lg:hidden">
          {e.art ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={`/art/${e.art}.webp`}
              alt=""
              className="h-full object-contain p-3"
            />
          ) : (
            <ItemPicture entry={e} size={96} />
          )}
        </div>
        <Card aria-labelledby="place" className="flex flex-col gap-3">
          <h2 id="place">Где на карте</h2>
          {places.length > 0 ? (
            <>
              <PlaceCard place={places[0]} back={here} />
              {places.slice(1, 5).map((p) => (
                <a
                  key={p.id}
                  href={mapHref(p.id, here)}
                  className="text-brand-700 inline-flex min-h-11 items-center font-semibold break-words"
                >
                  {p.name}
                </a>
              ))}
            </>
          ) : (
            <>
              <p className="text-ink-muted">Пока никто не отметил.</p>
              {hasMap && (
                <a
                  href={`/map?wiki=${e.code}&back=${encodeURIComponent(here)}`}
                  className={buttonClass("secondary")}
                >
                  <Icon name="map" />
                  Открыть карту
                </a>
              )}
            </>
          )}
        </Card>
        {nearby.length > 0 && (
          <section aria-labelledby="near">
            <h2 id="near" className="mb-2">
              Рядом
            </h2>
            <RowList>
              {nearby.map((n) => (
                <li key={n.id}>
                  <RowLink
                    href={n.href}
                    icon={n.href.includes("/calendar/") ? "calendar" : "cube"}
                    title={n.title}
                    note={n.note}
                  />
                </li>
              ))}
            </RowList>
          </section>
        )}
      </div>
    </div>
  );
}
