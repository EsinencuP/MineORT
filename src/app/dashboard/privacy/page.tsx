import { redirect } from "next/navigation";
import { PrivacyForm } from "@/components/players/privacy-form";
import { SettingsFrame } from "@/components/portal/settings-frame";
import { isAchievement } from "@/lib/community/achievements";
import { getPrivacy } from "@/lib/community/profile";
import { playerProgress } from "@/lib/community/progress";
import { requireFlag } from "@/lib/flags";
import { getMyGuild } from "@/lib/guilds/store";
import { safely } from "@/lib/safe";
import { getViewer } from "@/lib/social/viewer";

export const metadata = { title: "Кто что видит" };

export default async function PrivacyPage({
  searchParams,
}: PageProps<"/dashboard/privacy">) {
  await requireFlag("ff_p1a");
  const viewer = await getViewer();
  if (!viewer.userId) redirect("/login");
  const [sp, value, progress, mine] = await Promise.all([
    searchParams,
    getPrivacy(viewer.userId),
    safely("titles", () => playerProgress(viewer.userId!), null),
    safely("my guild", () => getMyGuild(viewer.userId!), null),
  ]);
  return (
    <SettingsFrame
      current="privacy"
      feedback={sp}
      okTexts={{ privacy: "Настройки профиля сохранены." }}
    >
      <PrivacyForm
        value={value}
        titles={(progress?.awards ?? [])
          .map((a) => a.code)
          .filter(isAchievement)}
        inGuild={!!mine?.guild}
      />
    </SettingsFrame>
  );
}
