import Link from "next/link";
import type { ReactNode } from "react";
import {
  GuildCard,
  GuildInvitations,
  type GuildInvitation,
  type MyGuild,
} from "@/components/guilds/dashboard-guild";
import { mapHref } from "@/components/map/mini-map";
import {
  EventRow,
  PLAN_ROW,
  ProjectRow,
  type ProjectRowData,
} from "@/components/plans/plan-row";
import { MinecraftAvatar } from "@/components/portal/minecraft-avatar";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { PlayerName } from "@/components/players/player-name";
import { RowList } from "@/components/ui/row";
import { StatLine } from "@/components/ui/stat-line";
import type { NameLook } from "@/lib/community/achievements";
import { DIM_NAMES, type Dim } from "@/lib/map/dims";
import { shortDate } from "@/lib/site/dates";
import type { ServerOverviewInfo } from "@/lib/site/server-status";
import type { EventView } from "@/lib/social/events";
import { NextStep, type NextStepProps } from "./next-step";
import { ServerOverview } from "./server-overview";
import { Sky } from "./sky";

export type HomeProps = NextStepProps & {
  nick: string | null;
  server: ServerOverviewInfo;
  /** Only for those who may join. */
  address: string | null;
  notice?: ReactNode;
  /** The sections that are open here. */
  has: { social: boolean; map: boolean; canPublish: boolean };
  events: EventView[];
  projects: ProjectRowData[];
  poll: { question: string; voted: boolean } | null;
  posts: {
    id: string;
    name: string;
    nick: string | null;
    look?: NameLook;
    body: string;
    createdAt: string;
    image: string | null;
  }[];
  places: { id: string; name: string; icon: string; dim: Dim }[];
  invitations: GuildInvitation[];
  guild: MyGuild | null;
  /** The numbers of the game; nothing is shown while there are none. */
  stats: { label: string; value: string | null }[];
};

/** A part of the page: its name leads to the whole section. */
function Part({
  title,
  href,
  empty,
  children,
}: {
  title: string;
  href: string;
  /** One line instead of the rows while there is nothing. */
  empty?: string | false;
  children?: ReactNode;
}) {
  return (
    <section aria-label={title} className="min-w-0">
      <h2 className="mb-1.5 text-lg">
        <Link
          href={href}
          className="group inline-flex min-h-11 items-center gap-1"
        >
          <span className="group-hover:underline">{title}</span>
          <Icon name="chevron-right" className="text-ink-muted" />
        </Link>
      </h2>
      {empty ? (
        <Card className="text-ink-muted">{empty}</Card>
      ) : (
        <RowList>{children}</RowList>
      )}
    </section>
  );
}

function Greeting({ nick, stage, server, has }: HomeProps) {
  return (
    <Sky time={server.worldTime} className="sky-band rounded-card">
      <div className="flex min-h-40 flex-col justify-center gap-4 p-5 sm:min-h-48 sm:p-8">
        <h1 className="flex items-center gap-3.5">
          <MinecraftAvatar nick={nick} size={56} />
          <span className="min-w-0">
            {[
              nick,
              stage === "active"
                ? "с\u00a0возвращением"
                : "добро\u00a0пожаловать",
            ]
              .filter(Boolean)
              .join(", ")
              .replace(/^[а-я]/, (first) => first.toUpperCase())}
          </span>
        </h1>
        {stage === "active" && (
          <div className="flex flex-wrap gap-3">
            {has.canPublish && has.social && (
              <ButtonLink href="/social?new=1">
                <Icon name="edit" />
                Написать в ленту
              </ButtonLink>
            )}
            {has.map && (
              <ButtonLink href="/map" variant="secondary">
                <Icon name="map" />
                Карта мира
              </ButtonLink>
            )}
          </div>
        )}
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/art/hero.webp"
        alt=""
        width={1200}
        height={952}
        decoding="async"
        className="pointer-events-none absolute -right-6 -bottom-28 -z-10 hidden w-88 max-w-none md:block"
      />
    </Sky>
  );
}

/** The start page of a player: the next step, the plans, the talk, and how the server is. */
export function HomeView(p: HomeProps) {
  const plans = p.events.length + p.projects.length;
  return (
    <div className="mx-auto grid w-full max-w-6xl gap-5 px-4 py-4 sm:px-8 sm:py-6">
      {p.notice}
      <Greeting {...p} />
      <NextStep
        stage={p.stage}
        statuses={p.statuses}
        rejectedReason={p.rejectedReason}
        supportContact={p.supportContact}
      />
      {!!p.invitations.length && (
        <GuildInvitations invitations={p.invitations} back="/" />
      )}
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_21rem] lg:gap-6">
        <div className="grid min-w-0 gap-5 lg:order-2">
          <ServerOverview info={p.server} address={p.address} />
          {p.poll && (
            <Link
              href="/social/polls"
              className="border-line bg-surface hover:bg-well rounded-card flex items-center gap-3 border p-4"
            >
              <Icon name="poll" size={24} className="text-brand-700" />
              <span className="min-w-0">
                <b className="line-clamp-2 font-semibold">{p.poll.question}</b>
                <span className="text-ink-muted block text-sm">
                  {p.poll.voted ? "Вы проголосовали" : "Ждём ваш голос"}
                </span>
              </span>
            </Link>
          )}
          {p.guild && <GuildCard guild={p.guild} />}
          {p.stats.some((s) => s.value) && (
            <Card aria-labelledby="stats">
              <h2 id="stats" className="mb-3 text-lg">
                <Link
                  href="/dashboard/progress"
                  className="underline-offset-4 hover:underline"
                >
                  Моя игра
                </Link>
              </h2>
              <StatLine items={p.stats} className="gap-x-6" />
            </Card>
          )}
        </div>
        {p.has.social && (
          <div className="grid min-w-0 gap-5">
            <Part
              title="Планы"
              href="/social/calendar"
              empty={
                !plans &&
                (p.has.canPublish
                  ? "Пока ничего не запланировано. Начните что-нибудь."
                  : "Пока ничего не запланировано.")
              }
            >
              {p.events.map((e) => (
                <li key={e.id}>
                  <EventRow event={e} tag={false} />
                </li>
              ))}
              {p.projects.map((project) => (
                <li key={project.id}>
                  <ProjectRow project={project} tag={false} />
                </li>
              ))}
            </Part>
            <Part
              title="Новое в ленте"
              href="/social"
              empty={!p.posts.length && "Записей пока нет."}
            >
              {p.posts.map((post) => (
                <li key={post.id}>
                  <Link href={`/social/post/${post.id}`} className={PLAN_ROW}>
                    <span className="grid w-13 shrink-0 place-items-center">
                      <MinecraftAvatar nick={post.nick} size={44} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline gap-2">
                        <PlayerName
                          name={post.name}
                          look={post.look}
                          className="font-semibold"
                        />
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
            </Part>
            {!!p.places.length && (
              <Part title="Новое на карте" href="/map">
                {p.places.map((place) => (
                  <li key={place.id}>
                    <Link href={mapHref(place.id, "/")} className={PLAN_ROW}>
                      <span className="grid w-13 shrink-0 place-items-center">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={`/map/ui/markers/${place.icon}.png`}
                          alt=""
                          width={40}
                          height={40}
                          className="pixelated"
                        />
                      </span>
                      <span className="min-w-0">
                        <b className="line-clamp-1 font-semibold">
                          {place.name}
                        </b>
                        <span className="text-ink-muted block text-sm">
                          {DIM_NAMES[place.dim]}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </Part>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
