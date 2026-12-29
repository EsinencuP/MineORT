"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { Suspense, useState } from "react";
import { MiniDock } from "./dock";
import { useInTelegram } from "./telegram";

// only Telegram needs it, an ordinary visitor does not load this code
const Bridge = dynamic(() => import("./bridge"), { ssr: false });

/** Stands in the root layout: turns the pages of the site into the Mini App inside Telegram. */
export function MiniApp() {
  const inside = useInTelegram();
  const pathname = usePathname();
  const [unread, setUnread] = useState(0);
  const own = /^\/tg(\/|$)/.test(pathname);
  return (
    <>
      {inside && (
        <Suspense>
          <Bridge onUnread={setUnread} />
        </Suspense>
      )}
      {(inside || own) && pathname !== "/map" && <MiniDock unread={unread} />}
    </>
  );
}
