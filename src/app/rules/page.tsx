import type { Metadata } from "next";
import { acceptRulesAction } from "@/app/actions/access";
import { currentRules, hasAcceptedCurrentRules } from "@/lib/access/store";
import { getCurrentUser } from "@/lib/auth/current-user";
import { safely } from "@/lib/safe";
import { safeReturnTo } from "@/lib/auth/session-policy";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Page, PageHead } from "@/components/ui/page";
import { EmptyState } from "@/components/ui/states";
import { StatusBadge } from "@/components/ui/status-badge";

export const dynamic = "force-dynamic"; // reads the session and live data on every request

export const metadata: Metadata = { title: "Правила сервера" };

export default async function RulesPage({ searchParams }: PageProps<"/rules">) {
  const sp = await searchParams;
  const [rules, user] = await Promise.all([
    safely("rules", currentRules, null),
    safely("session", getCurrentUser, null),
  ]);
  const accepted =
    user && rules ? await hasAcceptedCurrentRules(user.userId) : false;
  const returnTo = safeReturnTo(
    typeof sp.return_to === "string" ? sp.return_to : "/rules",
  );

  return (
    <Page narrow feedback={sp} okTexts={{ rules: "Правила приняты." }}>
      <PageHead title="Правила сервера" />
      {!rules ? (
        <EmptyState
          title="Правила пока не опубликованы"
          description="Они появятся здесь, когда администратор опубликует первую версию."
        />
      ) : (
        <>
          <Card className="mb-5">
            <div className="max-w-[68ch] text-[17px] leading-7 whitespace-pre-wrap">
              {rules.body}
            </div>
          </Card>
          {user ? (
            accepted ? (
              <StatusBadge tone="ok">Вы приняли эту версию правил</StatusBadge>
            ) : (
              <form action={acceptRulesAction}>
                <input type="hidden" name="version_id" value={rules.id} />
                <input type="hidden" name="return_to" value={returnTo} />
                <Button type="submit">Принимаю правила</Button>
              </form>
            )
          ) : (
            <p className="text-ink-muted">
              Войдите через Telegram, чтобы принять правила.
            </p>
          )}
        </>
      )}
      {rules && (
        <p className="text-ink-muted mt-4 text-sm">
          Версия {rules.version_major}.{rules.version_minor} от{" "}
          {new Date(rules.published_at).toLocaleDateString("ru-RU")}
        </p>
      )}
    </Page>
  );
}
