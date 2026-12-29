"use client";

import { useEffect, useRef, useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { SIGN_IN_AGAIN, useInTelegram, useSignIn } from "./telegram";

const FAILED: Record<string, { title: string; text: string }> = {
  outside: {
    title: "Откройте приложение из бота",
    text: "Telegram не передал данные для входа. Закройте это окно и нажмите кнопку «MineOrt» в чате с ботом.",
  },
  blocked: {
    title: "Доступ закрыт",
    text: "Этот аккаунт заблокирован.",
  },
  rate_limited: {
    title: "Слишком часто",
    text: "Подождите минуту и попробуйте снова.",
  },
  network: {
    title: "Нет связи",
    text: "Не получилось связаться с сайтом. Проверьте интернет и попробуйте снова.",
  },
};
const OTHER = {
  title: "Войти не получилось",
  text: "Закройте приложение и откройте его из бота ещё раз.",
};

/** What a person sees before the sign-in, which takes a moment and needs no button. */
export function MiniAppEntry({ bot }: { bot: string | null }) {
  const inside = useInTelegram();
  const state = useSignIn();
  const [stuck, setStuck] = useState(false);
  const step = useRef(state.step);
  useEffect(() => {
    // the app had signed in before, so the session has ended since then
    if (step.current === "done") window.dispatchEvent(new Event(SIGN_IN_AGAIN));
    const timer = setTimeout(() => setStuck(true), 15_000);
    return () => clearTimeout(timer);
  }, []);
  const failed = !inside
    ? null
    : state.step === "failed"
      ? (FAILED[state.error] ?? OTHER)
      : stuck
        ? OTHER
        : null;
  return (
    <div className="flex min-h-[70dvh] flex-col items-center justify-center gap-4 text-center">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/logo-160.webp" alt="" width={96} height={96} />
      <h1 className="text-2xl">MineOrt</h1>
      <div aria-live="polite" className="max-w-sm">
        {failed ? (
          <>
            <h2 className="text-lg">{failed.title}</h2>
            <p className="text-ink-muted mt-1">
              {failed.text}
              {state.step === "failed" && state.reason
                ? ` Причина: ${state.reason}`
                : ""}
            </p>
          </>
        ) : inside ? (
          <p className="text-ink-muted">Входим через Telegram…</p>
        ) : (
          <p className="text-ink-muted">
            Это приложение открывается внутри Telegram. В браузере всё то же
            есть на сайте.
          </p>
        )}
      </div>
      {failed && failed !== FAILED.blocked && (
        <Button type="button" onClick={() => location.reload()}>
          Попробовать снова
        </Button>
      )}
      {!inside && (
        <div className="flex flex-wrap justify-center gap-3">
          {bot && (
            <a
              href={`https://t.me/${bot}`}
              className="bg-brand-600 text-on-brand rounded-btn inline-flex min-h-12 items-center px-6 font-semibold"
            >
              Открыть бота
            </a>
          )}
          <ButtonLink href="/dashboard" variant="secondary">
            Перейти на сайт
          </ButtonLink>
        </div>
      )}
    </div>
  );
}
