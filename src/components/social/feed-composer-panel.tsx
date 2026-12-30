"use client";

import { useRef, useState, type ReactNode } from "react";
import { MinecraftAvatar } from "@/components/portal/minecraft-avatar";
import { Card } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";

/** One line over the feed that opens into the form of a new post. */
export function FeedComposerPanel({
  children,
  initiallyExpanded = false,
  nick,
}: {
  children: ReactNode;
  initiallyExpanded?: boolean;
  nick: string | null;
}) {
  const [expanded, setExpanded] = useState(initiallyExpanded);
  const form = useRef<HTMLDivElement>(null);
  return (
    <Card aria-label="Новая запись" className="p-3 sm:p-4">
      {!expanded && (
        <button
          type="button"
          onClick={() => {
            setExpanded(true);
            requestAnimationFrame(() =>
              form.current?.querySelector("textarea")?.focus(),
            );
          }}
          className="group flex w-full items-center gap-3 text-left"
        >
          <MinecraftAvatar nick={nick} size={44} />
          <span className="field text-ink-muted group-hover:text-ink flex min-h-11 min-w-0 flex-1 items-center rounded-full! px-5">
            Что нового?
          </span>
          <Icon name="image" size={24} className="text-ink-muted mx-1" />
        </button>
      )}
      <div ref={form} className={expanded ? "" : "hidden"}>
        {children}
      </div>
    </Card>
  );
}
