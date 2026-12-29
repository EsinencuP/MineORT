import { useSyncExternalStore } from "react";

/** The part of https://core.telegram.org/bots/webapps that the site uses. */
export type WebApp = {
  initData: string;
  initDataUnsafe: { start_param?: string };
  colorScheme: "light" | "dark";
  isVersionAtLeast(version: string): boolean;
  ready(): void;
  expand(): void;
  disableVerticalSwipes(): void;
  setHeaderColor(color: string): void;
  setBackgroundColor(color: string): void;
  setBottomBarColor(color: string): void;
  onEvent(name: string, fn: () => void): void;
  offEvent(name: string, fn: () => void): void;
  openLink(url: string): void;
  openTelegramLink(url: string): void;
  requestWriteAccess(done: (allowed: boolean) => void): void;
  BackButton: {
    show(): void;
    hide(): void;
    onClick(fn: () => void): void;
    offClick(fn: () => void): void;
  };
  HapticFeedback: {
    selectionChanged(): void;
    notificationOccurred(type: "success" | "error"): void;
  };
};
declare global {
  interface Window {
    Telegram?: { WebApp: WebApp };
  }
}

const never = () => () => {};
/** True inside Telegram; false in the page the server sends. */
export const useInTelegram = () =>
  useSyncExternalStore(
    never,
    () => document.documentElement.dataset.app === "tg",
    () => false,
  );

export type SignInState =
  | { step: "wait" | "done" }
  | { step: "failed"; error: string; reason?: string };

let state: SignInState = { step: "wait" };
const listeners = new Set<() => void>();
export function setSignIn(next: SignInState) {
  state = next;
  listeners.forEach((fn) => fn());
}
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};
/** Asks the bridge to sign in once more: the session ended while the app was open. */
export const SIGN_IN_AGAIN = "mo-sign-in-again";

const waiting: SignInState = { step: "wait" };
export const useSignIn = () =>
  useSyncExternalStore(
    subscribe,
    () => state,
    () => waiting,
  );
