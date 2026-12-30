"use client";

import { Icon } from "@/components/ui/icon";
import { useTheme } from "./theme";

/** The sun or the moon, for those who have no menu of their own. */
export function ThemeToggle() {
  const [theme, flip] = useTheme();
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

/** The same as a line of the account menu, with a switch at its end. */
export function ThemeSwitch({ className = "" }: { className?: string }) {
  const [theme, flip] = useTheme();
  const dark = theme === "dark";
  return (
    <button
      type="button"
      role="switch"
      aria-checked={dark}
      onClick={flip}
      className={className}
    >
      <Icon name="moon" />
      <span className="flex-1 text-left">Тёмная тема</span>
      <span
        aria-hidden="true"
        className={`flex h-6 w-10 items-center rounded-full p-0.5 transition-colors ${dark ? "bg-brand-600" : "bg-edge"}`}
      >
        <span
          className={`size-5 rounded-full bg-white shadow transition-transform ${dark ? "translate-x-4" : ""}`}
        />
      </span>
    </button>
  );
}
