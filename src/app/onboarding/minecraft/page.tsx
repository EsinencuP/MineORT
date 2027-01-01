import type { Metadata } from "next";
import { getAccessOverview } from "@/lib/access/store";
import { requireUser } from "@/lib/auth/guards";
import { getWhitelistState } from "@/lib/bridge/whitelist";
import { isEnabled } from "@/lib/flags";
import { getSettings } from "@/lib/guides/store";
import { safely } from "@/lib/safe";
import { getPublicServerStatus } from "@/lib/site/server-status";
import { OnboardingView } from "@/components/portal/onboarding-view";

export const metadata: Metadata = { title: "Подключите своего персонажа" };
export const dynamic = "force-dynamic";

const CODE = /^[A-Za-z0-9_-]{8,64}$/;
const DAY = 86_400_000;

/** Date from which a new application is allowed, or null when the cooldown is over. */
function retryDate(decidedAt: number | null): string | null {
  if (!decidedAt) return null;
  const until = decidedAt + 7 * DAY;
  return until > Date.now()
    ? new Date(until).toLocaleDateString("ru-RU")
    : null;
}

export default async function OnboardingPage({
  searchParams,
}: PageProps<"/onboarding/minecraft">) {
  const user = await requireUser("/onboarding/minecraft");
  const sp = await searchParams;
  const [o, wl, settings] = await Promise.all([
    getAccessOverview(user.userId),
    getWhitelistState(user.userId),
    safely("settings", getSettings, null),
  ]);

  const serverState = await safely(
    "server status",
    getPublicServerStatus,
    "unknown" as const,
  );
  const app = o.application;
  const decidedAt = app?.decided_at ? Date.parse(app.decided_at) : null;
  const rejected = app?.status === "rejected";
  const retryOn = rejected ? retryDate(decidedAt) : null;
  const open = !isEnabled("ff_invitations");
  const code =
    !open && typeof sp.code === "string" && CODE.test(sp.code) ? sp.code : null;

  return (
    <OnboardingView
      open={open}
      nick={o.identity?.nickname ?? null}
      nickLocked={
        o.membership?.status === "approved" ||
        o.identity?.binding_status === "confirmed"
      }
      // no rules yet: nothing to accept, the box is not shown
      rulesAccepted={o.rulesAccepted || (open && !o.rules)}
      invitePrefill={code}
      application={
        app
          ? {
              status: app.status as
                "pending" | "approved" | "rejected" | "withdrawn",
              reason: app.decision_reason,
              retryOn,
            }
          : null
      }
      viaInvitation={
        !!o.membership &&
        !!(o.membership as { source_redemption_id?: string | null })
          .source_redemption_id
      }
      membershipApproved={o.membership?.status === "approved"}
      whitelistApplied={wl?.desired === "on" && wl.applied_state === "applied"}
      error={typeof sp.error === "string" ? sp.error : null}
      ok={typeof sp.ok === "string" ? sp.ok : null}
      supportContact={settings?.support_contact || null}
      serverState={serverState}
    />
  );
}
