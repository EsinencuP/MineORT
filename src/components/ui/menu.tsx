"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Icon, type IconName } from "./icon";

const ITEM =
  "hover:bg-well flex min-h-11 w-full items-center gap-3 rounded-btn px-3 text-left text-base";

export type MenuEntry = {
  label: string;
  icon: IconName;
  danger?: boolean;
} & (
  | { href: string; external?: boolean }
  /** A form with one button: the entry sends it at once. */
  | { action: (data: FormData) => void | Promise<void>; fields: Fields }
  /** Opens a window with this form. */
  | { dialog: ReactNode }
);
type Fields = Record<string, string>;

/** Hidden fields of a form that has nothing to fill in. */
function Hidden({ fields }: { fields: Fields }) {
  return Object.entries(fields).map(([name, value]) => (
    <input key={name} type="hidden" name={name} value={value} />
  ));
}

/** A window over the page: closes on Escape, on the cross and on a tap beside it. */
export function Dialog({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    dialog
      ?.querySelector<HTMLElement>("form :is(input, textarea, select, button)")
      ?.focus();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onClose={onClose}
      // the answer comes as a message on the page; a form that is held back keeps the window
      onSubmit={(e) => {
        const dialog = e.currentTarget;
        if (!e.defaultPrevented) setTimeout(() => dialog.close());
      }}
      // pressed beside the window, not dragged out of a field
      onPointerDown={(e) =>
        e.target === e.currentTarget && e.currentTarget.close()
      }
      className="bg-surface text-ink border-line rounded-card m-auto max-h-[85dvh] w-[min(30rem,calc(100vw-2rem))] overflow-y-auto overscroll-contain border p-0 backdrop:bg-black/60 max-sm:mb-4"
    >
      <div className="p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 id={id} className="text-lg">
            {title}
          </h2>
          <button
            type="button"
            aria-label="Закрыть"
            onClick={() => ref.current?.close()}
            className="hover:bg-well rounded-btn -mr-2 inline-flex size-11 items-center justify-center"
          >
            <Icon name="close" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

/** Everything that is done rarely with one thing: behind three dots, with a word at every action. */
export function Menu({
  label,
  entries,
  className = "",
}: {
  /** What the button does, for a screen reader: "Действия с записью". */
  label: string;
  entries: MenuEntry[];
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [window_, setWindow] = useState<MenuEntry | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      root.current?.querySelector("button")?.focus();
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", key);
    };
  }, [open]);

  if (!entries.length) return null;
  return (
    <div ref={root} className={`relative ${className}`}>
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
        className="text-ink-muted hover:bg-well hover:text-ink rounded-btn inline-flex size-11 items-center justify-center"
      >
        <Icon name="more" />
      </button>
      {open && (
        <ul
          id={id}
          className="bg-surface border-line rounded-card absolute top-full right-0 z-10 mt-1 w-max max-w-[80vw] min-w-52 border p-1.5 shadow-lg"
        >
          {entries.map((entry) => {
            const inside = (
              <>
                <Icon name={entry.icon} />
                {entry.label}
              </>
            );
            const look = `${ITEM} ${entry.danger ? "text-danger" : ""}`;
            return (
              <li key={entry.label}>
                {"href" in entry ? (
                  entry.external ? (
                    <a
                      href={entry.href}
                      target="_blank"
                      rel="noreferrer"
                      onClick={() => setOpen(false)}
                      className={look}
                    >
                      {inside}
                    </a>
                  ) : (
                    <Link href={entry.href} className={look}>
                      {inside}
                    </Link>
                  )
                ) : "dialog" in entry ? (
                  <button
                    type="button"
                    aria-haspopup="dialog"
                    onClick={() => {
                      setOpen(false);
                      setWindow(entry);
                    }}
                    className={look}
                  >
                    {inside}
                  </button>
                ) : (
                  <form action={entry.action}>
                    <Hidden fields={entry.fields} />
                    <button className={look}>{inside}</button>
                  </form>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {window_ && "dialog" in window_ && (
        <Dialog
          title={window_.label}
          onClose={() => {
            setWindow(null);
            root.current?.querySelector("button")?.focus();
          }}
        >
          {window_.dialog}
        </Dialog>
      )}
    </div>
  );
}

/** A button that opens a window with a form. */
export function DialogButton({
  label,
  title = label,
  icon,
  className,
  children,
}: {
  label: string;
  title?: string;
  icon?: IconName;
  className?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className={className}
      >
        {icon && <Icon name={icon} />}
        {label}
      </button>
      {open && (
        <Dialog title={title} onClose={() => setOpen(false)}>
          {children}
        </Dialog>
      )}
    </>
  );
}
