"use client";

import { useState } from "react";

/** A description of any length: its first lines, the rest on demand. */
export function LongText({
  text,
  className = "",
}: {
  text: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const long = text.length > 240 || text.split("\n").length > 3;
  return (
    <div className={className}>
      <p
        className={`max-w-[68ch] break-words whitespace-pre-line ${long && !open ? "line-clamp-3" : ""}`}
      >
        {text}
      </p>
      {long && (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="text-brand-700 min-h-11 font-semibold"
        >
          {open ? "Свернуть" : "Читать полностью"}
        </button>
      )}
    </div>
  );
}
