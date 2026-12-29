"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

// The sections of the platform have the side panel (approved design A); the home page, the guide and
// the login keep the page card over the sky.
const PLATFORM =
  /^\/(social|players|guilds|dashboard|wiki|map\/collections|design\/(dashboard|platform))(\/|$)/;

/** The map has the same panel, narrow, and fills the rest of the window in its own colours. */
const MAP = /^\/map\/?$/;

/** The own pages of the Mini App: Telegram draws the header, the tabs are in mini-app.tsx. */
const MINI_APP = /^\/(design\/)?tg(\/|$)/;

export function Shell({
  decor,
  header,
  footer,
  rail,
  children,
}: {
  decor: ReactNode;
  header: ReactNode;
  footer: ReactNode;
  rail: ReactNode;
  children: ReactNode;
}) {
  const pathname = usePathname();
  if (MINI_APP.test(pathname))
    return (
      <div className="platform bg-paper text-ink min-h-dvh">
        <main className="mx-auto w-full max-w-2xl px-4 pt-4 pb-24">
          {children}
        </main>
      </div>
    );
  const map = MAP.test(pathname);
  if (map || PLATFORM.test(pathname))
    return (
      <div className={map ? "rail-frame map-frame" : "rail-frame"}>
        <div className="platform bg-paper text-ink">{rail}</div>
        <div
          className={
            map
              ? undefined
              : "platform bg-paper text-ink min-h-dvh min-w-0 pb-20 md:pb-0"
          }
        >
          <main>{children}</main>
          {!map && footer}
        </div>
      </div>
    );
  return (
    <>
      {decor}
      <div className="relative mx-auto w-full max-w-[1180px] px-2 py-3 sm:px-6 sm:py-8">
        <div className="page-card">
          {header}
          <main>{children}</main>
          {footer}
        </div>
      </div>
    </>
  );
}
