"use client";

// What the mod has no screen for: a question before something is deleted, who may see players, an
// empty map and a map that has not loaded.

import { toolIcon, type AtlasTheme } from "./atlas-theme";
import { Panel } from "./atlas-ui";
import type { FeedState } from "./players";

export type MapStatus = "loading" | "empty" | "ready" | "error";

const MIDDLE = {
  left: "50%",
  top: "50%",
  transform: "translate(-50%,-50%)",
} as const;

/** MapScreen.drawConfirm */
export function ConfirmDialog(props: {
  theme: AtlasTheme;
  g: number;
  /** the window width in GUI pixels */
  gw: number;
  question: string;
  busy?: boolean;
  onYes: () => void;
  onNo: () => void;
}) {
  const u = (n: number) => `${n * props.g}px`;
  const button = (icon: string, label: string, onClick: () => void) => (
    <button
      type="button"
      className="atlas-text-btn"
      style={{ width: u(80) }}
      disabled={props.busy && icon === "check"}
      onClick={onClick}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={toolIcon(props.theme, icon)} alt="" />
      {label}
    </button>
  );
  return (
    <>
      <div
        className="atlas-dim"
        style={{ background: "var(--dim)" }}
        onClick={props.onNo}
      />
      <Panel
        role="alertdialog"
        aria-label={props.question}
        className="flex flex-col items-center text-center"
        style={{
          ...MIDDLE,
          width: u(Math.min(240, props.gw - 20)),
          padding: `${u(12)} ${u(12)} ${u(8)}`,
          gap: u(12),
        }}
      >
        {props.question}
        <div className="flex" style={{ gap: u(8) }}>
          {button("check", "Да", props.onYes)}
          {button("close", "Нет", props.onNo)}
        </div>
      </Panel>
    </>
  );
}

const FEED_NOTES: Partial<Record<FeedState, string>> = {
  nonmember: "Игроков видят участники сообщества",
  offline: "Игроки сейчас не видны",
};

export function MapNotes(props: {
  g: number;
  gw: number;
  /** distance of the small notes from the right edge in GUI pixels */
  right: number;
  status: MapStatus;
  feed: FeedState;
  onRetry: () => void;
}) {
  const { status, feed } = props;
  const u = (n: number) => `${n * props.g}px`;
  const note = (text: string) => (
    <Panel
      role="status"
      style={{ position: "relative", padding: `${u(3)} ${u(6)}` }}
    >
      {text}
    </Panel>
  );
  return (
    <>
      <div
        className="absolute flex flex-col items-end"
        style={{
          right: u(props.right),
          bottom: u(60),
          gap: u(4),
          maxWidth: u(props.gw - 40),
        }}
      >
        {status === "loading" && note("Загрузка карты…")}
        {feed === "guest" && (
          <a
            href="/api/auth/telegram/start?return_to=/map"
            className="atlas-text-btn"
          >
            Войдите, чтобы видеть игроков
          </a>
        )}
        {FEED_NOTES[feed] && note(FEED_NOTES[feed])}
      </div>
      {status === "empty" && (
        <Panel
          role="status"
          className="pointer-events-none text-center"
          style={{ ...MIDDLE, padding: u(10), maxWidth: u(220) }}
        >
          Карта откроется, когда игроки начнут исследовать мир.
        </Panel>
      )}
      {status === "error" && (
        <Panel
          role="alert"
          className="pointer-events-none flex flex-col items-center text-center"
          style={{ ...MIDDLE, padding: u(10), gap: u(8) }}
        >
          Не удалось загрузить карту.
          <button
            type="button"
            className="atlas-text-btn pointer-events-auto"
            style={{ width: u(100) }}
            onClick={props.onRetry}
          >
            Повторить
          </button>
        </Panel>
      )}
    </>
  );
}
