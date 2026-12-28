"use client";

import { useEffect } from "react";
import { Button, ButtonLink } from "@/components/ui/button";

/** Shown inside the site frame when a page fails. The code helps to find the entry in the server log. */
export default function PageError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  const digest =
    error instanceof Error && "digest" in error ? String(error.digest) : null;

  return (
    <div
      role="alert"
      className="mx-auto flex w-full max-w-2xl flex-col items-start gap-4 px-4 py-12 sm:px-8 sm:py-20"
    >
      <h1 className="text-3xl font-bold">Не получилось открыть страницу</h1>
      <p className="text-ink-muted">
        Это сбой на нашей стороне. Попробуйте ещё раз. Если не поможет, сообщите
        администрации{digest ? " и назовите код ошибки" : ""}.
      </p>
      {digest && (
        <p className="text-ink-muted font-mono text-sm">Код: {digest}</p>
      )}
      <div className="flex flex-wrap gap-3">
        <Button onClick={() => retry()}>Попробовать ещё раз</Button>
        <ButtonLink href="/" variant="secondary">
          На главную
        </ButtonLink>
      </div>
    </div>
  );
}
