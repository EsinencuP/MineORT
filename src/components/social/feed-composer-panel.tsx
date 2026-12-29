"use client";

import { useRef, useState, type ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";

/** One line over the feed that opens into the form of a new post. */
export function FeedComposerPanel({
  children,
  initiallyExpanded = false,
}: {
  children: ReactNode;
  initiallyExpanded?: boolean;
}) {
  const [expanded, setExpanded] = useState(initiallyExpanded);
  const form = useRef<HTMLDivElement>(null);
  return (
    <Card aria-label="Новая запись" className="p-3 sm:p-3">
      {!expanded && (
        <button
          type="button"
          onClick={() => {
            setExpanded(true);
            requestAnimationFrame(() =>
              form.current?.querySelector("textarea")?.focus(),
            );
          }}
          className="field text-ink-muted hover:text-ink flex min-h-12 w-full items-center gap-3 text-left"
        >
          <Icon name="edit" className="text-brand-700" />
          Что нового?
        </button>
      )}
      <div ref={form} className={expanded ? "p-1" : "hidden"}>
        {children}
      </div>
    </Card>
  );
}
