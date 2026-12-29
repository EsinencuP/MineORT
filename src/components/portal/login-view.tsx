import Link from "next/link";
import { TelegramLoginButton } from "./telegram-login";

export type LoginError =
  "cancelled" | "invalid" | "rate_limited" | "blocked" | "not_configured";

const ERRORS: Record<LoginError, { title: string; text: string }> = {
  cancelled: {
    title: "Вход отменён",
    text: "Окно Telegram закрылось до подтверждения. Попробуйте ещё раз.",
  },
  invalid: {
    title: "Не удалось подтвердить вход",
    text: "Что-то пошло не так при проверке. Начните вход заново.",
  },
  rate_limited: {
    title: "Слишком много попыток",
    text: "Подождите минуту и попробуйте снова.",
  },
  blocked: {
    title: "Этот аккаунт не может войти",
    text: "Доступ ограничен администрацией.",
  },
  not_configured: {
    title: "Вход временно недоступен",
    text: "Мы уже разбираемся. Попробуйте чуть позже.",
  },
};

const LINK =
  "text-ink-muted hover:text-ink inline-flex min-h-11 items-center underline underline-offset-4";

/**
 * One button, because there is one way in. Presentational, so the same markup serves /login and the
 * design preview; `startLoading` shows the "opening Telegram" state.
 */
export function LoginView({
  href,
  error,
  detail,
  startLoading = false,
}: {
  href: string;
  error?: LoginError | null;
  detail?: string | null;
  startLoading?: boolean;
}) {
  const err = error ? ERRORS[error] : null;
  return (
    <div className="mx-auto grid w-full max-w-5xl items-center gap-10 px-4 py-8 sm:px-8 sm:py-12 lg:grid-cols-2">
      <div className="max-w-md max-lg:mx-auto">
        <h1>Вход в MineOrt</h1>
        <p className="mt-2 text-lg leading-7">
          Войдите через Telegram: пароль придумывать не нужно, а сайт запомнит
          вас на этом устройстве.
        </p>
        {err && (
          <div
            role="alert"
            className="bg-danger-bg text-danger rounded-btn mt-5 px-4 py-3"
          >
            <p className="font-semibold">{err.title}</p>
            <p>{[err.text, detail].filter(Boolean).join(" ")}</p>
          </div>
        )}
        <div className="mt-6">
          <TelegramLoginButton href={href} startLoading={startLoading} />
        </div>
        <p className="text-ink-muted mt-3">
          Впервые здесь? После входа спросим ваш ник в Minecraft.
        </p>
        <p className="mt-4 flex flex-wrap gap-x-5 text-sm">
          <Link href="/rules" className={LINK}>
            Правила сервера
          </Link>
          <Link href="/privacy" className={LINK}>
            Политика конфиденциальности
          </Link>
        </p>
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/art/hero.webp"
        width={1200}
        height={952}
        decoding="async"
        alt=""
        className="hidden w-full lg:block"
      />
    </div>
  );
}
