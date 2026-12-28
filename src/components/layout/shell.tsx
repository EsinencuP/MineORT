"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

// The sections of the platform have the side panel (approved design A); the home page, the guide,
// the login and the map keep the page card over the sky.
const PLATFORM =
  /^\/(social|players|guilds|dashboard|wiki|map\/collections|design\/(dashboard|platform))(\/|$)/;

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
  if (PLATFORM.test(usePathname()))
    return (
      <div className="platform bg-paper text-ink min-h-dvh md:grid md:grid-cols-[84px_minmax(0,1fr)] xl:grid-cols-[216px_minmax(0,1fr)]">
        {rail}
        <div className="min-w-0 pb-20 md:pb-0">
          <main>{children}</main>
          {footer}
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
