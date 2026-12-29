"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { MinecraftAvatar } from "@/components/portal/minecraft-avatar";
import { ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { TabLinks } from "@/components/ui/tab-links";
import { CABINET, type MenuItem, type VisibleBlock } from "@/lib/menu";
import { activeIndex } from "@/lib/nav/active";
import { ThemeToggle } from "./theme-toggle";

export type NavigationProps = {
  blocks: VisibleBlock[];
  /** Null for a guest; undefined when the site could not find out who this is. */
  account: { nick: string | null } | null | undefined;
  /** Players in the game now, "6 из 20". */
  online: string | null;
  /** Notifications are switched on and the visitor is signed in. */
  bell: boolean;
};

const INBOX = "/dashboard/notifications";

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

function Unread({
  count,
  className = "",
}: {
  count: number;
  className?: string;
}) {
  if (!count) return null;
  return (
    <span
      className={`bg-danger text-on-danger inline-flex min-w-5 justify-center rounded-full px-1 text-[13px] leading-5 font-semibold whitespace-nowrap ${className}`}
    >
      {count > 99 ? "99+" : count}
      <span className="sr-only"> непрочитанных уведомлений</span>
    </span>
  );
}

function Bell({ unread }: { unread: number }) {
  return (
    <Link
      href={INBOX}
      title="Уведомления"
      className="hover:bg-well rounded-btn relative inline-flex size-11 items-center justify-center"
    >
      <Icon name="bell" size={24} />
      <span className="sr-only">Уведомления</span>
      <Unread count={unread} className="absolute -top-0.5 -right-0.5" />
    </Link>
  );
}

function Logo() {
  return (
    <Link
      href="/"
      aria-label="MineOrt V: на главную"
      className="wide:justify-start wide:px-2 flex min-h-11 items-center justify-center gap-2.5"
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
function matches(blocks: VisibleBlock[], search: string) {
  const query = search.trim().toLocaleLowerCase("ru");
  return blocks
    .flatMap((block) => block.children)
    .filter((item) => item.label.toLocaleLowerCase("ru").includes(query));
}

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
      <span className="sr-only">Поиск разделов</span>
      <Icon
        name="search"
        className="text-ink-muted pointer-events-none absolute top-1/2 left-3 -translate-y-1/2"
      />
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Найти раздел"
        className="field min-h-11 w-full pl-10"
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
  "hover:bg-well text-ink-muted hover:text-ink aria-[current=page]:bg-brand-50 aria-[current=page]:text-ink rounded-btn flex min-h-9 items-center justify-center gap-2 text-[13px] font-semibold wide:justify-start wide:pr-2 wide:text-[15px]";

/** One block of the panel: its first page, and the others under it when it is unfolded. */
function Block({
  block,
  current,
  unread,
  face,
}: {
  block: VisibleBlock;
  current?: MenuItem;
  unread: number;
  /** The face and the name of the player, for the cabinet. */
  face?: { nick: string | null };
}) {
  const id = useId();
  const here = !!current && block.children.includes(current);
  const [unfolded, setUnfolded] = useState(false);
  const alone = block.children.length === 1;
  const open = !alone && (here || unfolded);
  return (
    <li className={face ? "mt-auto pt-2" : undefined}>
      <div
        className={`group hover:bg-well rounded-btn relative flex items-stretch ${alone && here ? "bg-brand-50" : ""}`}
      >
        <Link
          href={block.href}
          aria-current={alone && here ? "page" : undefined}
          className="wide:min-h-11 wide:flex-row wide:justify-start wide:gap-3 wide:px-2.5 wide:text-base flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-[13px] font-semibold"
        >
          {face ? (
            <MinecraftAvatar nick={face.nick} size={28} />
          ) : (
            <Icon
              name={block.icon}
              size={24}
              className={here ? "text-brand-700" : "text-ink-muted"}
            />
          )}
          {face?.nick ? (
            <>
              <span
                title={face.nick}
                className="wide:block hidden min-w-0 truncate"
              >
                {face.nick}
              </span>
              <span className="wide:sr-only">{block.label}</span>
            </>
          ) : (
            block.label
          )}
        </Link>
        {!alone && !here && (
          <button
            type="button"
            aria-expanded={open}
            aria-controls={id}
            onClick={() => setUnfolded(!unfolded)}
            className="text-ink-muted hover:text-ink wide:inline-flex hidden w-9 items-center justify-center"
          >
            <span className="sr-only">Разделы: {block.label}</span>
            <Icon name="chevron-down" className={open ? "rotate-180" : ""} />
          </button>
        )}
      </div>
      {open && (
        <ul
          id={id}
          className={`wide:pl-11.5 py-1 ${here ? "" : "wide:block hidden"}`}
        >
          {block.children.map((item) => (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={item === current ? "page" : undefined}
                ref={item === current ? inSight : undefined}
                className={`${PAGE} wide:pl-2.5 wide:-ml-2.5`}
              >
                {item.label}
                {item.href === INBOX && <Unread count={unread} />}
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
  account,
  online,
  bell,
  current,
  unread,
}: NavigationProps & { current?: MenuItem; unread: number }) {
  const [search, setSearch] = useState("");
  const found = search.trim() ? matches(blocks, search) : null;
  return (
    <aside className="site-chrome bg-surface border-line wide:px-3 sticky top-0 hidden h-dvh flex-col gap-3 border-r px-1.5 py-3 md:flex">
      <Logo />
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
            {found.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={() => setSearch("")}
                  className="hover:bg-well rounded-btn flex min-h-11 items-center gap-3 px-2.5 font-semibold"
                >
                  <Icon name={item.icon} size={24} className="text-ink-muted" />
                  {item.label}
                </Link>
              </li>
            ))}
            {!found.length && <li>{NOTHING}</li>}
          </ul>
        ) : (
          <ul className="flex min-h-full flex-col gap-0.5">
            {blocks.map((block) => (
              <Block
                key={block.label}
                block={block}
                current={current}
                unread={unread}
                face={
                  block.children[0].href === CABINET && account
                    ? account
                    : undefined
                }
              />
            ))}
          </ul>
        )}
      </nav>
      <div className="border-line wide:flex-row flex flex-col items-center gap-1 border-t pt-2">
        {online && (
          <p
            className="text-ink-muted wide:block wide:px-2.5 mr-auto hidden text-sm"
            title="Сейчас на сервере"
          >
            <span
              aria-hidden="true"
              className="bg-brand-600 mr-2 inline-block size-2"
            />
            В игре {online}
          </p>
        )}
        <span className="wide:ml-auto wide:flex-row flex flex-col items-center gap-1">
          {bell && <Bell unread={unread} />}
          <ThemeToggle />
        </span>
        {account === null && (
          <ButtonLink
            href="/login"
            className="wide:hidden min-h-11 w-full px-1 text-[13px]"
          >
            Войти
          </ButtonLink>
        )}
      </div>
      {account === null && (
        <ButtonLink href="/login" className="wide:inline-flex hidden w-full">
          Войти
        </ButtonLink>
      )}
    </aside>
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
  blocks: VisibleBlock[];
  current?: MenuItem;
  sheet: RefObject<HTMLDialogElement | null>;
}) {
  const docked = blocks.flatMap((block) =>
    block.children
      .filter((item) => item.dock)
      .map((item) => ({ ...item, block })),
  );
  const block = blocks.find((b) => current && b.children.includes(current));
  const inDock = docked.some((item) => item.block === block);
  return (
    <nav
      aria-label="Главное меню"
      className="site-chrome border-line bg-surface fixed inset-x-0 bottom-0 z-20 border-t pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className="grid auto-cols-fr grid-flow-col">
        {docked.map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              // another page of the block is open: the place is right, the page is not
              aria-current={
                item.href === current?.href
                  ? "page"
                  : item.block === block
                    ? "true"
                    : undefined
              }
              className={DOCK}
            >
              <Icon name={item.icon} size={24} />
              {item.dock}
            </Link>
          </li>
        ))}
        <li>
          <button
            type="button"
            aria-haspopup="dialog"
            aria-current={block && !inDock ? "true" : undefined}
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

/** Every page of the site on a phone, block by block. */
function Sheet({
  blocks,
  account,
  current,
  unread,
  sheet,
}: Pick<NavigationProps, "blocks" | "account"> & {
  current?: MenuItem;
  unread: number;
  sheet: RefObject<HTMLDialogElement | null>;
}) {
  const [search, setSearch] = useState("");
  const link = (item: MenuItem) => (
    <li key={item.href}>
      <Link
        href={item.href}
        aria-current={item === current ? "page" : undefined}
        className="bg-surface border-line aria-[current=page]:border-brand-600 aria-[current=page]:bg-brand-50 rounded-btn flex min-h-11 items-center gap-1.5 border px-3 text-[15px] font-semibold"
      >
        {item.label}
        {item.href === INBOX && <Unread count={unread} />}
      </Link>
    </li>
  );
  return (
    <dialog
      ref={sheet}
      aria-label="Все разделы"
      onClose={() => setSearch("")}
      // a tap beside the sheet or on any link closes it
      onClick={(e) => {
        const at = e.target as Element;
        if (at === e.currentTarget || at.closest("a")) e.currentTarget.close();
      }}
      className="bg-paper text-ink border-line rounded-t-card mx-0 mt-auto mb-0 max-h-[90dvh] w-full max-w-none overflow-y-auto overscroll-contain border-t p-0 backdrop:bg-black/60"
    >
      <div className="px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="flex items-center gap-2">
          {/* first in order, so that opening the sheet does not bring up the keyboard */}
          <button
            type="button"
            aria-label="Закрыть"
            onClick={() => sheet.current?.close()}
            className="hover:bg-well rounded-btn order-last inline-flex size-11 items-center justify-center"
          >
            <Icon name="close" size={24} />
          </button>
          <Search value={search} onChange={setSearch} className="flex-1" />
          <ThemeToggle />
        </div>
        {search.trim() ? (
          <ul className="mt-4 flex flex-wrap gap-2">
            {matches(blocks, search).map(link)}
            {!matches(blocks, search).length && <li>{NOTHING}</li>}
          </ul>
        ) : (
          blocks.map((block) => (
            <section key={block.label} className="mt-4">
              {block.children.length > 1 && (
                <h2 className="mb-2 flex items-center gap-2 text-base">
                  <Icon name={block.icon} className="text-ink-muted" />
                  {block.label}
                </h2>
              )}
              <ul className="flex flex-wrap gap-2">
                {block.children.map(link)}
              </ul>
            </section>
          ))
        )}
        {account === null && (
          <ButtonLink href="/login" className="mt-5 w-full">
            Войти через Telegram
          </ButtonLink>
        )}
      </div>
    </dialog>
  );
}

/**
 * The only navigation of the site, the same on every page: a panel on the left (narrow on a tablet
 * and beside the map), and on a phone a bar at the bottom with the pages of the block on top.
 */
export function Navigation(props: NavigationProps) {
  const { blocks, account, bell } = props;
  const sheet = useRef<HTMLDialogElement>(null);
  const pathname = usePathname();
  const params = useSearchParams();
  const unread = useUnread(bell);
  const pages = blocks.flatMap((block) => block.children);
  const current: MenuItem | undefined =
    pages[activeIndex(pages, pathname, params)];
  const block = blocks.find((b) => current && b.children.includes(current));
  const face: ReactNode = account ? (
    <Link
      href={CABINET}
      className="inline-flex size-11 items-center justify-center"
    >
      <MinecraftAvatar nick={account.nick} size={32} />
      <span className="sr-only">Кабинет</span>
    </Link>
  ) : (
    <Link
      href={account === null ? "/login" : CABINET}
      className="text-brand-700 flex min-h-11 items-center px-2 font-semibold"
    >
      {account === null ? "Войти" : "Кабинет"}
    </Link>
  );
  return (
    <>
      <header className="site-chrome phone-header bg-surface md:hidden">
        <div className="flex min-h-14 items-center justify-between px-4">
          <Logo />
          <div className="flex items-center gap-1">
            {bell && <Bell unread={unread} />}
            {face}
          </div>
        </div>
        {block && block.children.length > 1 ? (
          <TabLinks
            label={block.label}
            items={block.children.map((item) => ({
              href: item.href,
              label: item.label,
              current: item === current,
            }))}
            className="px-1"
          />
        ) : (
          <div className="border-line border-b" />
        )}
      </header>
      <Panel {...props} current={current} unread={unread} />
      <Dock blocks={blocks} current={current} sheet={sheet} />
      <Sheet
        blocks={blocks}
        account={account}
        current={current}
        unread={unread}
        sheet={sheet}
      />
    </>
  );
}
