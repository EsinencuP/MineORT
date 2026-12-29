"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/** The map has the same panel, narrow, and fills the rest of the window in its own colours. */
const MAP = /^\/map\/?$/;

/** The own pages of the Mini App: Telegram draws the header, the tabs are in mini-app.tsx. */
const MINI_APP = /^\/(design\/)?tg(\/|$)/;

/** The frame of every page: the navigation, the page, the last line. */
export function Shell({
  footer,
  rail,
  children,
}: {
  footer: ReactNode;
  rail: ReactNode;
  children: ReactNode;
}) {
  const pathname = usePathname();
  if (MINI_APP.test(pathname))
    return (
      <main className="mx-auto min-h-dvh w-full max-w-2xl px-4 pt-4 pb-24">
        {children}
      </main>
    );
  const map = MAP.test(pathname);
  return (
    <div className={map ? "rail-frame map-frame" : "rail-frame"}>
      <div>{rail}</div>
      {map ? (
        <div>
          <main>{children}</main>
        </div>
      ) : (
        <div className="page-frame flex min-h-dvh min-w-0 flex-col pb-20 md:pb-0">
          <main className="flex-1">{children}</main>
          {footer}
        </div>
      )}
    </div>
  );
}
