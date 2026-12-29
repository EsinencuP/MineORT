import Link from "next/link";
import type { ReactNode } from "react";
import { AchievementList } from "@/components/community/progress-view";
import { GuildTag } from "@/components/guilds/guild-tag";
import { MinecraftAvatar } from "@/components/portal/minecraft-avatar";
import { ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { LongText } from "@/components/ui/long-text";
import { RowLink, RowList } from "@/components/ui/row";
import { StatLine } from "@/components/ui/stat-line";
import { Tabs, type Tab } from "@/components/ui/tabs";
import { ACHIEVEMENTS } from "@/lib/community/achievements";
import type { Profile } from "@/lib/community/profile";
import { fullDate, shortDate } from "@/lib/site/dates";

export type Work = {
  id: string;
  href: string;
  image: string | null;
  title: string;
  note: string;
};

export type ProfileViewProps = {
  profile: Profile;
  /** Absent when the player keeps them private or the encyclopedia is off. */
  discoveries?: { biomes: string | null; structures: string | null } | null;
  works: Work[];
  shots: Work[];
  /** Follow and message; absent for a guest and on the own profile. */
  actions?: ReactNode;
};

export function WorkGrid({ works }: { works: Work[] }) {
  return (
    <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
      {works.map((w) => (
        <li key={w.id}>
          <Link href={w.href} className="group block">
            {w.image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={w.image}
                alt=""
                loading="lazy"
                className="bg-well rounded-card mb-2 aspect-[4/3] w-full object-cover"
              />
            ) : (
              <span className="bg-well text-ink-muted rounded-card mb-2 grid aspect-[4/3] place-items-center">
                <Icon name="cube" size={40} />
              </span>
            )}
            <b className="line-clamp-2 leading-snug font-semibold break-words underline-offset-4 group-hover:underline">
              {w.title}
            </b>
            {w.note && (
              <span className="text-ink-muted block text-sm">{w.note}</span>
            )}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** A grid of works and the way to the whole list of this player. */
function Works({ works, all }: { works: Work[]; all: string }) {
  return (
    <>
      <WorkGrid works={works} />
      <ButtonLink href={all} variant="secondary" className="mt-5">
        Показать все
      </ButtonLink>
    </>
  );
}

/** Profile of a player. A closed block is left out without a word. */
export function ProfileView({
  profile: p,
  discoveries,
  works,
  shots,
  actions,
}: ProfileViewProps) {
  const author = encodeURIComponent(p.nickname);
  const numbers = [
    ...p.stats.map((s) => ({ label: s.label, value: s.text })),
    { label: "Открыто биомов", value: discoveries?.biomes ?? null },
    { label: "Найдено строений", value: discoveries?.structures ?? null },
    { label: "Проекты", value: p.projects ? String(p.projects) : null },
  ];
  const tabs: (Tab | false)[] = [
    works.length > 0 && {
      id: "works",
      label: "Постройки",
      content: <Works works={works} all={`/social/builds?author=${author}`} />,
    },
    shots.length > 0 && {
      id: "shots",
      label: "Скриншоты",
      content: <Works works={shots} all={`/social/gallery?author=${author}`} />,
    },
    p.achievements.length > 0 && {
      id: "achievements",
      label: "Достижения",
      count: p.achievements.length,
      content: (
        <AchievementList
          items={p.achievements.map((a) => ({ code: a.code, at: a.earnedAt }))}
        />
      ),
    },
    p.events.length > 0 && {
      id: "events",
      label: "События",
      count: p.events.length,
      content: (
        <RowList className="max-w-3xl">
          {p.events.map((e) => (
            <li key={e.id}>
              <RowLink
                href={`/social/calendar/${e.id}`}
                icon="calendar"
                title={e.title}
                note={`${shortDate(e.startsAt)}, ${e.past ? "прошло" : "впереди"}`}
              />
            </li>
          ))}
        </RowList>
      ),
    },
    p.posts.length > 0 && {
      id: "posts",
      label: "Записи",
      content: (
        <RowList className="max-w-3xl">
          {p.posts.map((post) => (
            <li key={post.id}>
              <RowLink
                href={`/social/post/${post.id}`}
                icon="feed"
                title={
                  <span className="font-normal">
                    {post.body || "Запись с картинками"}
                  </span>
                }
                note={fullDate(post.createdAt)}
              />
            </li>
          ))}
        </RowList>
      ),
    },
  ];
  const shown = tabs.filter((tab) => !!tab);
  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-start justify-between gap-x-8 gap-y-4">
        <div className="flex min-w-0 flex-1 basis-80 items-start gap-4 sm:gap-6">
          <MinecraftAvatar nick={p.nickname} size={96} />
          <div className="min-w-0">
            <h1 className="break-words">{p.nickname}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1">
              {p.title && (
                <span className="text-warn inline-flex items-center gap-1.5 font-semibold">
                  <Icon name="trophy" />
                  {ACHIEVEMENTS[p.title].wear}
                </span>
              )}
              {p.guild_slug && (
                <Link
                  href={`/guilds/${p.guild_slug}`}
                  className="inline-flex min-h-8 flex-wrap items-center gap-2 underline-offset-4 hover:underline"
                >
                  <GuildTag tag={p.guild_tag!} color={p.guild_color!} />
                  <span>
                    {p.guild_name}
                    <span className="text-ink-muted">, {p.rank_name}</span>
                  </span>
                </Link>
              )}
            </div>
            <p className="text-ink-muted text-sm">
              {[
                p.since && `На сервере с ${fullDate(p.since)}`,
                p.lastSeenAt &&
                  `последний раз в игре ${fullDate(p.lastSeenAt)}`,
              ]
                .filter(Boolean)
                .join(", ")}
            </p>
            {p.bio && <LongText text={p.bio} className="mt-2" />}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {p.mine ? (
            <ButtonLink href="/dashboard/privacy" variant="secondary">
              <Icon name="edit" />
              Изменить профиль
            </ButtonLink>
          ) : (
            actions
          )}
        </div>
      </header>
      <StatLine items={numbers} />
      {shown.length > 0 ? (
        <Tabs label="Разделы профиля" tabs={shown} />
      ) : (
        <p className="text-ink-muted">
          {p.mine
            ? "Здесь появятся ваши постройки, достижения и записи."
            : "Игрок пока ничего не опубликовал."}
        </p>
      )}
    </div>
  );
}
