import Link from "next/link";
import type { ReactNode } from "react";
import { EventHour, EventLeaf } from "@/components/events/event-time";
import { crowd } from "@/components/plans/plan-row";
import { QuickSignUp } from "@/components/events/quick-sign-up";
import {
  InboxView,
  type InboxItem,
} from "@/components/notifications/inbox-view";
import { CopyButton } from "@/components/portal/copy-button";
import { GameCodeForm } from "@/components/portal/game-code-form";
import { Figure } from "@/components/players/figure";
import { PlayerName } from "@/components/players/player-name";
import { MinecraftAvatar } from "@/components/portal/minecraft-avatar";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Icon, type IconName } from "@/components/ui/icon";
import { RowLink, RowList } from "@/components/ui/row";
import { StatLine } from "@/components/ui/stat-line";
import { EmptyState } from "@/components/ui/states";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  ACHIEVEMENTS,
  inkOf,
  type AchievementCode,
  type Look,
} from "@/lib/community/achievements";
import type { ChatMessage } from "@/lib/community/chat-rules";
import type { Cta } from "@/lib/onboarding/stage";
import type { PublicServerInfo } from "@/lib/site/server-status";
import { eventState } from "@/lib/social/event-rules";
import type { EventView } from "@/lib/social/events";
import { AllowMessages } from "./allow-messages";

const TITLE = "text-[1.6rem] leading-tight";
export type AppLink = { href: string; label: string; icon: IconName };

function Part({
  title,
  link,
  children,
}: {
  title: string;
  link?: { href: string; label: string };
  children: ReactNode;
}) {
  return (
    <section className="mt-6">
      <div className="mb-2.5 flex items-baseline justify-between gap-4">
        <h2>{title}</h2>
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

const SERVER = {
  online: "Сервер работает",
  offline: "Сервер сейчас не отвечает",
  paused: "Идут технические работы",
  unknown: "Сервер ещё не подключён",
} as const;

function Server({
  info,
  address,
}: {
  info: PublicServerInfo;
  address: string | null;
}) {
  const on = info.status === "online";
  return (
    <Card className="flex flex-wrap items-center gap-x-4 gap-y-3">
      <span
        aria-hidden="true"
        className={`size-3 shrink-0 ${on ? "bg-brand-600" : info.status === "paused" ? "bg-gold" : "bg-line"}`}
      />
      <div className="min-w-0 flex-1">
        <h2 className="text-base">{SERVER[info.status]}</h2>
        <p className="text-ink-muted text-sm">
          {[
            on &&
              info.players !== null &&
              `В игре ${info.players}${info.maxPlayers ? ` из ${info.maxPlayers}` : ""}`,
            info.version && `версия ${info.version}`,
          ]
            .filter(Boolean)
            .join(", ") || "Напишем в новостях, когда он откроется"}
        </p>
      </div>
      {address && (
        <div className="border-line flex w-full flex-wrap items-center justify-between gap-3 border-t pt-3">
          <span className="min-w-0 font-mono text-sm break-all select-all">
            {address}
          </span>
          <CopyButton text={address} label="Копировать" />
        </div>
      )}
    </Card>
  );
}

/** An event with its buttons right in the list. */
export function EventRow({
  event: e,
  back,
}: {
  event: EventView;
  back: string;
}) {
  const state = eventState(e);
  return (
    <Card>
      <Link href={`/social/calendar/${e.id}`} className="flex gap-4">
        <EventLeaf iso={e.startsAt} />
        <span className="min-w-0 flex-1">
          <b
            className={`block font-semibold break-words ${e.cancelled ? "line-through" : ""}`}
          >
            {e.title}
          </b>
          <span className="text-ink-muted block text-sm">
            <EventHour iso={e.startsAt} />, {crowd(e)}
          </span>
          {e.place && (
            <span className="text-ink-muted block text-sm break-words">
              {e.place}
            </span>
          )}
        </span>
      </Link>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <StatusBadge tone={state.tone}>{state.text}</StatusBadge>
        <div className="flex flex-wrap gap-1">
          <QuickSignUp event={e} back={back} />
        </div>
      </div>
    </Card>
  );
}

export type HomeProps = {
  name: string;
  nick: string | null;
  /** The next step of somebody who does not play yet. */
  step: Cta | null;
  server: PublicServerInfo;
  address: string | null;
  /** The game waits for the six digits. */
  code: boolean;
  /** The bot may not write to this person yet. */
  offerBot: boolean;
  /** The last words of the common chat; null for those who may not read it. */
  chat: ChatMessage[] | null;
  event: EventView | null;
  notices: InboxItem[];
  news: { id: string; text: string }[];
};

/** The common chat in three lines; a tap opens it. */
function LastWords({ messages }: { messages: ChatMessage[] }) {
  return (
    <Link
      href="/social/chat"
      className="border-line bg-surface rounded-card block border p-4"
    >
      {messages.length ? (
        <span className="grid gap-1.5">
          {messages.map((m) => (
            <span key={m.id} className="block truncate">
              <b
                className="font-semibold"
                style={
                  m.look?.color ? { color: inkOf(m.look.color) } : undefined
                }
              >
                {m.name}:
              </b>{" "}
              {m.text}
            </span>
          ))}
        </span>
      ) : (
        "Пока тихо. Напишите тем, кто в игре."
      )}
      <span className="text-brand-700 mt-2 block text-sm font-semibold">
        Написать в чат
      </span>
    </Link>
  );
}

export function HomeView(p: HomeProps) {
  return (
    <>
      <div className="mb-4 flex items-center gap-3">
        <MinecraftAvatar nick={p.nick} size={48} />
        <h1 className={`${TITLE} min-w-0 break-words`}>{p.name}</h1>
      </div>
      <Server info={p.server} address={p.address} />
      {p.code ? (
        <Part title="Подтвердите вход в игру">
          <Card>
            <p className="mb-3">
              Зайдите на сервер. Игра покажет шесть цифр, введите их здесь.
            </p>
            <GameCodeForm back="/tg" />
          </Card>
        </Part>
      ) : (
        p.step && (
          <Part title="Следующий шаг">
            <ButtonLink href={p.step.href} className="w-full">
              {p.step.label}
            </ButtonLink>
          </Part>
        )
      )}
      {p.offerBot && (
        <Part title="Напоминания в чат">
          <Card>
            <p className="mb-3">
              Бот напомнит о ваших событиях и скажет, если их перенесут. Что ещё
              присылать, выберете сами.
            </p>
            <AllowMessages />
          </Card>
        </Part>
      )}
      {p.chat && (
        <Part title="Чат с игрой">
          <LastWords messages={p.chat} />
        </Part>
      )}
      <Part
        title="Ближайшее событие"
        link={{ href: "/tg/events", label: "Все" }}
      >
        {p.event ? (
          <EventRow event={p.event} back="/tg" />
        ) : (
          <p className="text-ink-muted">Пока ничего не запланировано.</p>
        )}
      </Part>
      {p.notices.length > 0 && (
        <Part
          title="Новое для вас"
          link={{ href: "/tg/inbox", label: "Все входящие" }}
        >
          <InboxView items={p.notices} canReply={false} back="/tg" brief />
        </Part>
      )}
      {p.news.length > 0 && (
        <Part
          title="Новости"
          link={{ href: "/social?f=news", label: "Все новости" }}
        >
          <ul className="grid gap-2.5">
            {p.news.map((n) => (
              <li key={n.id}>
                <Link
                  href={`/social/post/${n.id}`}
                  className="border-line bg-surface rounded-card block border p-4 break-words"
                >
                  {n.text}
                </Link>
              </li>
            ))}
          </ul>
        </Part>
      )}
    </>
  );
}

export function EventsTab({
  events,
  canCreate,
}: {
  events: EventView[];
  canCreate: boolean;
}) {
  const mine = events.filter((e) => e.joined || e.requested || e.waiting);
  const rest = events.filter((e) => !mine.includes(e));
  const list = (items: EventView[]) => (
    <ul className="grid gap-3">
      {items.map((e) => (
        <li key={e.id}>
          <EventRow event={e} back="/tg/events" />
        </li>
      ))}
    </ul>
  );
  return (
    <>
      <h1 className={TITLE}>События</h1>
      <div className="mt-4 flex flex-wrap gap-2">
        <ButtonLink
          href="/social/calendar"
          variant="secondary"
          className="min-h-11 flex-1 px-3 text-sm"
        >
          Календарь
        </ButtonLink>
        {canCreate && (
          <ButtonLink
            href="/social/calendar/new"
            className="min-h-11 flex-1 px-3 text-sm"
          >
            Создать событие
          </ButtonLink>
        )}
      </div>
      {!events.length && (
        <div className="mt-6">
          <EmptyState
            title="Пока пусто"
            description="Ближайших событий нет. Когда появятся, бот может написать вам."
          />
        </div>
      )}
      {mine.length > 0 && <Part title="Вы участвуете">{list(mine)}</Part>}
      {rest.length > 0 && (
        <Part title={mine.length ? "Остальные" : "Ближайшие"}>
          {list(rest)}
        </Part>
      )}
    </>
  );
}

export type MeProps = {
  name: string;
  nick: string | null;
  look: Look;
  guild: { name: string; slug: string } | null;
  stats: { label: string; text: string }[];
  achievements: AchievementCode[];
  code: boolean;
  links: AppLink[];
};

/** Rows that open a page. */
function Rows({ links }: { links: AppLink[] }) {
  return (
    <RowList>
      {links.map((l) => (
        <li key={l.href}>
          <RowLink href={l.href} icon={l.icon} title={l.label} />
        </li>
      ))}
    </RowList>
  );
}

export function MeTab(p: MeProps) {
  const all = Object.keys(ACHIEVEMENTS).length;
  return (
    <>
      <div className="flex items-center gap-4">
        <Figure nick={p.nick} width={48} />
        <div className="min-w-0">
          <h1 className={TITLE}>
            <PlayerName name={p.nick ?? p.name} look={p.look} />
          </h1>
          {p.guild && (
            <Link
              href={`/guilds/${p.guild.slug}`}
              className="text-brand-700 inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4"
            >
              {p.guild.name}
            </Link>
          )}
        </div>
      </div>
      {p.code && (
        <Part title="Код из игры">
          <Card>
            <p className="mb-3">
              Если игра просит подтвердить ник, введите шесть цифр из её чата.
            </p>
            <GameCodeForm back="/tg/me" />
          </Card>
        </Part>
      )}
      {p.stats.length > 0 && (
        <StatLine
          className="border-line mt-5 border-y py-4"
          items={p.stats.map((s) => ({ label: s.label, value: s.text }))}
        />
      )}
      <Part title="Настройки">
        <Rows
          links={[
            ...p.links,
            {
              href: "/dashboard/progress",
              label: `Достижения, ${p.achievements.length} из ${all}`,
              icon: "trophy",
            },
          ]}
        />
      </Part>
    </>
  );
}

export function MoreTab({
  places,
  help,
  staff,
}: {
  places: AppLink[];
  help: AppLink[];
  staff: boolean;
}) {
  return (
    <>
      <h1 className={TITLE}>Весь MineOrt</h1>
      <ul className="mt-4 grid grid-cols-3 gap-2.5">
        {places.map((p) => (
          <li key={p.href}>
            <Link
              href={p.href}
              className="border-line bg-surface rounded-card flex h-full min-h-24 flex-col items-center justify-center gap-2 border px-1 py-3 text-center text-sm font-semibold"
            >
              <Icon name={p.icon} size={28} />
              {p.label}
            </Link>
          </li>
        ))}
      </ul>
      <Part title="Помощь">
        <Rows links={help} />
      </Part>
      <div className="mt-6 flex items-center justify-between gap-4">
        <span>Светлая или тёмная тема</span>
        <ThemeToggle />
      </div>
      {staff && (
        // the admin pages never open in a frame, so they go to the browser
        <a
          href="/admin"
          target="_blank"
          rel="noreferrer"
          className="text-brand-700 mt-3 inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
        >
          Управление сайтом
        </a>
      )}
    </>
  );
}
