"use client";

import { useState, useTransition } from "react";
import { allowBotAction } from "@/app/actions/notifications";
import { Button } from "@/components/ui/button";

/** Telegram itself asks whether the bot may write; the answer connects the bot to the account. */
export function AllowMessages() {
  const [pending, start] = useTransition();
  const [refused, setRefused] = useState(false);
  const ask = () => {
    const app = window.Telegram?.WebApp;
    if (!app?.initData) return setRefused(true);
    const answer = (allowed: boolean) =>
      allowed ? start(() => allowBotAction()) : setRefused(true);
    if (app.isVersionAtLeast("6.9")) app.requestWriteAccess(answer);
    else answer(true); // an old Telegram opens the app only from the chat with the bot
  };
  return (
    <>
      <Button type="button" onClick={ask} disabled={pending}>
        {pending ? "Подключаем…" : "Включить"}
      </Button>
      <p
        aria-live="polite"
        className="text-ink-muted mt-2 text-sm empty:hidden"
      >
        {refused
          ? "Telegram не дал разрешения. Напишите боту /start, и он подключится."
          : ""}
      </p>
    </>
  );
}
