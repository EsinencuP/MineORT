import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/current-user";
import { requireFlag } from "@/lib/flags";
import { ButtonLink } from "@/components/ui/button";
import { TelegramLoginButton } from "@/components/portal/telegram-login";

export const metadata: Metadata = { title: "Приглашение" };
export const dynamic = "force-dynamic";

export default async function InvitePage({
  params,
}: PageProps<"/invite/[code]">) {
  await requireFlag("ff_invitations");
  const { code } = await params;
  const user = await getCurrentUser();
  // Signed in: continue in the wizard with the code already filled in.
  if (user) redirect(`/onboarding/minecraft?code=${encodeURIComponent(code)}`);

  const next = `/onboarding/minecraft?code=${encodeURIComponent(code)}`;
  return (
    <div className="mx-auto w-full max-w-md px-4 py-8 sm:py-12">
      <h1>Вас пригласили в MineOrt</h1>
      <p className="mt-2 mb-6 text-lg leading-7">
        Войдите через Telegram, и мы сами подставим код приглашения.
      </p>
      <TelegramLoginButton
        href={`/api/auth/telegram/start?return_to=${encodeURIComponent(next)}`}
      />
      <ButtonLink href="/rules" variant="ghost" className="mt-3 w-full">
        Прочитать правила сервера
      </ButtonLink>
    </div>
  );
}
