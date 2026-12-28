import { redirect } from "next/navigation";
import { PrivacyForm } from "@/components/players/privacy-form";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Notice } from "@/components/ui/notice";
import { isAchievement } from "@/lib/community/achievements";
import { getPrivacy } from "@/lib/community/profile";
import { playerProgress } from "@/lib/community/progress";
import { requireFlag } from "@/lib/flags";
import { getMyGuild } from "@/lib/guilds/store";
import { safely } from "@/lib/safe";
import { authorsOf } from "@/lib/social/authors";
import { getViewer } from "@/lib/social/viewer";

export const metadata = { title: "Кто что видит" };

export default async function PrivacyPage({
  searchParams,
}: PageProps<"/dashboard/privacy">) {
  await requireFlag("ff_p1a");
  const viewer = await getViewer();
  if (!viewer.userId) redirect("/login");
  const [sp, value, progress, mine, names] = await Promise.all([
    searchParams,
    getPrivacy(viewer.userId),
    safely("titles", () => playerProgress(viewer.userId!), null),
    safely("my guild", () => getMyGuild(viewer.userId!), null),
    authorsOf([viewer.userId]),
  ]);
  const nick = names.get(viewer.userId)?.nick;
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-8">
      <Breadcrumbs
        items={[
          { label: "Личный кабинет", href: "/dashboard" },
          ...(nick ? [{ label: "Профиль", href: `/players/${nick}` }] : []),
          { label: "Кто что видит" },
        ]}
      />
      <h1 className="mt-3 text-[clamp(1.5rem,4vw,2.1rem)] leading-tight">
        Кто что видит
      </h1>
      <p className="mt-2 mb-5 max-w-[62ch]">
        Координаты домов и личных точек сайт не публикует сам. Их откроете
        только вы.
      </p>
      <div className="mb-4 empty:hidden">
        <Notice
          error={sp.error}
          ok={sp.ok}
          okTexts={{ privacy: "Настройки профиля сохранены." }}
        />
      </div>
      <PrivacyForm
        value={value}
        titles={(progress?.awards ?? [])
          .map((a) => a.code)
          .filter(isAchievement)}
        inGuild={!!mine?.guild}
      />
    </div>
  );
}
