import { Icon } from "@/components/ui/icon";

export type StepState = "done" | "current" | "todo";

/** The square of a step: a tick, or its number. */
export function StepMark({ state, n }: { state: StepState; n: number }) {
  return (
    <span
      aria-hidden="true"
      className={`rounded-chip flex size-8 shrink-0 items-center justify-center border-2 text-sm font-bold ${
        state === "done"
          ? "border-brand-600 bg-brand-600 text-on-brand"
          : state === "current"
            ? "border-brand-600 text-brand-700"
            : "border-line text-ink-muted"
      }`}
    >
      {state === "done" ? <Icon name="check" /> : n}
    </span>
  );
}

const SAID: Record<StepState, string> = {
  done: " (готово)",
  current: " (сейчас)",
  todo: "",
};

/** Where the newcomer is: Telegram, Minecraft, access. */
export function StepIndicator({
  steps,
}: {
  steps: { label: string; state: StepState }[];
}) {
  return (
    <ol
      className="flex items-center gap-2 sm:gap-3"
      aria-label="Шаги регистрации"
    >
      {steps.map((s, i) => (
        <li
          key={s.label}
          className="flex flex-1 items-center gap-2 last:flex-none sm:gap-3"
          aria-current={s.state === "current" ? "step" : undefined}
        >
          <StepMark state={s.state} n={i + 1} />
          <span
            className={`font-semibold ${s.state === "todo" ? "text-ink-muted" : ""} ${s.state === "current" ? "" : "max-sm:sr-only"}`}
          >
            {s.label}
            <span className="sr-only">{SAID[s.state]}</span>
          </span>
          {i < steps.length - 1 && (
            <span
              aria-hidden="true"
              className={`h-0.5 flex-1 ${s.state === "done" ? "bg-brand-600" : "bg-line"}`}
            />
          )}
        </li>
      ))}
    </ol>
  );
}
