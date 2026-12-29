import type { BadgeTone } from "@/components/ui/status-badge";

export type Line = { tone: BadgeTone; text: string };

export function applicationLine(status: string | undefined): Line {
  switch (status) {
    case "pending":
      return { tone: "warn", text: "На рассмотрении" };
    case "approved":
      return { tone: "ok", text: "Одобрена" };
    case "rejected":
      return { tone: "danger", text: "Отклонена" };
    case "withdrawn":
      return { tone: "neutral", text: "Отозвана" };
    default:
      return { tone: "neutral", text: "Нет" };
  }
}

export function membershipLine(status: string | undefined): Line {
  switch (status) {
    case "approved":
      return { tone: "ok", text: "Получен" };
    case "pending":
      return { tone: "warn", text: "Ждёт решения" };
    case "suspended":
      return { tone: "danger", text: "Приостановлен" };
    default:
      return { tone: "neutral", text: "Пока нет" };
  }
}

/** Honest text: "applied" is the only state that means the game server really has the entry. */
export function whitelistLine(
  wl: { desired: string; applied_state: string } | null,
): Line {
  if (!wl || wl.desired === "off")
    return { tone: "neutral", text: "Не оформлен" };
  switch (wl.applied_state) {
    case "applied":
      return { tone: "ok", text: "Открыт" };
    case "failed":
      return {
        tone: "danger",
        text: "Сбой, администратор знает",
      };
    case "drift":
      return { tone: "warn", text: "Сервер сверяет" };
    default:
      return { tone: "warn", text: "Сервер добавляет" };
  }
}

export function identityLine(confirmed: boolean): Line {
  return confirmed
    ? { tone: "ok", text: "Подтверждён" }
    : {
        tone: "neutral",
        text: "Ждёт код из игры",
      };
}
