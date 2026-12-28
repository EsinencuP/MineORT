import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { mapHref, PlaceCard } from "@/components/map/mini-map";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Card } from "@/components/ui/card";
import { requireFlag } from "@/lib/flags";
import { safely } from "@/lib/safe";
import { getViewer } from "@/lib/social/viewer";
import { fullDate } from "@/lib/site/dates";
import { WIKI, WIKI_GROUPS, wikiEntry } from "@/lib/wiki/catalogue";
import { wikiFacts, wikiPlaces } from "@/lib/wiki/facts";
import { WIKI_TEXTS } from "@/lib/wiki/texts";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: PageProps<"/wiki/[code]">): Promise<Metadata> {
  return { title: wikiEntry((await params).code)?.name ?? "Энциклопедия" };
}

export default async function WikiArticle({
  params,
}: PageProps<"/wiki/[code]">) {
  await requireFlag("ff_community_wiki");
  const e = wikiEntry((await params).code);
  if (!e) notFound();
  const viewer = await getViewer();
  const here = `/wiki/${e.code}`;
  const [facts, places] = await Promise.all([
    safely("wiki facts", () => wikiFacts(viewer, [e]), null),
    safely("wiki places", () => wikiPlaces(e.code), []),
  ]);
  const f = facts?.get(e.code);
  const text = WIKI_TEXTS[e.code];
  const slots = f && [
    [fullDate(f.firstAt), "первое открытие"],
    [f.finder ?? "Имя скрыто", "кто нашёл"],
    [String(f.visitors), "игроков побывали"],
    f.mineAt
      ? ["Вы тоже", `с ${fullDate(f.mineAt)}`]
      : ["Вы ещё нет", "всё впереди"],
  ];
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-8">
      <Breadcrumbs
        items={[{ label: "Энциклопедия", href: "/wiki" }, { label: e.name }]}
      />
      <div className="mt-4 grid items-start gap-7 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0">
          <div className="art-bg grid h-56 place-items-center overflow-hidden rounded-(--radius-card) sm:h-72">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={
                e.art ? `/art/${e.art}.webp` : `/map/ui/markers/${e.icon}.png`
              }
              alt=""
              className={
                e.art ? "h-full object-contain p-4" : "pixelated size-32"
              }
            />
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
                На сервере здесь пока никто не отметился.
              </p>
            )
          )}
          <h2 className="mt-6 mb-2 text-xl">Что взять</h2>
          <p className="max-w-[62ch]">{text.take}</p>
          <h2 className="mt-7 mb-3 text-xl">{WIKI_GROUPS[e.group]}</h2>
          <ul className="flex flex-wrap gap-2">
            {WIKI.filter((x) => x.group === e.group && x !== e).map((x) => (
              <li key={x.code}>
                <Link
                  href={`/wiki/${x.code}`}
                  className="border-line hover:bg-well rounded-btn inline-flex min-h-11 items-center border px-3"
                >
                  {x.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <Card className="flex flex-col gap-3 sm:p-5">
          <h2 className="text-lg">Где на карте</h2>
          <PlaceCard place={places[0] ?? null} back={here} />
          {places.slice(1).map((p) => (
            <a
              key={p.id}
              href={mapHref(p.id, here)}
              className="break-words underline underline-offset-4"
            >
              {p.name}
            </a>
          ))}
        </Card>
      </div>
    </div>
  );
}
