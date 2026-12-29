import { redirect } from "next/navigation";
import { MeTab } from "@/components/miniapp/views";
import { Notice } from "@/components/ui/notice";
import { getAccessOverview, getProfile } from "@/lib/access/store";
import { isAchievement } from "@/lib/community/achievements";
import { getPrivacy } from "@/lib/community/profile";
import { playerProgress } from "@/lib/community/progress";
import { isEnabled } from "@/lib/flags";
import { getMyGuild } from "@/lib/guilds/store";
import { pageIsOn } from "@/lib/menu";
import { safely } from "@/lib/safe";
import { getViewer } from "@/lib/social/viewer";

export const metadata = { title: "Профиль" };

export default async function MiniAppMe({ searchParams }: PageProps<"/tg/me">) {
  const { userId } = await getViewer();
  if (!userId) redirect("/tg?to=%2Ftg%2Fme");
  const [sp, access, me, privacy, progress, mine] = await Promise.all([
    searchParams,
    getAccessOverview(userId),
    getProfile(userId),
    isEnabled("ff_p1a")
      ? safely("app profile", () => getPrivacy(userId), null)
      : null,
    safely("app progress", () => playerProgress(userId), null),
    isEnabled("ff_p1b_guilds")
      ? safely("app guild", () => getMyGuild(userId), null)
      : null,
  ]);
  const nick = access.identity?.nickname ?? null;
  return (
    <>
      <div className="mb-4 empty:hidden">
        <Notice
          error={sp.error}
          ok={sp.ok}
          okTexts={{
            game_confirmed: "Ник подтверждён. Возвращайтесь в игру!",
          }}
        />
      </div>
      <MeTab
        name={me.name}
        nick={nick}
        title={isAchievement(privacy?.title) ? privacy.title : null}
        guild={mine?.guild ?? null}
        stats={(progress?.metrics ?? []).map(({ label, text }) => ({
          label,
          text,
        }))}
        achievements={(progress?.awards ?? [])
          .map((a) => a.code)
          .filter(isAchievement)}
        code={!!nick && access.identity?.binding_status !== "confirmed"}
        links={[
          ...(nick && isEnabled("ff_p1a")
            ? [
                {
                  href: `/players/${nick}`,
                  label: "Как меня видят другие",
                  icon: "user" as const,
                },
                {
                  href: "/dashboard/privacy",
                  label: "Кто что видит",
                  icon: "eye" as const,
                },
              ]
            : []),
          {
            href: "/dashboard/notifications/settings",
            label: "Что присылать",
            icon: "bell" as const,
          },
          {
            href: "/dashboard/messages",
            label: "Сообщения",
            icon: "mail" as const,
          },
          {
            href: "/dashboard/bookmarks",
            label: "Сохранённое",
            icon: "bookmark" as const,
          },
          {
            href: "/dashboard",
            label: "Личный кабинет",
            icon: "settings" as const,
          },
        ].filter(
          (link) =>
            !link.href.startsWith("/dashboard/") ||
            pageIsOn(link.href.replace("/settings", "")) ||
            link.href === "/dashboard/privacy",
        )}
      />
    </>
  );
}
