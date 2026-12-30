"use client";

import { useEffect, useRef } from "react";

/** The text of a new post. What is not published yet waits in this browser. */
export function DraftText({
  user,
  published,
}: {
  user: string;
  published: boolean;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const key = `mineort.post-draft.${user}`;
  useEffect(() => {
    try {
      if (published) localStorage.removeItem(key);
      else if (ref.current && !ref.current.value)
        ref.current.value = localStorage.getItem(key) ?? "";
    } catch {
      // the storage may be closed in a private window
    }
  }, [key, published]);
  return (
    <textarea
      id="post-body"
      name="body"
      aria-label="Текст записи"
      required
      maxLength={2000}
      rows={3}
      ref={ref}
      placeholder="Что построили, нашли, задумали? Работают #теги и @ники"
      onChange={(event) => {
        try {
          localStorage.setItem(key, event.target.value);
        } catch {}
      }}
      className="field min-w-0 flex-1"
    />
  );
}
