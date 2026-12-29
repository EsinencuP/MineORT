/** How much is done. `label` is for a screen reader; beside the bar stands the number. */
export function ProgressBar({
  value,
  label,
  className = "",
}: {
  value: number;
  label: string;
  className?: string;
}) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <span className={`flex items-center gap-3 ${className}`}>
      <span
        role="progressbar"
        aria-valuenow={v}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label}
        className="bg-line rounded-chip h-2 min-w-16 flex-1 overflow-hidden"
      >
        <span
          className="bg-brand-600 block h-full"
          style={{ width: `${v}%` }}
        />
      </span>
      <span className="text-sm font-semibold tabular-nums">{v}%</span>
    </span>
  );
}
