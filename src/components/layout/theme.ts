import { useSyncExternalStore } from "react";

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

/** The theme and the switch to the other one; <html data-theme> is the single source of truth. */
export function useTheme(): [Theme, () => void] {
  const theme = useSyncExternalStore<Theme>(subscribe, read, () => "dark");
  return [
    theme,
    () => {
      const next: Theme = theme === "dark" ? "light" : "dark";
      document.documentElement.dataset.theme = next;
      try {
        localStorage.setItem("mo-theme", next);
      } catch {
        /* storage blocked: the choice just lasts for this page */
      }
    },
  ];
}
