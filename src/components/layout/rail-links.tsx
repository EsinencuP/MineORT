"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import type { MenuItem, RailGroup } from "@/lib/menu";
import { activeIndex } from "@/lib/nav/active";

const inSight = (link: HTMLAnchorElement | null) =>
  link?.scrollIntoView({ block: "nearest" });

function Icon({ name }: { name?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/map/ui/markers/${name}.png`}
      alt=""
      width={24}
      height={24}
      className="pixelated"
    />
  );
}

function Unread({ count }: { count: number }) {
  return (
    <span className="bg-danger text-on-danger inline-flex min-w-5 justify-center rounded-full px-1 text-[11px] leading-5 font-semibold whitespace-nowrap">
      {count > 99 ? "99+" : count}
      <span className="sr-only"> непрочитанных уведомлений</span>
    </span>
  );
}

/** How many notifications wait, asked again on every page: the panel itself is drawn only once. */
function useUnread(on: boolean) {
  const [count, setCount] = useState(0);
  const pathname = usePathname();
  useEffect(() => {
    if (!on) return;
    let live = true;
    fetch("/api/notifications/unread")
      .then((r) => (r.ok ? r.json() : null))
      .then((body) => live && body && setCount(body.unread))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [on, pathname]);
  return count;
}

type Props = {
  groups: RailGroup[];
  /** The pages of the cabinet; undefined for a guest. */
  cabinet?: RailGroup;
  /** Notifications are switched on and the visitor is signed in. */
  bell: boolean;
};

function useCurrent(groups: RailGroup[]) {
  const all = groups.flatMap((group) => group.items);
  return all[activeIndex(all, usePathname(), useSearchParams())];
}

const isInbox = (item: MenuItem) => item.href === "/dashboard/notifications";

function filterGroups(groups: RailGroup[], search: string) {
  const query = search.trim().toLocaleLowerCase("ru");
  if (!query) return groups;
  return groups.flatMap((group) => {
    const items = group.items.filter(({ label }) =>
      label.toLocaleLowerCase("ru").includes(query),
    );
    return items.length ? [{ ...group, items }] : [];
  });
}

/** The panel on the left. The pages of the cabinet are unfolded while the visitor is in it. */
function Panel({ groups, cabinet, bell }: Props) {
  const inCabinet = usePathname().startsWith("/dashboard");
  const [search, setSearch] = useState("");
  const unread = useUnread(bell);
  const shown =
    cabinet && (inCabinet || search.trim()) ? [...groups, cabinet] : groups;
  const results = filterGroups(shown, search);
  const current = useCurrent(shown);
  const waiting =
    cabinet && !inCabinet && !search.trim() && unread > 0
      ? cabinet.items.filter(isInbox)
      : undefined;
  return (
    <>
      <input
        type="search"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        aria-label="Поиск разделов"
        placeholder="Поиск разделов"
        className="bg-surface border-line rounded-btn wide:block mb-2 hidden min-h-10 w-full border px-3 text-sm"
      />
      {!results.length && (
        <p className="text-ink-muted px-3 py-2 text-sm" role="status">
          Разделы не найдены
        </p>
      )}
      {[
        ...results,
        ...(waiting?.length ? [{ label: "Новое", items: waiting }] : []),
      ].map((group) => (
        <ul
          key={group.label}
          aria-label={group.label}
          className="border-line not-first:mt-2 not-first:border-t not-first:pt-2"
        >
          {group.items.map((item) => (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={item === current ? "page" : undefined}
                ref={item === current && !search ? inSight : undefined}
                className="hover:bg-well aria-[current=page]:bg-brand-50 wide:min-h-10 wide:flex-row wide:justify-start wide:gap-3 wide:px-3 wide:text-base relative flex min-h-13 flex-col items-center justify-center gap-0.5 rounded-xl text-[10.5px] font-semibold [@media(max-height:820px)]:min-h-11.5"
              >
                <Icon name={item.icon} />
                {item.label}
                {isInbox(item) && unread > 0 && (
                  <span className="wide:static wide:ml-auto absolute top-0.5 right-2">
                    <Unread count={unread} />
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      ))}
    </>
  );
}

export function RailLinks(props: Props) {
  return (
    <nav
      aria-label="Главное меню"
      className="rail-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain"
    >
      <Suspense>
        <Panel {...props} />
      </Suspense>
    </nav>
  );
}

const DOCK =
  "text-ink-muted aria-[current=page]:text-ink aria-[current=page]:border-brand-600 relative flex min-h-15 w-full flex-col items-center justify-center gap-1 border-t-[3px] border-transparent text-[11px] font-semibold";

/** The bar at the bottom of a phone: four pages and "Ещё", a sheet with every page. */
function Dock({
  groups,
  cabinet,
  bell,
  account,
}: Props & { account: ReactNode }) {
  const sheet = useRef<HTMLDialogElement>(null);
  const [search, setSearch] = useState("");
  const unread = useUnread(bell);
  const all = cabinet ? [...groups, cabinet] : groups;
  const current = useCurrent(all);
  const results = filterGroups(all, search);
  const items = groups.flatMap((group) => group.items);
  const dock = items.filter((item) => item.dock);
  return (
    <>
      <ul className="grid auto-cols-fr grid-flow-col">
        {dock.map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={item === current ? "page" : undefined}
              className={DOCK}
            >
              <Icon name={item.icon} />
              {item.label}
            </Link>
          </li>
        ))}
        <li>
          <button
            type="button"
            aria-haspopup="dialog"
            aria-current={
              current && !dock.includes(current) ? "true" : undefined
            }
            onClick={() => sheet.current?.showModal()}
            className={`${DOCK} aria-[current=true]:text-ink aria-[current=true]:border-brand-600`}
          >
            <Icon name="chest" />
            Ещё
            {unread > 0 && (
              <span className="absolute top-1 left-1/2 ml-2">
                <Unread count={unread} />
              </span>
            )}
          </button>
        </li>
      </ul>
      <dialog
        ref={sheet}
        aria-label="Все разделы"
        onClose={() => setSearch("")}
        // a tap beside the sheet or on any link closes it
        onClick={(e) => {
          const at = e.target as Element;
          if (at === e.currentTarget || at.closest("a"))
            e.currentTarget.close();
        }}
        className="bg-paper text-ink border-line mx-0 mt-auto mb-0 max-h-[85dvh] w-full max-w-none overflow-y-auto overscroll-contain rounded-t-2xl border-t p-0 backdrop:bg-black/60"
      >
        <div className="px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div className="flex items-center justify-between gap-3">
            {account}
            <button
              type="button"
              onClick={() => sheet.current?.close()}
              className="border-line rounded-btn min-h-11 border px-4 text-sm font-semibold"
            >
              Закрыть
            </button>
          </div>
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            aria-label="Поиск разделов"
            placeholder="Поиск разделов"
            className="bg-surface border-line rounded-btn mt-2 min-h-10 w-full border px-3 text-sm"
          />
          {!results.length && (
            <p className="text-ink-muted py-3 text-sm" role="status">
              Разделы не найдены
            </p>
          )}
          {results.map((group) => (
            <ul
              key={group.label}
              aria-label={group.label}
              className="border-line mt-2 grid grid-cols-3 gap-1 border-t pt-2"
            >
              {group.items.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={item === current ? "page" : undefined}
                    className="aria-[current=page]:bg-brand-50 relative flex min-h-15 flex-col items-center justify-center gap-1 rounded-xl text-xs font-semibold"
                  >
                    <Icon name={item.icon} />
                    {item.label}
                    {isInbox(item) && unread > 0 && (
                      <span className="absolute top-1 left-1/2 ml-3">
                        <Unread count={unread} />
                      </span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          ))}
        </div>
      </dialog>
    </>
  );
}

export function RailDock(props: Props & { account: ReactNode }) {
  return (
    <nav
      aria-label="Главное меню"
      className="site-chrome border-line bg-surface fixed inset-x-0 bottom-0 z-20 border-t pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <Suspense>
        <Dock {...props} />
      </Suspense>
    </nav>
  );
}
