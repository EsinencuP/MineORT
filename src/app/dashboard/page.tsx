import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AccountSettings } from "@/components/portal/account-settings";
import { SettingsFrame } from "@/components/portal/settings-frame";
import { getAccessOverview, getTelegramBinding } from "@/lib/access/store";
import { requireUser } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Настройки" };
export const dynamic = "force-dynamic";

const OK_TEXTS = {
  game_unlinked:
    "Minecraft отвязан. При следующем входе игра покажет новый код.",
};

/** The settings of the account. The cabinet itself is the start page of whoever has signed in. */
export default async function DashboardPage({
  searchParams,
}: PageProps<"/dashboard">) {
  const { userId } = await requireUser("/dashboard");
  const sp = await searchParams;
  if (sp.tab !== "settings") {
    // what an action answered goes along
    const q = new URLSearchParams();
    for (const key of ["ok", "error"])
      if (typeof sp[key] === "string") q.set(key, sp[key]);
    redirect(`/${q.size ? `?${q}` : ""}`);
  }
  const [access, telegram] = await Promise.all([
    getAccessOverview(userId),
    getTelegramBinding(userId),
  ]);
  return (
    <SettingsFrame current="account" feedback={sp} okTexts={OK_TEXTS}>
      <AccountSettings
        nick={access.identity?.nickname ?? null}
        telegram={
          telegram?.username
            ? `@${telegram.username}`
            : telegram
              ? "Привязан"
              : "Не привязан"
        }
        rulesAccepted={access.rulesAccepted}
        canUnlink={access.identity?.binding_status === "confirmed"}
      />
    </SettingsFrame>
  );
}
