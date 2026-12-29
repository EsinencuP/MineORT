import type { ReactNode } from "react";
import { buttonClass } from "./button-styles";
import { Icon } from "./icon";

/** One line of a search over a list. What it keeps goes along in hidden fields. */
export function SearchForm({
  action,
  name = "q",
  value,
  label,
  maxLength = 60,
  keep = {},
  children,
  className = "",
}: {
  action: string;
  name?: string;
  value?: string;
  /** What is searched for: «Название проекта». */
  label: string;
  maxLength?: number;
  keep?: Record<string, string | undefined>;
  /** More filters of the same form. */
  children?: ReactNode;
  className?: string;
}) {
  return (
    <form
      role="search"
      action={action}
      className={`flex flex-wrap items-center gap-2 ${className}`}
    >
      <input
        type="search"
        name={name}
        defaultValue={value}
        maxLength={maxLength}
        aria-label={label}
        placeholder={label}
        className="field min-h-11 min-w-40 flex-1"
      />
      {children}
      <button
        type="submit"
        aria-label="Найти"
        className={buttonClass("secondary", "size-11 shrink-0 px-0!")}
      >
        <Icon name="search" />
      </button>
      {Object.entries(keep).map(
        ([key, kept]) =>
          kept && <input key={key} type="hidden" name={key} value={kept} />,
      )}
    </form>
  );
}
