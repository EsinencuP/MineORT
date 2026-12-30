"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useId, useRef, useState, type RefObject } from "react";
import { ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { TabLinks } from "@/components/ui/tab-links";
import { INBOX, pagesOf, type MenuBlock, type MenuItem } from "@/lib/menu";
import { activeIndex } from "@/lib/nav/active";
import { returnHere } from "@/lib/nav/back";
import { AccountMenu, type Account } from "./account-menu";
import { ThemeToggle } from "./theme-toggle";

export type NavigationProps = {
  blocks: MenuBlock[];
  /** The own pages of the player. */
  own: MenuItem[];
  /** Null for a guest; undefined when the site could not find out who this is. */
  account: Account | null | undefined;
  /** Players in the game now, "6 из 20". */
  online: string | null;
  /** Notifications are switched on and the visitor is signed in. */
  bell: boolean;
};

/** The public page of the server has its menu on top; its drafts too. */
const PUBLIC = /^\/(design\/home\/(guest|empty))?$/;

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

function Bell({ unread }: { unread: number }) {
  return (
    <Link
      href={INBOX}
      title="Уведомления"
      className="hover:bg-well rounded-btn relative inline-flex size-11 shrink-0 items-center justify-center"
    >
      <Icon name="bell" size={24} />
      <span className="sr-only">Уведомления</span>
      {unread > 0 && (
        <span className="bg-danger text-on-danger absolute -top-0.5 -right-0.5 inline-flex min-w-5 justify-center rounded-full px-1 text-[13px] leading-5 font-semibold whitespace-nowrap">
          {unread > 99 ? "99+" : unread}
          <span className="sr-only"> непрочитанных уведомлений</span>
        </span>
      )}
    </Link>
  );
}

function Logo({ className = "" }: { className?: string }) {
  return (
    <Link
      href="/"
      aria-label="MineOrt V: на главную"
      className={`flex min-h-11 items-center gap-2.5 ${className}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/logo-160.webp" alt="" width={36} height={36} />
      <span className="rail-name font-display text-xl leading-none whitespace-nowrap">
        MineOrt<span className="text-accent"> V</span>
      </span>
    </Link>
  );
}

/** The pages that match the words typed into the search, from every block. */
function matches(pages: MenuItem[], search: string) {
  const query = search.trim().toLocaleLowerCase("ru");
  return pages.filter((page) =>
    `${page.label} ${page.words ?? ""}`
      .toLocaleLowerCase("ru")
      .split(" ")
      .some((word) => word.startsWith(query)),
  );
}

/** What was typed may be a nickname. */
const NICK = /^\w{3,16}$/;

function Search({
  value,
  onChange,
  className = "",
}: {
  value: string;
  onChange: (value: string) => void;
  className?: string;
}) {
  return (
    <label className={`relative block ${className}`}>
      <span className="sr-only">Поиск раздела или игрока</span>
      <Icon
        name="search"
        className="text-ink-muted pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2"
      />
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Раздел или ник"
        className="bg-well text-ink placeholder:text-ink-muted min-h-11 w-full rounded-full border border-transparent pr-3 pl-11 placeholder:opacity-100"
      />
    </label>
  );
}

const NOTHING = (
  <p className="text-ink-muted px-3 py-2" role="status">
    Такого раздела нет
  </p>
);

const inSight = (link: HTMLAnchorElement | null) =>
  link?.scrollIntoView({ block: "nearest" });

const PAGE =
  "hover:bg-well text-ink-muted hover:text-ink aria-[current=page]:bg-brand-50 aria-[current=page]:text-ink rounded-btn flex min-h-9 items-center justify-center gap-2.5 text-[13px] font-medium aria-[current=page]:font-semibold wide:min-h-10 wide:justify-start wide:px-2.5 wide:text-[15px]";

/** One block of the panel: a page, or a branch with its pages. */
function Block({ block, current }: { block: MenuBlock; current?: MenuItem }) {
  const id = useId();
  const pages = block.children;
  const here = !!current && (pages ?? [block]).includes(current);
  const [unfolded, setUnfolded] = useState(!!block.unfolded);
  const open = !!pages && (here || unfolded);
  const alone = !pages && here;
  return (
    <li>
      <div
        className={`hover:bg-well rounded-btn relative flex items-stretch ${
          alone ? "bg-brand-50" : open && here ? "wide:bg-well" : ""
        }`}
      >
        <Link
          href={block.href}
          aria-current={alone ? "page" : undefined}
          className="wide:min-h-11 wide:flex-row wide:justify-start wide:gap-3 wide:pr-2 wide:pl-6 wide:text-base flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-[13px] font-semibold"
        >
          <Icon
            name={block.icon}
            size={24}
            className={here ? "text-brand-700" : "text-ink-muted"}
          />
          {block.label}
        </Link>
        {pages && (
          <button
            type="button"
            aria-expanded={open}
            aria-controls={id}
            disabled={here}
            onClick={() => setUnfolded(!unfolded)}
            className="text-ink-muted hover:text-ink wide:flex absolute inset-y-0 left-0 hidden w-6 items-center justify-center"
          >
            <span className="sr-only">Разделы: {block.label}</span>
            <Icon
              name="chevron-down"
              size={14}
              className={open ? "" : "-rotate-90"}
            />
          </button>
        )}
      </div>
      {open && (
        <ul id={id} className={`rail-tree ${here ? "" : "wide:block hidden"}`}>
          {pages.map((page) => (
            <li key={page.href}>
              <Link
                href={page.href}
                aria-current={page === current ? "page" : undefined}
                ref={page === current ? inSight : undefined}
                className={PAGE}
              >
                <Icon
                  name={page.icon}
                  className="text-brand-700 wide:block hidden"
                />
                {page.label}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

function Panel({
  blocks,
  own,
  account,
  online,
  bell,
  current,
  unread,
  login,
}: NavigationProps & { current?: MenuItem; unread: number; login: string }) {
  const [search, setSearch] = useState("");
  const players = blocks.find((block) => block.href === "/players");
  const found = search.trim()
    ? matches([...pagesOf(blocks), ...own], search)
    : null;
  return (
    <aside className="site-chrome bg-surface border-line wide:px-3 sticky top-0 z-[61] hidden h-dvh flex-col gap-3 border-r px-1.5 py-3 md:flex">
      <Logo className="wide:justify-start wide:px-2 justify-center" />
      <Search
        value={search}
        onChange={setSearch}
        className="wide:block hidden"
      />
      <nav
        aria-label="Главное меню"
        className="rail-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain"
      >
        {found ? (
          <ul>
            {found.map((page) => (
              <li key={page.href}>
                <Link
                  href={page.href}
                  onClick={() => setSearch("")}
                  className="hover:bg-well rounded-btn flex min-h-11 items-center gap-3 px-2.5 font-semibold"
                >
                  <Icon name={page.icon} size={24} className="text-ink-muted" />
                  {page.label}
                </Link>
              </li>
            ))}
            {players && NICK.test(search.trim()) && (
              <li>
                <Link
                  href={`${players.href}?q=${search.trim()}`}
                  onClick={() => setSearch("")}
                  className="hover:bg-well rounded-btn flex min-h-11 items-center gap-3 px-2.5 font-semibold"
                >
                  <Icon name="search" size={24} className="text-ink-muted" />
                  <span className="truncate">Игрок {search.trim()}</span>
                </Link>
              </li>
            )}
            {!found.length && !NICK.test(search.trim()) && <li>{NOTHING}</li>}
          </ul>
        ) : (
          <ul className="flex flex-col gap-1">
            {blocks.map((block) => (
              <Block key={block.label} block={block} current={current} />
            ))}
          </ul>
        )}
      </nav>
      {online && (
        <p
          className="text-ink-muted wide:block hidden px-2.5 text-sm"
          title="Сейчас на сервере"
        >
          <span
            aria-hidden="true"
            className="bg-brand-500 mr-2 inline-block size-2 rounded-full"
          />
          В игре {online}
        </p>
      )}
      <div className="border-line wide:flex-row flex flex-col items-center gap-1 border-t pt-2">
        {account ? (
          <>
            {bell && (
              <span className="wide:order-last">
                <Bell unread={unread} />
              </span>
            )}
            <AccountMenu account={account} pages={own} current={current} up />
          </>
        ) : (
          <>
            {account === null && (
              <ButtonLink
                href={login}
                className="wide:order-none wide:flex-1 order-last w-full"
              >
                Войти
              </ButtonLink>
            )}
            <ThemeToggle />
          </>
        )}
      </div>
    </aside>
  );
}

/** The public page has no side panel: the same sections stand over the picture. */
function PublicBar({ blocks, login }: { blocks: MenuBlock[]; login: string }) {
  return (
    <header className="site-chrome public-bar border-line bg-paper sticky top-0 z-20 hidden border-b md:block">
      <div className="mx-auto flex min-h-16 max-w-6xl items-center gap-2 px-4 sm:px-8">
        <Logo />
        <nav
          aria-label="Главное меню"
          className="flex min-w-0 flex-1 justify-center"
        >
          <ul className="flex">
            {blocks
              .filter((block) => block.href !== "/")
              .map((block) => (
                <li key={block.label}>
                  <Link
                    href={block.href}
                    className="hover:bg-well inline-flex min-h-11 items-center rounded-full px-3 font-semibold lg:px-4"
                  >
                    {block.label}
                  </Link>
                </li>
              ))}
          </ul>
        </nav>
        <ThemeToggle />
        <ButtonLink href={login} variant="secondary">
          Войти
        </ButtonLink>
      </div>
    </header>
  );
}

const DOCK =
  "text-ink-muted aria-[current=page]:text-ink aria-[current=true]:text-ink aria-[current=page]:border-brand-600 aria-[current=true]:border-brand-600 relative flex min-h-15 w-full flex-col items-center justify-center gap-0.5 border-t-[3px] border-transparent text-[13px] font-semibold";

/** The bar at the bottom of a phone: four pages and "Ещё", a sheet with every page. */
function Dock({
  blocks,
  current,
  sheet,
}: {
  blocks: MenuBlock[];
  current?: MenuItem;
  sheet: RefObject<HTMLDialogElement | null>;
}) {
  const docked = blocks.flatMap((block) =>
    pagesOf([block])
      .filter((page) => page.dock)
      .map((page) => ({ page, here: pagesOf([block]).includes(current!) })),
  );
  return (
    <nav
      aria-label="Главное меню"
      className="site-chrome border-line bg-surface fixed inset-x-0 bottom-0 z-20 border-t pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className="grid auto-cols-fr grid-flow-col">
        {docked.map(({ page, here }) => (
          <li key={page.href}>
            <Link
              href={page.href}
              // another page of the block is open: the place is right, the page is not
              aria-current={
                page === current ? "page" : here ? "true" : undefined
              }
              className={DOCK}
            >
              <Icon name={page.icon} size={24} />
              {page.dock}
            </Link>
          </li>
        ))}
        <li>
          <button
            type="button"
            aria-haspopup="dialog"
            aria-current={
              pagesOf(blocks).includes(current!) &&
              !docked.some(({ here }) => here)
                ? "true"
                : undefined
            }
            onClick={() => sheet.current?.showModal()}
            className={DOCK}
          >
            <Icon name="menu" size={24} />
            Ещё
          </button>
        </li>
      </ul>
    </nav>
  );
}

/** Every page of the site on a phone. */
function Sheet({
  blocks,
  account,
  current,
  sheet,
  login,
}: Pick<NavigationProps, "blocks" | "account"> & {
  current?: MenuItem;
  login: string;
  sheet: RefObject<HTMLDialogElement | null>;
}) {
  return (
    <dialog
      ref={sheet}
      aria-label="Все разделы"
      // a tap beside the sheet or on any link closes it
      onClick={(e) => {
        const at = e.target as Element;
        if (at === e.currentTarget || at.closest("a")) e.currentTarget.close();
      }}
      className="bg-surface text-ink border-line mx-0 mt-auto mb-0 max-h-[90dvh] w-full max-w-none overflow-y-auto overscroll-contain rounded-t-[1.25rem] border-t p-0 backdrop:bg-black/60"
    >
      <div className="px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="flex items-center gap-1">
          <h2 className="flex-1 px-1">Все разделы</h2>
          <ThemeToggle />
          <button
            type="button"
            aria-label="Закрыть"
            onClick={() => sheet.current?.close()}
            className="hover:bg-well rounded-btn inline-flex size-11 items-center justify-center"
          >
            <Icon name="close" size={24} />
          </button>
        </div>
        <ul className="mt-2 grid grid-cols-2 gap-2">
          {pagesOf(blocks).map((page) => (
            <li key={page.href}>
              <Link
                href={page.href}
                aria-current={page === current ? "page" : undefined}
                className="bg-well aria-[current=page]:bg-brand-50 aria-[current=page]:outline-brand-600 rounded-btn flex min-h-12 items-center gap-2.5 px-3 text-[15px] font-semibold aria-[current=page]:outline-2"
              >
                <Icon name={page.icon} className="text-brand-700" />
                {page.label}
              </Link>
            </li>
          ))}
        </ul>
        {account === null && (
          <ButtonLink href={login} className="mt-4 w-full">
            Войти через Telegram
          </ButtonLink>
        )}
      </div>
    </dialog>
  );
}

/**
 * The only navigation of the site, the same on every page: a panel on the left (narrow on a tablet
 * and beside the map), and on a phone a bar at the bottom with the pages of the block on top. The
 * public page has the sections in a line over its picture instead of the panel.
 */
export function Navigation(props: NavigationProps) {
  const { blocks, own, account, bell } = props;
  const sheet = useRef<HTMLDialogElement>(null);
  const pathname = usePathname();
  const params = useSearchParams();
  const unread = useUnread(bell);
  const pages = [...pagesOf(blocks), ...own];
  const current: MenuItem | undefined =
    pages[activeIndex(pages, pathname, params)];
  // the sign-in leads back to where it was pressed
  const login = /^\/(login)?$/.test(pathname)
    ? "/login"
    : `/login?return_to=${encodeURIComponent(returnHere(pathname, params))}`;
  const siblings = blocks.find((b) => current && b.children?.includes(current));
  return (
    <>
      <header className="site-chrome phone-header bg-surface relative z-[25] md:hidden">
        <div className="flex min-h-14 items-center justify-between px-4">
          <Logo />
          <div className="flex items-center gap-1">
            {bell && <Bell unread={unread} />}
            {account ? (
              <AccountMenu account={account} pages={own} current={current} />
            ) : (
              <Link
                href={login}
                className="text-brand-700 flex min-h-11 items-center px-2 font-semibold"
              >
                Войти
              </Link>
            )}
          </div>
        </div>
        {siblings?.children ? (
          <TabLinks
            label={siblings.label}
            items={siblings.children.map((page) => ({
              href: page.href,
              label: page.label,
              current: page === current,
            }))}
            className="m-0! px-4! pb-2.5!"
          />
        ) : (
          <div className="border-line border-b" />
        )}
      </header>
      {account === null && PUBLIC.test(pathname) ? (
        <PublicBar blocks={blocks} login={login} />
      ) : (
        <Panel {...props} current={current} unread={unread} login={login} />
      )}
      <Dock blocks={blocks} current={current} sheet={sheet} />
      <Sheet
        blocks={blocks}
        account={account}
        current={current}
        sheet={sheet}
        login={login}
      />
    </>
  );
}
