"use client";

import { useSyncExternalStore } from "react";
import { Icon } from "@/components/ui/icon";

type Theme = "dark" | "light";

const read = (): Theme =>
  document.documentElement.dataset.theme === "light" ? "light" : "dark";
const subscribe = (cb: () => void) => {
  const mo = new MutationObserver(cb);
  mo.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });
  return () => mo.disconnect();
};

export function ThemeToggle() {
  // The <html data-theme> attribute is the single source of truth.
  const theme = useSyncExternalStore<Theme>(subscribe, read, () => "dark");

  const flip = () => {
    const next: Theme = theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("mo-theme", next);
    } catch {
      /* storage blocked: the choice just lasts for this page */
    }
  };

  return (
    <button
      type="button"
      onClick={flip}
      aria-label={
        theme === "dark" ? "Включить светлую тему" : "Включить тёмную тему"
      }
      title={theme === "dark" ? "Светлая тема" : "Тёмная тема"}
      className="hover:bg-well rounded-btn inline-flex size-11 items-center justify-center"
    >
      <Icon name={theme === "dark" ? "sun" : "moon"} size={24} />
    </button>
  );
}
