import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import {
  leaveGuildAction,
  requestJoinAction,
  withdrawRequestAction,
} from "@/app/actions/guilds";
import { GuildTag } from "@/components/guilds/guild-tag";
import { PlayerCard } from "@/components/guilds/player-card";
import { PendingButton } from "@/components/social/pending-button";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { buttonClass } from "@/components/ui/button-styles";
import { LongText } from "@/components/ui/long-text";
import { DialogButton, Menu, type MenuEntry } from "@/components/ui/menu";
import { Page } from "@/components/ui/page";
import {
  discussionsEnabled,
  isFollowing,
  threadPath,
} from "@/lib/community/discussions";
import { listRoster } from "@/lib/community/profile";
import { plural } from "@/lib/site/plural";
import { followAction } from "@/app/actions/discussions";
import { requireFlag } from "@/lib/flags";
import {
  capsFor,
  getGuildInternal,
  getMyGuild,
  getPublicGuild,
} from "@/lib/guilds/store";
import { getViewer } from "@/lib/social/viewer";

export const dynamic = "force-dynamic";

// The metadata and the page need the same guild: read it once per request.
const loadGuild = cache(getPublicGuild);

export async function generateMetadata({
  params,
}: PageProps<"/guilds/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const g = await loadGuild(slug).catch(() => null);
  return { title: g?.name ?? "Гильдия" };
}

const OK_TEXTS = {
  requested: "Заявка отправлена. Руководство гильдии рассмотрит её.",
  withdrawn: "Заявка отозвана.",
};

export default async function GuildPage({
  params,
  searchParams,
}: PageProps<"/guilds/[slug]">) {
  await requireFlag("ff_p1b_guilds");
  const { slug } = await params;
  const sp = await searchParams;
  const guild = await loadGuild(slug);
  if (!guild) notFound();
  const archived = guild.status === "archived";
  const viewer = await getViewer();
  const [roster, internal] = await Promise.all([
    archived ? [] : listRoster(viewer, slug),
    getGuildInternal(slug),
  ]);
  const mine = viewer.userId ? await getMyGuild(viewer.userId) : null;
  const here = mine?.guild?.slug === slug ? mine.guild : null;
  const caps = here ? capsFor(here.level) : null;
  const myRequest = mine?.requests.find((r) => r.guild.slug === slug) ?? null;
  const canJoin =
    !archived && viewer.cls === "member" && !mine?.guild && !myRequest;
  const back = `/guilds/${slug}`;
  const advanced =
    discussionsEnabled() && !archived && viewer.userId && internal;
  const following = advanced
    ? await isFollowing(viewer.userId!, "guild", internal.id)
    : false;

  const requestId = <input type="hidden" name="return_to" value={back} />;
  const entries: (MenuEntry | false)[] = [
    !!advanced &&
      !!here && {
        label: "Доска объявлений",
        icon: "comment",
        href: threadPath("guild", internal.id),
      },
    !!advanced &&
      viewer.cls !== "restricted" && {
        label: following ? "Не следить за новостями" : "Следить за новостями",
        icon: following ? "bell-off" : "bell",
        action: followAction,
        fields: {
          type: "guild",
          target: internal.id,
          return_to: back,
          remove: following ? "1" : "0",
        },
      },
    !archived &&
      !!here &&
      here.level !== 1 && {
        label: "Покинуть гильдию",
        icon: "logout",
        danger: true,
        dialog: (
          <form action={leaveGuildAction} className="flex flex-col gap-4">
            <input type="hidden" name="return_to" value="/dashboard" />
            <p>Чтобы вернуться, понадобится новая заявка.</p>
            <PendingButton variant="danger" pendingText="Выходим…">
              Покинуть гильдию
            </PendingButton>
          </form>
        ),
      },
  ];

  return (
    <Page
      up={{ label: "Гильдии", href: "/players?tab=guilds" }}
      feedback={sp}
      okTexts={OK_TEXTS}
    >
      <header className="mb-6 flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1 basis-80">
          <div className="flex flex-wrap items-center gap-3">
            <GuildTag
              tag={guild.tag}
              color={guild.color}
              className="text-base"
            />
            <h1>{guild.name}</h1>
          </div>
          <p className="text-ink-muted mt-1">
            {plural(guild.member_count, "участник", "участника", "участников")}
            {here && `, вы ${here.rankName}`}
          </p>
          {guild.description && (
            <LongText text={guild.description} className="mt-1" />
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canJoin && (
            <DialogButton
              label="Вступить"
              title="Вступить в гильдию"
              className={buttonClass("primary")}
            >
              <form action={requestJoinAction} className="flex flex-col gap-3">
                <input type="hidden" name="guild_id" value={internal?.id} />
                {requestId}
                <label className="flex flex-col gap-1.5 font-medium">
                  Пара слов о себе, по желанию
                  <textarea
                    name="message"
                    rows={3}
                    maxLength={280}
                    className="field w-full font-normal"
                  />
                </label>
                <PendingButton pendingText="Отправляем…">
                  Отправить заявку
                </PendingButton>
              </form>
            </DialogButton>
          )}
          {caps?.isLeader && !archived && (
            <ButtonLink href={`/guilds/${slug}/manage`}>Управление</ButtonLink>
          )}
          <Menu
            label="Действия с гильдией"
            entries={entries.filter((entry) => !!entry)}
          />
        </div>
      </header>

      <div className="flex flex-col gap-5">
        {archived && (
          <p
            role="status"
            className="bg-warn-bg text-warn rounded-btn px-4 py-3 font-medium"
          >
            Гильдия распущена. Здесь осталась только публичная история.
          </p>
        )}
        {caps?.isLeader && internal?.needs_owner && (
          <p className="bg-warn-bg text-warn rounded-btn px-4 py-3 font-medium">
            Гильдии нужен глава: обратитесь к администрации.
          </p>
        )}
        {myRequest && (
          <Card className="flex flex-wrap items-center gap-3 py-3">
            <p className="flex-1">Ваша заявка на рассмотрении.</p>
            <form action={withdrawRequestAction}>
              <input type="hidden" name="request_id" value={myRequest.id} />
              {requestId}
              <PendingButton variant="ghost" pendingText="Отзываем…">
                Отозвать заявку
              </PendingButton>
            </form>
          </Card>
        )}
        {!archived && (
          <section aria-labelledby="roster">
            <h2 id="roster" className="mb-3">
              Состав
            </h2>
            {roster.length === 0 ? (
              <p className="text-ink-muted">
                Участники пока не показывают свою гильдию.
              </p>
            ) : (
              <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {roster.map((p) => (
                  <li key={p.nickname}>
                    <PlayerCard p={p} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>
    </Page>
  );
}
