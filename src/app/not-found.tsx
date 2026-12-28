import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/button";

export const metadata: Metadata = { title: "Страница не найдена" };

/**
 * One text for a wrong address, a closed section and an object the viewer may not see: the page
 * must not tell them apart. There is deliberately no root loading.tsx: it would start streaming
 * before the page decides, and a missing page or a login redirect would answer 200.
 */
export default function NotFound() {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col items-start gap-4 px-4 py-12 sm:px-8 sm:py-20">
      <p className="text-ink-muted text-sm">Ошибка 404</p>
      <h1 className="text-3xl font-bold">Страница не найдена</h1>
      <p className="text-ink-muted">
        Такой страницы нет, или этот раздел сейчас закрыт для вас. Проверьте
        адрес или вернитесь на главную.
      </p>
      <div className="flex flex-wrap gap-3">
        <ButtonLink href="/">На главную</ButtonLink>
        <ButtonLink href="/guide" variant="secondary">
          Как играть
        </ButtonLink>
      </div>
    </div>
  );
}
