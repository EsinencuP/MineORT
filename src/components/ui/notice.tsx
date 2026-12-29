import type { ReactNode } from "react";
import { messageFor } from "@/lib/access/messages";
import { Icon, type IconName } from "./icon";

const LOOK = {
  ok: ["bg-ok-bg text-ok", "check"],
  warn: ["bg-warn-bg text-warn", "warning"],
  danger: ["bg-danger-bg text-danger", "warning"],
  info: ["bg-info-bg text-info", "info"],
} as const satisfies Record<string, readonly [string, IconName]>;

/** A sentence that the reader must not miss. */
export function Banner({
  tone,
  role,
  action,
  children,
}: {
  tone: keyof typeof LOOK;
  role?: "alert" | "status";
  action?: ReactNode;
  children: ReactNode;
}) {
  const [look, icon] = LOOK[tone];
  return (
    <div
      role={role}
      className={`rounded-btn flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3 font-medium ${look}`}
    >
      <div className="flex min-w-60 flex-1 items-start gap-2.5">
        <Icon name={icon} size={24} />
        <div className="min-w-0">{children}</div>
      </div>
      {action}
    </div>
  );
}

/** Reads ?error=code / ?ok=1 from page search params and shows one banner. */
export function Notice({
  error,
  ok,
  okTexts = {},
}: {
  error?: string | string[];
  ok?: string | string[];
  /** Text per ?ok=<key> value; unknown keys show a generic message. */
  okTexts?: Record<string, string>;
}) {
  if (typeof error === "string" && error)
    return (
      <Banner tone="danger" role="alert">
        {messageFor(error)}
      </Banner>
    );
  if (ok)
    return (
      <Banner tone="ok" role="status">
        {(typeof ok === "string" && okTexts[ok]) || "Готово."}
      </Banner>
    );
  return null;
}
