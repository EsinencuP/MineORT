"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { firstPath, isTab } from "@/lib/miniapp/paths";
import { setSignIn, SIGN_IN_AGAIN, useSignIn, type WebApp } from "./telegram";

const SCRIPT = "https://telegram.org/js/telegram-web-app.js";
const STARTED = "mo-tg-started";

let loading: Promise<WebApp> | undefined;
/** The script of Telegram, once per document. It remembers the launch data after a reload. */
const telegram = () =>
  (loading ??= new Promise<WebApp>((resolve, reject) => {
    const found = () =>
      window.Telegram ? resolve(window.Telegram.WebApp) : reject();
    if (window.Telegram) return found();
    const script = document.createElement("script");
    script.src = SCRIPT;
    script.onload = found;
    script.onerror = () => reject();
    document.head.append(script);
  }));

const framed = () => {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
};

/** The bars of Telegram take the colours of the page under them. */
function paint(app: WebApp) {
  const style = getComputedStyle(
    document.querySelector(".platform") ?? document.documentElement,
  );
  const colour = (name: string) => style.getPropertyValue(name).trim();
  if (app.isVersionAtLeast("6.9")) {
    app.setHeaderColor(colour("--paper"));
    app.setBackgroundColor(colour("--paper"));
  }
  if (app.isVersionAtLeast("7.10")) app.setBottomBarColor(colour("--surface"));
}

function followTheme(app: WebApp) {
  let chosen: string | null = null;
  try {
    chosen = localStorage.getItem("mo-theme");
  } catch {
    /* storage blocked: Telegram decides */
  }
  if (!chosen) document.documentElement.dataset.theme = app.colorScheme;
}

async function signIn(app: WebApp): Promise<{ changed: boolean } | null> {
  if (!app.initData) {
    setSignIn({ step: "failed", error: "outside" });
    return null;
  }
  try {
    const res = await fetch("/api/auth/telegram/miniapp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ initData: app.initData, framed: framed() }),
    });
    const body = await res.json();
    if (res.ok) {
      setSignIn({ step: "done" });
      return body;
    }
    setSignIn({ step: "failed", error: body.error, reason: body.reason });
  } catch {
    setSignIn({ step: "failed", error: "network" });
  }
  return null;
}

/** Joins the pages of the site with the window of Telegram: sign-in, "Назад", links, colours. */
export default function Bridge({
  onUnread,
}: {
  onUnread: (count: number) => void;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [app, setApp] = useState<WebApp | null>(null);
  const { step } = useSignIn();
  /** Pages visited since the document was loaded: a step back leads to one of them. */
  const visited = useRef<string[]>([]);

  useEffect(() => {
    let live = true;
    telegram().then(
      async (app) => {
        if (!live) return;
        app.ready();
        app.expand();
        // a drag on the map or in a list must not close the app
        if (app.isVersionAtLeast("7.7")) app.disableVerticalSwipes();
        followTheme(app);
        setApp(app);
        const result = await signIn(app);
        if (!result || !live) return;
        // the link that opened the app is followed once, not again after a reload
        const launch = new URLSearchParams(app.initData).get("hash") ?? "";
        const first =
          sessionStorage.getItem(STARTED) !== launch
            ? firstPath(location.search, app.initDataUnsafe.start_param)
            : null;
        sessionStorage.setItem(STARTED, launch);
        if (first) router.replace(first);
        else if (location.pathname === "/login") router.replace("/tg");
        if (result.changed) router.refresh();
      },
      () => setSignIn({ step: "failed", error: "network" }),
    );
    return () => {
      live = false;
    };
  }, [router]);

  useEffect(() => {
    if (!app) return;
    const theme = () => followTheme(app);
    app.onEvent("themeChanged", theme);
    const look = new MutationObserver(() => paint(app));
    look.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    return () => {
      app.offEvent("themeChanged", theme);
      look.disconnect();
    };
  }, [app]);

  useEffect(() => {
    if (visited.current.at(-1) !== pathname) visited.current.push(pathname);
    if (!app) return;
    paint(app);
    if (isTab(pathname)) {
      app.BackButton.hide();
      return;
    }
    const back = () => {
      if (visited.current.length > 1) {
        visited.current.length -= 2; // the page we return to is counted again
        router.back();
      } else router.push("/tg");
    };
    app.BackButton.show();
    app.BackButton.onClick(back);
    return () => app.BackButton.offClick(back);
  }, [app, pathname, router]);

  useEffect(() => {
    if (!app) return;
    const again = () =>
      void signIn(app).then((result) => result?.changed && router.refresh());
    window.addEventListener(SIGN_IN_AGAIN, again);
    return () => window.removeEventListener(SIGN_IN_AGAIN, again);
  }, [app, router]);

  // the answer of a form is in the address
  const outcome = params.get("error") ? "error" : params.get("ok") && "success";
  useEffect(() => {
    if (app && outcome && app.isVersionAtLeast("6.1"))
      app.HapticFeedback.notificationOccurred(outcome);
  }, [app, outcome, pathname]);

  useEffect(() => {
    if (step !== "done") return;
    let live = true;
    fetch("/api/notifications/unread")
      .then((r) => (r.ok ? r.json() : null))
      .then((body) => live && body && onUnread(body.unread))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [step, pathname, params, onUnread]);

  useEffect(() => {
    if (!app) return;
    const follow = (e: MouseEvent) => {
      const link = (e.target as Element | null)?.closest?.("a[href]");
      if (!(link instanceof HTMLAnchorElement)) return;
      const url = new URL(link.href);
      const ours = url.origin === location.origin;
      if (ours && url.pathname === "/" && !url.hash) {
        // the start page of the site is the start page of the app here
        e.preventDefault();
        e.stopPropagation();
        router.push("/tg");
      } else if (
        /^https?:$/.test(url.protocol) &&
        (!ours || link.target === "_blank" || link.hasAttribute("download"))
      ) {
        // the window of Telegram has no tabs
        e.preventDefault();
        e.stopPropagation();
        if (url.hostname === "t.me") app.openTelegramLink(url.href);
        else app.openLink(url.href);
      }
    };
    document.addEventListener("click", follow, true);
    return () => document.removeEventListener("click", follow, true);
  }, [app, router]);

  return null;
}
