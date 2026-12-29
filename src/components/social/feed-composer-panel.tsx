"use client";

import { useId, useState, type ReactNode } from "react";

export function FeedComposerPanel({
  children,
  initiallyExpanded = false,
}: {
  children: ReactNode;
  initiallyExpanded?: boolean;
}) {
  const [expanded, setExpanded] = useState(initiallyExpanded);
  const formId = useId();

  return (
    <aside aria-label="Создание публикации" className="min-w-0">
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={formId}
        onClick={() => setExpanded(!expanded)}
        className="border-line bg-surface text-brand-700 hover:bg-brand-50 inline-flex min-h-11 items-center gap-2 rounded-xl border px-4 font-[family-name:var(--app-text)]! text-sm font-semibold tracking-normal! @min-[46rem]/feed:hidden"
      >
        <span className="text-base leading-none" aria-hidden="true">
          {expanded ? "−" : "+"}
        </span>
        Новая публикация
      </button>
      <div
        id={formId}
        className={`${expanded ? "mt-3" : "hidden"} @min-[46rem]/feed:mt-0 @min-[46rem]/feed:block`}
      >
        {children}
      </div>
    </aside>
  );
}
