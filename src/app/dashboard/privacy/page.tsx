import { redirect } from "next/navigation";
import { PrivacyForm } from "@/components/players/privacy-form";
import { SettingsFrame } from "@/components/portal/settings-frame";
import { getPrivacy } from "@/lib/community/profile";
import { progressEnabled } from "@/lib/community/progress";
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
  const [sp, value, mine] = await Promise.all([
    searchParams,
    getPrivacy(viewer.userId),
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
        looks={progressEnabled()}
        inGuild={!!mine?.guild}
      />
    </SettingsFrame>
  );
}
