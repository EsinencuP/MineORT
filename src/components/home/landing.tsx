import Link from "next/link";
import type { ReactNode } from "react";
import {
  EventRow,
  ProjectRow,
  type ProjectRowData,
} from "@/components/plans/plan-row";
import { ButtonLink } from "@/components/ui/button";
import { RowList } from "@/components/ui/row";
import { isEnabled } from "@/lib/flags";
import { pageIsOn } from "@/lib/menu";
import { formatWorldTime } from "@/lib/site/server-snapshot";
import type { PublicServerInfo, ServerStatus } from "@/lib/site/server-status";
import { PHASE_TEXT, phaseOf } from "@/lib/site/world-time";
import type { EventView } from "@/lib/social/events";
import { Mobs } from "./mobs";
import { Sky } from "./sky";

export type LandingProps = {
  server: PublicServerInfo & { worldTime: number | null };
  notice?: ReactNode;
  events: EventView[];
  projects: ProjectRowData[];
  /** Pictures of the players that everybody may see. */
  shots: { id: string; src: string; caption: string }[];
};

const JOIN = "/login?return_to=/onboarding/minecraft";

const STATUS: Record<ServerStatus, string> = {
  online: "Сервер работает",
  offline: "Сервер сейчас не отвечает",
  paused: "Идут технические работы",
  unknown: "Состояние сервера уточняется",
};

const DOINGS = [
  {
    href: "/map",
    art: "landscape",
    title: "Живая карта",
    text: "Весь мир сверху: места игроков, дороги и порталы. На любое место можно дать ссылку.",
  },
  {
    href: "/social/calendar",
    art: "house",
    title: "Общие стройки",
    text: "У проекта есть список того, чего не хватает. Принесите железо или приходите копать.",
  },
  {
    href: "/social/calendar",
    art: "meadow",
    title: "Походы и праздники",
    text: "Экспедиции, ярмарки, конкурсы. В календаре видно, когда собираемся и сколько мест осталось.",
  },
  {
    href: "/social",
    art: "cherry",
    title: "Своя лента",
    text: "Новости и снимки построек видны всем. Разговоры игроков откроются после входа.",
  },
];

const steps = () => [
  ["Войдите через Telegram", "Пароль придумывать не нужно."],
  [
    "Укажите ник и получите доступ",
    isEnabled("ff_invitations")
      ? "Подойдёт приглашение от участника или короткая заявка."
      : "Доступ откроется сразу, ждать никого не нужно.",
  ],
  [
    "Зайдите на сервер",
    "При первом входе игра покажет шесть цифр. Введите их на сайте, и всё готово.",
  ],
];

function Now({ server }: Pick<LandingProps, "server">) {
  const on = server.status === "online";
  const facts = [
    on &&
      server.players !== null &&
      `В игре ${server.players}${server.maxPlayers ? ` из ${server.maxPlayers}` : ""}`,
    server.version && `Версия ${server.version}`,
    on &&
      server.worldTime !== null &&
      `В мире ${formatWorldTime(server.worldTime)}, ${PHASE_TEXT[phaseOf(server.worldTime)]}`,
  ].filter((fact) => typeof fact === "string");
  return (
    <ul
      aria-label="Состояние сервера"
      className="mt-6 flex flex-wrap gap-2 text-sm font-semibold"
    >
      {[STATUS[server.status], ...facts].map((text, n) => (
        <li
          key={text}
          className="bg-surface text-ink inline-flex min-h-9 items-center gap-2 rounded-full px-3.5"
        >
          {n === 0 && (
            <span
              aria-hidden="true"
              className={`size-2.5 rounded-full ${on ? "bg-brand-600" : server.status === "paused" ? "bg-gold" : "bg-edge"}`}
            />
          )}
          {text}
        </li>
      ))}
    </ul>
  );
}

/** The public page: what this server is, what goes on there, how to join. */
export function Landing(p: LandingProps) {
  const doings = DOINGS.filter((d) => pageIsOn(d.href));
  const plans = p.events.length + p.projects.length;
  return (
    <>
      {p.notice && (
        <div className="mx-auto w-full max-w-6xl px-4 pt-4 sm:px-8">
          {p.notice}
        </div>
      )}
      <Sky time={p.server.worldTime} className="landing-hero">
        <div className="mx-auto grid w-full max-w-6xl items-center gap-x-6 px-4 pt-8 sm:px-8 sm:pt-14 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:pt-16">
          <div className="lg:pb-28">
            <h1 className="font-display text-5xl sm:text-6xl">MineOrt V</h1>
            <p className="mt-4 max-w-md text-lg leading-7 sm:text-xl sm:leading-8">
              Сервер Minecraft для своих: общий мир, стройки, события и живая
              карта.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <ButtonLink href={JOIN} className="min-h-12 px-6">
                Начать играть
              </ButtonLink>
              <ButtonLink
                href="/guide"
                variant="secondary"
                className="min-h-12 px-6"
              >
                Как играть
              </ButtonLink>
            </div>
            <Now server={p.server} />
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/art/hero.webp"
            alt="Замок и игрок на острове из блоков"
            width={1200}
            height={952}
            fetchPriority="high"
            className="floating mx-auto mt-6 w-full max-w-lg lg:mt-0 lg:-mr-10 lg:w-[112%] lg:max-w-none"
          />
        </div>
        <Mobs />
      </Sky>

      <div className="mx-auto grid w-full max-w-6xl gap-14 px-4 py-12 sm:gap-20 sm:px-8 sm:py-16">
        {!!doings.length && (
          <section aria-labelledby="doings">
            <h2 id="doings" className="mb-6 text-2xl sm:text-3xl">
              Чем здесь занимаются
            </h2>
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {doings.map((d) => (
                <li
                  key={d.title}
                  className="tile border-line bg-surface rounded-card relative flex flex-col overflow-hidden border"
                >
                  <span className="art-bg grid h-40 place-items-center px-5">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={`/art/${d.art}.webp`}
                      alt=""
                      loading="lazy"
                      className="tile-art max-h-36 w-auto max-w-full"
                    />
                  </span>
                  <span className="grid gap-1.5 p-4">
                    <h3>
                      <Link
                        href={d.href}
                        className="after:absolute after:inset-0"
                      >
                        {d.title}
                      </Link>
                    </h3>
                    <span className="text-ink-muted">{d.text}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {(plans > 0 || p.shots.length > 0) && (
          <section aria-labelledby="now">
            <h2 id="now" className="mb-6 text-2xl sm:text-3xl">
              Что происходит сейчас
            </h2>
            <div
              className={`grid items-start gap-5 ${plans && p.shots.length ? "lg:grid-cols-2" : ""}`}
            >
              {plans > 0 && (
                <RowList>
                  {p.events.map((e) => (
                    <li key={e.id}>
                      <EventRow event={e} />
                    </li>
                  ))}
                  {p.projects.map((project) => (
                    <li key={project.id}>
                      <ProjectRow project={project} />
                    </li>
                  ))}
                </RowList>
              )}
              {!!p.shots.length && (
                <ul
                  aria-label="Снимки игроков"
                  className="grid grid-cols-2 gap-3"
                >
                  {p.shots.map((shot, n) => (
                    <li
                      key={shot.id}
                      className={
                        n === 0 && p.shots.length % 2 ? "col-span-2" : ""
                      }
                    >
                      <Link href={`/social/gallery/${shot.id}`}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={shot.src}
                          alt={shot.caption || "Снимок игрока"}
                          loading="lazy"
                          className={`bg-well rounded-card w-full object-cover ${n === 0 && p.shots.length % 2 ? "aspect-video" : "aspect-[4/3]"}`}
                        />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        )}

        <section aria-labelledby="how">
          <h2 id="how" className="mb-6 text-2xl sm:text-3xl">
            Как начать
          </h2>
          <ol className="grid gap-4 md:grid-cols-3">
            {steps().map(([title, text], n) => (
              <li
                key={title}
                className="border-line bg-surface rounded-card flex gap-4 border p-5"
              >
                <span
                  aria-hidden="true"
                  className="font-display text-brand-700 text-4xl leading-none"
                >
                  {n + 1}
                </span>
                <span className="grid content-start gap-1.5">
                  <h3>{title}</h3>
                  <span className="text-ink-muted">{text}</span>
                </span>
              </li>
            ))}
          </ol>
          <div className="mt-6 flex flex-wrap gap-3">
            <ButtonLink href={JOIN} className="min-h-12 px-6">
              Войти через Telegram
            </ButtonLink>
            <ButtonLink href="/rules" variant="ghost" className="min-h-12 px-4">
              Прочитать правила
            </ButtonLink>
          </div>
        </section>
      </div>
    </>
  );
}
