import type { ReactNode } from "react";
import { Icon } from "./icon";

/** What is needed rarely, one press away. */
export function Disclosure({
  label,
  open,
  className = "",
  children,
}: {
  label: ReactNode;
  open?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <details open={open} className={`group ${className}`}>
      <summary className="text-brand-700 inline-flex min-h-11 items-center gap-1.5 font-semibold">
        {label}
        <Icon
          name="chevron-down"
          className="transition-transform group-open:rotate-180"
        />
      </summary>
      <div className="pt-2 pb-1">{children}</div>
    </details>
  );
}
