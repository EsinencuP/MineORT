import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { CopyButton } from "@/components/portal/copy-button";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Page, PageHead } from "@/components/ui/page";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getSettings } from "@/lib/guides/store";
import { getStageForUser } from "@/lib/onboarding/server";
import { CAN_CONNECT, ctaFor } from "@/lib/onboarding/stage";
import { safely } from "@/lib/safe";

export const dynamic = "force-dynamic"; // reads the session and live data on every request

export const metadata: Metadata = { title: "Подключиться к серверу" };

function Step({
  n,
  title,
  children,
}: {
  n: number;
  title: string;
  children: ReactNode;
}) {
  return (
    <li className="flex gap-3 py-3.5">
      <span
        aria-hidden="true"
        className="bg-well rounded-chip flex size-8 shrink-0 items-center justify-center font-semibold"
      >
        {n}
      </span>
      <div className="min-w-0">
        <h2 className="text-lg leading-8">{title}</h2>
        <div>{children}</div>
      </div>
    </li>
  );
}

const LINK = "text-brand-700 font-semibold underline underline-offset-4";

/**
 * Connection wizard. Open to everyone (OD-03), but the server address and "you can connect"
 * appear only when the whitelist entry is applied (applied_state = applied).
 */
export default async function StartPage() {
  const [user, settings] = await Promise.all([
    safely("session", getCurrentUser, null),
    safely("settings", getSettings, {
      server_address: "",
      minecraft_version: "",
      client_build_url: "",
      support_contact: "",
    }),
  ]);
  // Without data the safe answer is "guest": the server address stays hidden.
  const stage = user
    ? await safely(
        "stage",
        async () => (await getStageForUser(user.userId)).stage,
        "guest" as const,
      )
    : "guest";
  const canConnect = CAN_CONNECT.has(stage);
  const cta = ctaFor(stage);

  return (
    <Page narrow>
      <PageHead title="Подключиться к серверу" />
      {canConnect ? (
        <Card
          aria-label="Адрес сервера"
          className="border-brand-600 flex flex-wrap items-center justify-between gap-3"
        >
          {settings.server_address ? (
            <>
              <div className="min-w-0">
                <p className="text-ink-muted text-sm">Адрес сервера</p>
                <p className="font-mono text-xl font-semibold break-all">
                  {settings.server_address}
                </p>
              </div>
              <CopyButton
                text={settings.server_address}
                label="Копировать адрес"
              />
            </>
          ) : (
            <p>Можно подключаться. Адрес сервера скоро появится здесь.</p>
          )}
        </Card>
      ) : (
        <Card
          role="status"
          className="flex flex-wrap items-center justify-between gap-3"
        >
          <p className="min-w-60 flex-1">
            {stage === "access_preparing"
              ? "Доступ подготавливается: сервер ещё не подтвердил ваш ник. Адрес появится здесь, а пока можно пользоваться сайтом."
              : "Адрес сервера появится здесь, когда вы получите доступ."}
          </p>
          <ButtonLink href={cta.href}>{cta.label}</ButtonLink>
        </Card>
      )}

      <ol className="divide-line mt-4 divide-y">
        <Step n={1} title="Установите игру">
          <p>
            Нужен обычный Minecraft Java Edition
            {settings.minecraft_version && (
              <>
                {" "}
                <b className="font-semibold">
                  версии {settings.minecraft_version}
                </b>
              </>
            )}
            . Моды не нужны.
            {settings.client_build_url && (
              <>
                {" "}
                <a
                  className={LINK}
                  href={settings.client_build_url}
                  rel="noopener noreferrer"
                >
                  Скачать лаунчер
                </a>
              </>
            )}
          </p>
        </Step>
        <Step n={2} title="Добавьте сервер">
          <p>
            В игре откройте «Сетевая игра», нажмите «Добавить» и вставьте адрес.
          </p>
        </Step>
        <Step n={3} title="Войдите под своим ником">
          <p>
            Ник в лаунчере должен совпадать с ником на сайте, включая большие и
            маленькие буквы.
          </p>
        </Step>
        <Step n={4} title="Введите код на сайте">
          <p>
            При первом входе в чате игры появится код из 6 цифр. Введите его в{" "}
            <Link className={LINK} href="/dashboard">
              кабинете
            </Link>{" "}
            в течение 5 минут. Это нужно один раз.
          </p>
        </Step>
      </ol>
      <p className="mt-2">
        Не получается?{" "}
        <Link className={LINK} href="/guide">
          Подробная инструкция
        </Link>
        {settings.support_contact && (
          <>. Или напишите администрации: {settings.support_contact}</>
        )}
      </p>
    </Page>
  );
}
