"use client";

import { useId, useState } from "react";
import { useBrowserZone } from "./local-time";

/**
 * Date and time typed in the browser's own zone. The form carries the moment as ISO UTC
 * (`starts_at`) and the zone name (`tz`), so the server stores UTC and never guesses a zone.
 */
export function LocalDateTimeInput({
  label,
  name = "starts_at",
  withZone = true,
  initial = "",
}: {
  label: string;
  name?: string;
  withZone?: boolean;
  /** Filled in beforehand, as "2027-01-02T19:00" of the reader's own clock. */
  initial?: string;
}) {
  const id = useId();
  const [value, setValue] = useState(initial);
  const tz = useBrowserZone();
  const moment = tz && value ? new Date(value) : null;
  const iso =
    moment && !Number.isNaN(moment.getTime()) ? moment.toISOString() : "";
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <input
        id={id}
        type="datetime-local"
        required
        value={value}
        onChange={(e) => setValue(e.target.value)}
        className="bg-paper text-ink border-line min-h-11 rounded-xl border px-3"
      />
      <input type="hidden" name={name} value={iso} />
      {withZone && <input type="hidden" name="tz" value={tz ?? ""} />}
      <p className="text-ink-muted text-sm">Время в вашем часовом поясе.</p>
    </div>
  );
}
