// One look for every row of tabs: parts of a page (tabs.tsx) and pages of a section (tab-links.tsx).
// The open one is the darkest thing in the row, green is left to the actions.
export const TAB_ROW =
  "-m-1 flex gap-2 overflow-x-auto p-1 [scrollbar-width:none]";
export const TAB =
  "border-line bg-surface text-ink-muted hover:border-edge aria-selected:border-ink aria-selected:bg-ink aria-selected:text-paper aria-[current=page]:border-ink aria-[current=page]:bg-ink aria-[current=page]:text-paper inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-4 font-semibold whitespace-nowrap sm:min-h-10";
