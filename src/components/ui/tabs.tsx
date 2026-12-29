"use client";

import { usePathname, useSearchParams } from "next/navigation";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { TAB, TAB_ROW } from "./tab-styles";

export type Tab = {
  id: string;
  label: string;
  /** How many things are inside; nothing is shown for zero. */
  count?: number;
  content: ReactNode;
};

/**
 * Parts of one page side by side instead of one under another. The page comes from the server whole,
 * so a tab opens at once; the address remembers it (?tab=…), and an address with #anchor opens the
 * tab the anchor is in.
 */
export function Tabs({ label, tabs }: { label: string; tabs: Tab[] }) {
  const pathname = usePathname();
  const params = useSearchParams();
  const root = useRef<HTMLDivElement>(null);
  const base = useId();
  const asked = params.get("tab");
  const active = tabs.find((tab) => tab.id === asked) ?? tabs[0];

  const open = useCallback(
    (id: string, hash = "") => {
      const next = new URLSearchParams(window.location.search);
      // the answer to the last action belongs to the tab it was made in
      next.delete("ok");
      next.delete("error");
      if (id === tabs[0].id) next.delete("tab");
      else next.set("tab", id);
      const query = next.toString();
      window.history.replaceState(
        null,
        "",
        `${pathname}${query ? `?${query}` : ""}${hash}`,
      );
    },
    [pathname, tabs],
  );

  useEffect(() => {
    const reveal = () => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      const target = id && document.getElementById(id);
      if (!target || !root.current?.contains(target)) return;
      const panel = target.closest<HTMLElement>("[data-tab]");
      if (panel?.hidden) open(panel.dataset.tab!, window.location.hash);
      requestAnimationFrame(() => target.scrollIntoView());
    };
    reveal();
    window.addEventListener("hashchange", reveal);
    return () => window.removeEventListener("hashchange", reveal);
  }, [open]);

  const onKeyDown = (e: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const at = tabs.indexOf(active);
    const next = tabs[(at + step + tabs.length) % tabs.length];
    open(next.id);
    document.getElementById(`${base}-${next.id}`)?.focus();
  };

  // a form sent from a tab comes back to the same tab
  const keepTab = (e: FormEvent<HTMLDivElement>) => {
    const field = (e.target as HTMLFormElement).elements.namedItem("return_to");
    if (!(field instanceof HTMLInputElement) || active === tabs[0]) return;
    const url = new URL(field.value, window.location.origin);
    if (url.pathname !== pathname) return;
    url.searchParams.set("tab", active.id);
    field.value = url.pathname + url.search + url.hash;
  };

  if (tabs.length === 1) return <>{active.content}</>;
  return (
    <div ref={root}>
      <div
        role="tablist"
        aria-label={label}
        className={TAB_ROW}
        onKeyDown={onKeyDown}
      >
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`${base}-${tab.id}`}
            aria-selected={tab === active}
            aria-controls={`${base}-${tab.id}-panel`}
            tabIndex={tab === active ? 0 : -1}
            onClick={() => open(tab.id)}
            className={TAB}
          >
            {tab.label}
            {!!tab.count && (
              <span className="text-ink-muted font-normal tabular-nums">
                {tab.count}
              </span>
            )}
          </button>
        ))}
      </div>
      {tabs.map((tab) => (
        <div
          key={tab.id}
          role="tabpanel"
          id={`${base}-${tab.id}-panel`}
          aria-labelledby={`${base}-${tab.id}`}
          data-tab={tab.id}
          hidden={tab !== active}
          onSubmitCapture={keepTab}
          className="pt-5"
        >
          {tab.content}
        </div>
      ))}
    </div>
  );
}
