import Link from "next/link";
import type { ReactNode } from "react";
import { crowd } from "@/components/events/event-tile";
import { EventHour, EventLeaf } from "@/components/events/event-time";
import { QuickSignUp } from "@/components/events/quick-sign-up";
import { mapHref } from "@/components/map/mini-map";
import { GameCodeForm } from "@/components/portal/game-code-form";
import { MinecraftAvatar } from "@/components/portal/minecraft-avatar";
import { ProgressBar } from "@/components/ui/progress-bar";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { DIM_NAMES, type Dim } from "@/lib/map/dims";
import type { VisibleBlock } from "@/lib/menu";
import type { Cta } from "@/lib/onboarding/stage";
import { shortDate } from "@/lib/site/dates";
import type { ServerOverviewInfo } from "@/lib/site/server-status";
import type { EventView } from "@/lib/social/events";
import { ServerOverview } from "./server-overview";

export type HomeProps = {
  blocks: VisibleBlock[];
  server: ServerOverviewInfo;
  /** Only for those who may join. */
  address: string | null;
  /** Null for a guest. */
  player: { nick: string | null } | null;
  /** The next step; null for somebody who already plays. */
  step: Cta | null;
  /** The game waits for the six digits. */
  code: boolean;
  notice?: ReactNode;
  events: EventView[];
  projects: {
    id: string;
    title: string;
    progress: number;
    openNeeds: number;
  }[];
  poll: { question: string; voted: boolean } | null;
  posts: {
    id: string;
    name: string;
    nick: string | null;
    body: string;
    createdAt: string;
    image: string | null;
  }[];
  places: { id: string; name: string; icon: string; dim: Dim }[];
};

const ROW =
  "hover:bg-well rounded-btn -mx-2 flex min-h-11 items-center gap-3 px-2 py-2";

/** A block of the menu with what is new in it, and all its pages under that. */
function Block({
  block,
  empty,
  children,
}: {
  block?: VisibleBlock;
  /** One line instead of the rows when there is nothing yet. */
  empty?: string | false;
  children?: ReactNode;
}) {
  if (!block) return null;
  return (
    <Card
      aria-label={block.label}
      className="mb-4 flex min-w-0 break-inside-avoid flex-col"
    >
      <h2 className="mb-2 flex items-center gap-2.5 text-lg">
        <Icon name={block.icon} size={24} className="text-brand-700" />
        {block.label}
      </h2>
      {empty ? <p className="text-ink-muted py-1">{empty}</p> : children}
      <nav
        aria-label={`Разделы: ${block.label}`}
        className="mt-auto flex flex-wrap gap-x-5 pt-2"
      >
        {block.children.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="text-brand-700 inline-flex min-h-11 items-center font-semibold hover:underline"
          >
            {item.label}
          </Link>
        ))}
      </nav>
    </Card>
  );
}

function Hero({ player, step, code }: HomeProps) {
  const name = player?.nick;
  return (
    <section
      aria-labelledby="hero"
      className="art-bg rounded-card relative isolate flex flex-col justify-center overflow-hidden p-5 sm:min-h-64 sm:p-8 lg:min-h-72"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/art/hero.webp"
        alt=""
        width={1200}
        height={952}
        decoding="async"
        className="pointer-events-none absolute -right-10 -bottom-20 -z-10 hidden w-100 max-w-none sm:block lg:-right-6 lg:-bottom-24 lg:w-112"
      />
      <div className="max-w-md sm:max-w-[21rem] lg:max-w-[23rem]">
        <h1
          id="hero"
          className={
            player
              ? "flex items-center gap-3"
              : "font-display text-4xl sm:text-5xl"
          }
        >
          {player ? (
            <>
              <MinecraftAvatar nick={name} size={56} />
              <span>
                {name ? `${name}, с\u00a0возвращением` : "С возвращением"}
              </span>
            </>
          ) : (
            "MineOrt V"
          )}
        </h1>
        {!player && (
          <p className="mt-3 max-w-[19rem] text-lg leading-7">
            Сервер Minecraft для своих: общий мир, стройки, события и живая
            карта.
          </p>
        )}
        {code ? (
          <div className="bg-surface rounded-card mt-4 p-4">
            <p className="mb-3">
              Зайдите в игру. Она покажет шесть цифр, введите их здесь.
            </p>
            <GameCodeForm back="/" />
          </div>
        ) : (
          <div className="mt-5 flex flex-wrap gap-3">
            {step ? (
              <>
                <ButtonLink href={step.href} className="min-h-12 px-6">
                  {step.label}
                </ButtonLink>
                {step.secondary && (
                  <ButtonLink
                    href={step.secondary.href}
                    variant="secondary"
                    className="min-h-12 px-6"
                  >
                    {step.secondary.label}
                  </ButtonLink>
                )}
              </>
            ) : (
              <>
                <ButtonLink href="/social?new=1" className="min-h-12 px-4">
                  <Icon name="edit" />
                  Написать
                </ButtonLink>
                <ButtonLink
                  href="/map"
                  variant="secondary"
                  className="min-h-12 px-4"
                >
                  <Icon name="map" />
                  Карта мира
                </ButtonLink>
              </>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

/** The start page: the next step, the server, and every block with what is new in it. */
export function HomeView(p: HomeProps) {
  const block = (label: string) => p.blocks.find((b) => b.label === label);
  const plans = p.events.length + p.projects.length + (p.poll ? 1 : 0);
  return (
    <div className="mx-auto grid w-full max-w-6xl gap-4 px-4 py-4 sm:px-8 sm:py-6">
      {p.notice}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Hero {...p} />
        <ServerOverview info={p.server} address={p.address} />
      </div>
      {/* columns of even height, however much there is to show in each block */}
      <div className="-mb-4 items-start gap-4 md:max-lg:grid md:max-lg:grid-cols-2 md:max-lg:gap-y-0 lg:columns-3">
        <Block
          block={block("Планы")}
          empty={!plans && "Пока ничего не запланировано."}
        >
          <ul>
            {p.events.map((e, n) => (
              <li key={e.id}>
                <Link href={`/social/calendar/${e.id}`} className={ROW}>
                  <EventLeaf iso={e.startsAt} />
                  <span className="min-w-0">
                    <b className="line-clamp-2 font-semibold">{e.title}</b>
                    <span className="text-ink-muted block text-sm">
                      <EventHour iso={e.startsAt} />, {crowd(e)}
                      {e.joined && ", вы записаны"}
                    </span>
                  </span>
                </Link>
                {n === 0 && p.player && !p.step && !e.joined && (
                  <div className="pb-2 pl-13">
                    <QuickSignUp event={e} back="/" />
                  </div>
                )}
              </li>
            ))}
            {p.projects.map((project) => (
              <li key={project.id}>
                <Link href={`/social/projects/${project.id}`} className={ROW}>
                  <span className="text-ink-muted grid w-12 shrink-0 place-items-center">
                    <Icon name="hammer" size={24} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <b className="line-clamp-1 font-semibold">
                      {project.title}
                    </b>
                    <ProgressBar
                      value={project.progress}
                      label={`Готовность: ${project.title}`}
                      className="mt-1"
                    />
                  </span>
                </Link>
              </li>
            ))}
            {p.poll && (
              <li>
                <Link href="/social/polls" className={ROW}>
                  <span className="text-ink-muted grid w-12 shrink-0 place-items-center">
                    <Icon name="poll" size={24} />
                  </span>
                  <span className="min-w-0">
                    <b className="line-clamp-2 font-semibold">
                      {p.poll.question}
                    </b>
                    <span className="text-ink-muted block text-sm">
                      {p.poll.voted ? "Вы проголосовали" : "Ждём ваш голос"}
                    </span>
                  </span>
                </Link>
              </li>
            )}
          </ul>
        </Block>
        <Block
          block={block("Общение")}
          empty={!p.posts.length && "Записей пока нет."}
        >
          <ul>
            {p.posts.map((post, n) => (
              <li key={post.id} className={n > 1 ? "max-md:hidden" : ""}>
                <Link href={`/social/post/${post.id}`} className={ROW}>
                  <MinecraftAvatar nick={post.nick} size={40} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline gap-2">
                      <b className="truncate font-semibold">{post.name}</b>
                      <span className="text-ink-muted shrink-0 text-sm">
                        {shortDate(post.createdAt)}
                      </span>
                    </span>
                    <span className="line-clamp-2">{post.body}</span>
                  </span>
                  {post.image && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={post.image}
                      alt=""
                      loading="lazy"
                      className="rounded-btn size-14 shrink-0 object-cover"
                    />
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </Block>
        <div className="contents max-md:hidden">
          <Block
            block={block("Карта")}
            empty={!p.places.length && "Мир, его места и дороги."}
          >
            <ul aria-label="Новое на карте">
              {p.places.map((place) => (
                <li key={place.id}>
                  <Link href={mapHref(place.id, "/")} className={ROW}>
                    <span className="text-brand-700">
                      <Icon name="pin" size={24} />
                    </span>
                    <span className="min-w-0">
                      <b className="line-clamp-1 font-semibold">{place.name}</b>
                      <span className="text-ink-muted block text-sm">
                        {DIM_NAMES[place.dim]}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </Block>
          <Block block={block("Игроки")} />
          {!p.player && <Block block={block("Помощь")} />}
        </div>
      </div>
    </div>
  );
}
