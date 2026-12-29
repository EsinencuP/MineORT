import type { ReactNode } from "react";

/** A few numbers in a row, without boxes. Unknown numbers are left out. */
export function StatLine({
  items,
  className = "",
}: {
  items: { label: string; value: ReactNode }[];
  className?: string;
}) {
  const known = items.filter(
    (item) => item.value !== null && item.value !== "",
  );
  if (!known.length) return null;
  return (
    <dl className={`flex flex-wrap gap-x-8 gap-y-3 ${className}`}>
      {known.map((item) => (
        <div key={item.label} className="flex flex-col-reverse">
          <dt className="text-ink-muted text-sm">{item.label}</dt>
          <dd className="text-xl font-semibold tabular-nums">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
