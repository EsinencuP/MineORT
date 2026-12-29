export type BadgeTone = "ok" | "warn" | "danger" | "info" | "neutral";

const tones: Record<BadgeTone, string> = {
  ok: "bg-ok-bg text-ok",
  warn: "bg-warn-bg text-warn",
  danger: "bg-danger-bg text-danger",
  info: "bg-info-bg text-info",
  neutral: "bg-well text-ink-muted",
};

/** One or two words of a state. The words say it, the colour only helps to find it. */
export function StatusBadge({
  tone = "neutral",
  children,
}: {
  tone?: BadgeTone;
  children: React.ReactNode;
}) {
  return (
    <span
      className={`rounded-chip inline-flex min-h-6 items-center px-2 text-sm font-semibold ${tones[tone]}`}
    >
      {children}
    </span>
  );
}
