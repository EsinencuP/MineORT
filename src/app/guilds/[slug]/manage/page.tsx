import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  assignRankAction,
  editGuildProfileAction,
  decideRequestAction,
  inviteMemberAction,
  kickMemberAction,
} from "@/app/actions/guilds";
import { MinecraftAvatar } from "@/components/portal/minecraft-avatar";
import { PendingButton } from "@/components/social/pending-button";
import { Card } from "@/components/ui/card";
import { Menu, type MenuEntry } from "@/components/ui/menu";
import { Page, PageHead } from "@/components/ui/page";
import { RowList } from "@/components/ui/row";
import { Tabs } from "@/components/ui/tabs";
import { fullDate } from "@/lib/site/dates";
import { requireUser } from "@/lib/auth/guards";
import { requireFlag } from "@/lib/flags";
import {
  capsFor,
  getGuildInternal,
  getManageData,
  levelInGuild,
} from "@/lib/guilds/store";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Управление гильдией" };

const OK_TEXTS = {
  rank: "Ранг изменён.",
  kicked: "Участник исключён.",
  invited: "Приглашение отправлено.",
  approved: "Игрок принят в гильдию.",
  rejected: "Заявка отклонена.",
  profile: "Описание гильдии сохранено.",
};

export default async function ManageGuildPage({
  params,
  searchParams,
}: PageProps<"/guilds/[slug]/manage">) {
  await requireFlag("ff_p1b_guilds");
  const { slug } = await params;
  const user = await requireUser(`/guilds/${slug}/manage`);
  const guild = await getGuildInternal(slug);
  if (!guild) notFound();
  // rights come from the database on every request, never from a token or the page state
  const level = await levelInGuild(guild.id, user.userId);
  if (level === null || level > 5 || guild.status !== "active") notFound();
  const caps = capsFor(level);
  const sp = await searchParams;
  const data = await getManageData(guild.id);
  const back = `/guilds/${slug}/manage`;
  const allowedRanks = data.ranks.filter(
    (r) => r.level > level && (r.level !== 2 || caps.canMakeVice),
  );

  const ids = (
    <>
      <input type="hidden" name="guild_id" value={guild.id} />
      <input type="hidden" name="return_to" value={back} />
    </>
  );
  const label = "flex flex-col gap-1.5 font-medium";
  const field = "field min-h-11 w-full font-normal";

  const requests = (
    <RowList className="max-w-3xl">
      {data.requests.map((r) => (
        <li
          key={r.id}
          className="flex flex-wrap items-center gap-3 px-4 py-2.5"
        >
          <MinecraftAvatar nick={r.nick} size={40} />
          <div className="min-w-40 flex-1">
            <p className="font-semibold">{r.nick}</p>
            {r.message && (
              <p className="text-ink-muted text-sm break-words">{r.message}</p>
            )}
          </div>
          <form action={decideRequestAction} className="flex flex-wrap gap-2">
            <input type="hidden" name="request_id" value={r.id} />
            <input type="hidden" name="return_to" value={back} />
            <PendingButton name="decision" value="approve" pendingText="…">
              Принять
            </PendingButton>
            <PendingButton
              variant="ghost"
              name="decision"
              value="reject"
              pendingText="…"
            >
              Отклонить
            </PendingButton>
          </form>
        </li>
      ))}
    </RowList>
  );

  const members = (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {data.members.map((m) => {
        const below = m.level > level;
        const entries: (MenuEntry | false)[] = [
          below &&
            caps.canAssign &&
            allowedRanks.length > 0 && {
              label: "Изменить ранг",
              icon: "crown",
              dialog: (
                <form action={assignRankAction} className="flex flex-col gap-3">
                  {ids}
                  <input type="hidden" name="target" value={m.userId} />
                  <label className={label}>
                    Новый ранг для {m.nick}
                    <select
                      name="level"
                      defaultValue={m.level}
                      className={field}
                    >
                      {allowedRanks.map((r) => (
                        <option key={r.level} value={r.level}>
                          {r.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <PendingButton pendingText="Сохраняем…">
                    Назначить
                  </PendingButton>
                </form>
              ),
            },
          below &&
            caps.canKick && {
              label: "Исключить",
              icon: "close",
              danger: true,
              dialog: (
                <form action={kickMemberAction} className="flex flex-col gap-3">
                  {ids}
                  <input type="hidden" name="target" value={m.userId} />
                  <label className={label}>
                    Причина
                    <input name="reason" maxLength={200} className={field} />
                  </label>
                  <PendingButton variant="danger" pendingText="Исключаем…">
                    Исключить игрока
                  </PendingButton>
                </form>
              ),
            },
        ];
        return (
          <li
            key={m.userId}
            className="border-line bg-surface rounded-card flex items-center gap-3 border p-3"
          >
            <MinecraftAvatar nick={m.nick} size={40} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{m.nick}</p>
              <p className="text-ink-muted text-sm">{m.rankName}</p>
            </div>
            <Menu
              label={`Действия с участником ${m.nick}`}
              entries={entries.filter((entry) => !!entry)}
            />
          </li>
        );
      })}
    </ul>
  );

  const invite = (
    <Card className="max-w-3xl">
      <form
        action={inviteMemberAction}
        className="flex flex-wrap items-end gap-3"
      >
        {ids}
        <label className={`${label} min-w-48 flex-1`}>
          Ник игрока
          <input name="nick" required maxLength={16} className={field} />
        </label>
        <PendingButton pendingText="Отправляем…">Пригласить</PendingButton>
      </form>
      <p className="text-ink-muted mt-3 text-sm">
        Приглашение действует 7 дней. Пригласить можно участника сервера, у
        которого нет гильдии.
      </p>
      {data.invitations.length > 0 && (
        <ul className="divide-line border-line mt-3 divide-y border-t">
          {data.invitations.map((i) => (
            <li key={i.id} className="py-2">
              {i.nick}
              <span className="text-ink-muted block text-sm">
                ждём ответа до {fullDate(i.expiresAt)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );

  const about = (
    <Card className="max-w-3xl">
      <form action={editGuildProfileAction} className="flex flex-col gap-3">
        {ids}
        <label className={label}>
          Что видят гости на странице гильдии
          <textarea
            name="description"
            rows={6}
            maxLength={1000}
            defaultValue={guild.description}
            className={field}
          />
        </label>
        <PendingButton className="self-start" pendingText="Сохраняем…">
          Сохранить описание
        </PendingButton>
      </form>
    </Card>
  );

  return (
    <Page
      up={{ label: guild.name, href: `/guilds/${slug}` }}
      feedback={sp}
      okTexts={OK_TEXTS}
    >
      <PageHead title="Управление гильдией" />
      <Tabs
        label="Управление гильдией"
        tabs={[
          ...(data.requests.length
            ? [
                {
                  id: "requests",
                  label: "Заявки",
                  count: data.requests.length,
                  content: requests,
                },
              ]
            : []),
          {
            id: "members",
            label: "Участники",
            count: data.members.length,
            content: members,
          },
          { id: "invite", label: "Пригласить", content: invite },
          { id: "about", label: "Описание", content: about },
        ]}
      />
    </Page>
  );
}
