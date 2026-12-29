import Link from "next/link";
import type { ReactNode } from "react";
import { GuildTag } from "@/components/guilds/guild-tag";
import { MinecraftAvatar } from "@/components/portal/minecraft-avatar";
import { Card } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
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
  /** Follow button; absent for a guest and on the own profile. */
  follow?: ReactNode;
};

function Block({
  id,
  title,
  link,
  children,
}: {
  id: string;
  title: string;
  link?: { href: string; label: string };
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id}>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 id={id} className="text-lg">
          {title}
        </h2>
        {link && (
          <Link
            href={link.href}
            className="text-brand-700 inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4"
          >
            {link.label}
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

export function WorkGrid({ works }: { works: Work[] }) {
  return (
    <ul className="grid grid-cols-2 gap-3.5 sm:grid-cols-3">
      {works.map((w) => (
        <li key={w.id}>
          <Link href={w.href} className="group block">
            {w.image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={w.image}
                alt=""
                loading="lazy"
                className="rounded-btn mb-2 aspect-[4/3] w-full object-cover"
              />
            ) : (
              <span className="art-bg rounded-btn mb-2 grid aspect-[4/3] place-items-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/map/ui/markers/house.png"
                  alt=""
                  width={64}
                  height={64}
                  className="pixelated"
                />
              </span>
            )}
            <b className="font-semibold break-words underline-offset-4 group-hover:underline">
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

/** Profile of a player (approved screen A). A closed block is left out without a word. */
export function ProfileView({
  profile: p,
  discoveries,
  works,
  shots,
  follow,
}: ProfileViewProps) {
  const numbers = [
    ...p.stats.map((s) => ({ label: s.label, text: s.text })),
    ...(discoveries?.biomes
      ? [{ label: "Открыто биомов", text: discoveries.biomes }]
      : []),
    ...(discoveries?.structures
      ? [{ label: "Найдено строений", text: discoveries.structures }]
      : []),
    ...(p.projects ? [{ label: "Проекты", text: String(p.projects) }] : []),
  ];
  const empty = Object.keys(ACHIEVEMENTS).length - p.achievements.length;
  const quiet =
    !numbers.length &&
    !p.achievements.length &&
    !works.length &&
    !shots.length &&
    !p.events.length &&
    !p.posts.length;
  return (
    <div className="grid items-start gap-7 lg:grid-cols-[290px_minmax(0,1fr)]">
      <Card className="flex flex-col items-start gap-3 sm:p-5">
        <MinecraftAvatar nick={p.nickname} size={128} />
        <h1 className="text-[clamp(1.5rem,5vw,1.9rem)] leading-tight">
          {p.nickname}
        </h1>
        {p.title && (
          <p className="text-gold bg-warn-bg rounded-chip px-2.5 py-0.5 text-sm font-semibold">
            {ACHIEVEMENTS[p.title].wear}
          </p>
        )}
        {p.bio && (
          <p className="break-words whitespace-pre-line">
            <span className="sr-only">О себе: </span>
            {p.bio}
          </p>
        )}
        <dl className="grid w-full grid-cols-[auto_1fr] gap-x-4 gap-y-2">
          {p.since && (
            <>
              <dt className="text-ink-muted">В сообществе</dt>
              <dd className="text-right font-medium">с {fullDate(p.since)}</dd>
            </>
          )}
          {p.guild_slug && (
            <>
              <dt className="text-ink-muted">Гильдия</dt>
              <dd className="flex flex-wrap items-center justify-end gap-2 font-medium">
                <GuildTag tag={p.guild_tag!} color={p.guild_color!} />
                <Link
                  href={`/guilds/${p.guild_slug}`}
                  className="underline underline-offset-4"
                >
                  {p.guild_name}
                </Link>
                <span className="text-ink-muted w-full text-right text-sm">
                  {p.rank_name}
                </span>
              </dd>
            </>
          )}
          {p.lastSeenAt && (
            <>
              <dt className="text-ink-muted">Последний раз в игре</dt>
              <dd className="text-right font-medium">
                {fullDate(p.lastSeenAt)}
              </dd>
            </>
          )}
        </dl>
        {p.mine ? (
          <Link
            href="/dashboard/privacy"
            className="border-line hover:bg-well rounded-btn inline-flex min-h-11 w-full items-center justify-center border px-4 font-semibold"
          >
            Изменить профиль
          </Link>
        ) : (
          follow
        )}
      </Card>

      <div className="flex min-w-0 flex-col gap-8">
        {numbers.length > 0 && (
          <Block id="numbers" title="В цифрах">
            <dl className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {numbers.map((n) => (
                <div
                  key={n.label}
                  className="border-line bg-surface rounded-btn flex flex-col border px-4 py-3.5"
                >
                  <dt className="text-ink-muted order-1 text-sm">{n.label}</dt>
                  <dd className="text-xl font-semibold">{n.text}</dd>
                </div>
              ))}
            </dl>
          </Block>
        )}

        {p.achievements.length > 0 && (
          <Block id="achievements" title="Достижения">
            <ul className="flex flex-wrap gap-1.5">
              {p.achievements.map((a) => (
                <li
                  key={a.code}
                  title={`${ACHIEVEMENTS[a.code].rule}, ${fullDate(a.earnedAt)}`}
                  className="slot h-24 w-26 gap-1 px-1.5 py-2 text-center"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`/map/ui/markers/${ACHIEVEMENTS[a.code].icon}.png`}
                    alt=""
                    width={48}
                    height={48}
                    className="pixelated"
                  />
                  <span className="text-xs leading-tight">
                    {ACHIEVEMENTS[a.code].title}
                  </span>
                </li>
              ))}
              {Array.from({ length: empty }, (_, n) => (
                <li key={n} className="slot h-24 w-26 opacity-50">
                  <span className="sr-only">Не получено</span>
                </li>
              ))}
            </ul>
          </Block>
        )}

        {works.length > 0 && (
          <Block
            id="works"
            title="Постройки"
            link={{
              href: `/social/builds?author=${encodeURIComponent(p.nickname)}`,
              label: "Все постройки игрока",
            }}
          >
            <WorkGrid works={works} />
          </Block>
        )}

        {p.events.length > 0 && (
          <Block id="events" title="Участие в событиях">
            <ul>
              {p.events.map((e) => (
                <li
                  key={e.id}
                  className="border-line flex min-h-13 flex-wrap items-center gap-x-4 gap-y-1 border-b py-2"
                >
                  <time dateTime={e.startsAt} className="text-ink-muted w-16">
                    {shortDate(e.startsAt)}
                  </time>
                  <Link
                    href={`/social/calendar/${e.id}`}
                    className="min-w-0 flex-1 break-words underline-offset-4 hover:underline"
                  >
                    {e.title}
                  </Link>
                  <StatusBadge tone={e.past ? "neutral" : "ok"}>
                    {e.past ? "Прошло" : "Скоро"}
                  </StatusBadge>
                </li>
              ))}
            </ul>
          </Block>
        )}

        {shots.length > 0 && (
          <Block
            id="shots"
            title="Скриншоты"
            link={{
              href: `/social/gallery?author=${encodeURIComponent(p.nickname)}`,
              label: "Все скриншоты игрока",
            }}
          >
            <WorkGrid works={shots} />
          </Block>
        )}

        {p.posts.length > 0 && (
          <Block id="posts" title="Публикации">
            <ul className="flex flex-col gap-3">
              {p.posts.map((post) => (
                <li key={post.id}>
                  <Card className="sm:p-5">
                    <p className="text-ink-muted text-sm">
                      {fullDate(post.createdAt)}
                    </p>
                    <p className="mt-1 break-words whitespace-pre-line">
                      {post.body.length > 280
                        ? `${post.body.slice(0, 280)}…`
                        : post.body}
                    </p>
                  </Card>
                </li>
              ))}
            </ul>
          </Block>
        )}

        {quiet && (
          <p className="text-ink-muted">
            {p.mine
              ? "Здесь появятся ваши постройки, достижения и публикации. Статистику и события видно после разрешения в настройках профиля."
              : "Игрок пока ничего не опубликовал."}
          </p>
        )}
      </div>
    </div>
  );
}
