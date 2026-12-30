import type { Metadata } from "next";
import Link from "next/link";
import { GuildTag } from "@/components/guilds/guild-tag";
import { PlayerCard } from "@/components/guilds/player-card";
import { Page, PageHead } from "@/components/ui/page";
import { Pager } from "@/components/ui/pager";
import { SearchForm } from "@/components/ui/search-form";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { TabLinks } from "@/components/ui/tab-links";
import { isEnabled, requireFlag } from "@/lib/flags";
import { listPlayers } from "@/lib/community/profile";
import { listGuilds } from "@/lib/guilds/store";
import { safely } from "@/lib/safe";
import { getViewer } from "@/lib/social/viewer";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Игроки" };

export default async function PlayersPage({
  searchParams,
}: PageProps<"/players">) {
  await requireFlag("ff_p1a");
  const sp = await searchParams;
  const guildsOn = isEnabled("ff_p1b_guilds");
  const tab = guildsOn && sp.tab === "guilds" ? "guilds" : "players";
  const q = typeof sp.q === "string" ? sp.q.slice(0, 32) : "";
  const g = guildsOn && typeof sp.g === "string" ? sp.g.slice(0, 40) : "";
  const page = Math.max(0, Number.parseInt(String(sp.p ?? "0"), 10) || 0);

  const guilds = guildsOn ? await safely("guilds", listGuilds, []) : [];
  const result =
    tab === "players"
      ? await safely(
          "players",
          async () => listPlayers(await getViewer(), { q, guild: g, page }),
          null,
        )
      : null;
  const pager = (p: number) => {
    const u = new URLSearchParams();
    if (q) u.set("q", q);
    if (g) u.set("g", g);
    if (p > 0) u.set("p", String(p));
    const s = u.toString();
    return `/players${s ? `?${s}` : ""}`;
  };

  return (
    <Page feedback={sp}>
      <PageHead title={tab === "guilds" ? "Гильдии" : "Игроки"} />
      {guildsOn && (
        <TabLinks
          label="Игроки и гильдии"
          className="mb-4"
          items={[
            { label: "Игроки", href: "/players", current: tab === "players" },
            {
              label: "Гильдии",
              href: "/players?tab=guilds",
              current: tab === "guilds",
            },
          ]}
        />
      )}
      <div className="flex flex-col gap-4">
        {tab === "guilds" ? (
          guilds.length === 0 ? (
            <EmptyState
              title="Гильдий пока нет"
              description="Их создаёт администрация, когда есть кому возглавить."
            />
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {guilds.map((gu) => (
                <li key={gu.slug}>
                  <Link
                    href={`/guilds/${gu.slug}`}
                    className="border-line bg-surface hover:border-brand-600 rounded-card flex h-full flex-col gap-2 border p-4"
                  >
                    <span className="flex items-center gap-2">
                      <GuildTag tag={gu.tag} color={gu.color} />
                      <b className="text-lg font-semibold">{gu.name}</b>
                    </span>
                    {gu.description && (
                      <span className="line-clamp-2">{gu.description}</span>
                    )}
                    <span className="text-ink-muted mt-auto text-sm">
                      Участников: {gu.member_count}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )
        ) : (
          <>
            <SearchForm
              action="/players"
              label="Ник"
              value={q}
              maxLength={32}
              className="max-w-xl"
            >
              {guildsOn && guilds.length > 0 && (
                <select
                  name="g"
                  defaultValue={g}
                  aria-label="Гильдия"
                  className="field min-h-11"
                >
                  <option value="">Все гильдии</option>
                  <option value="none">Без гильдии</option>
                  {guilds.map((gu) => (
                    <option key={gu.slug} value={gu.slug}>
                      {gu.name}
                    </option>
                  ))}
                </select>
              )}
            </SearchForm>

            {result === null ? (
              <ErrorState
                title="Не удалось загрузить список игроков"
                description="Обновите страницу через минуту."
              />
            ) : result.players.length === 0 ? (
              <EmptyState
                title="Никого не нашли"
                description="Проверьте ник или выберите «Все гильдии»."
              />
            ) : (
              <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {result.players.map((p) => (
                  <li key={p.nickname}>
                    <PlayerCard p={p} back={pager(page)} />
                  </li>
                ))}
              </ul>
            )}

            <Pager
              newer={page > 0 && pager(page - 1)}
              older={result?.hasMore && pager(page + 1)}
              labels={["Назад", "Дальше"]}
            />
          </>
        )}
      </div>
    </Page>
  );
}
