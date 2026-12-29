"use client";

import { useState } from "react";
import { buttonClass } from "@/components/ui/button-styles";
import { Icon } from "@/components/ui/icon";

/** Copies text to the clipboard and says so for two seconds. */
export function CopyButton({
  text,
  label = "Копировать",
  className = "",
}: {
  text: string;
  label?: string;
  className?: string;
}) {
  const [done, setDone] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setDone(true);
      setTimeout(() => setDone(false), 2000);
    } catch {
      /* clipboard blocked: the text stays visible and selectable */
    }
  };

  return (
    <button
      type="button"
      onClick={copy}
      className={buttonClass("secondary", className)}
    >
      <Icon name={done ? "check" : "copy"} />
      <span aria-live="polite">{done ? "Скопировано" : label}</span>
    </button>
  );
}
