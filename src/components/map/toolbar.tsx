"use client";

import { toolIcon, type AtlasTheme } from "./atlas-theme";
import { IconButton } from "./atlas-ui";

export type Action =
  | "list"
  | "place"
  | "ruler"
  | "draw"
  | "drawings"
  | "trails"
  | "layers"
  | "center"
  | "in"
  | "out"
  | "dims"
  | "settings";

type Item = {
  action: Action;
  icon: string;
  label: string;
  pressed?: boolean;
  src?: string;
};

/** The buttons of the map from top to bottom. */
export function toolbarItems(state: {
  tool: string;
  overlay: string;
  listOpen: boolean;
  canCreate: boolean;
  drawings: boolean;
  /** null for a guest, who sees no players */
  trails: boolean | null;
  markers: boolean;
}): Item[] {
  const { tool, overlay, drawings, trails, markers } = state;
  return [
    {
      action: "list",
      icon: "list",
      label: "Список меток [J]",
      pressed: state.listOpen,
    },
    ...(state.canCreate
      ? [
          {
            action: "place" as const,
            icon: "plus",
            label: "Поставить метку",
            pressed: tool === "marker",
          },
        ]
      : []),
    {
      action: "ruler",
      icon: "ruler",
      label: "Линейка [R]",
      pressed: tool === "ruler",
    },
    {
      action: "draw",
      icon: "quill",
      label: "Редактор — рисовать на карте [G]",
      pressed: tool === "draw",
    },
    {
      action: "drawings",
      icon: drawings ? "eye" : "eye_off",
      label: drawings ? "Скрыть рисунки [H]" : "Показать рисунки [H]",
      pressed: !drawings,
    },
    ...(trails === null
      ? []
      : [
          {
            action: "trails" as const,
            icon: trails ? "trail" : "trail_off",
            label: trails
              ? "Скрыть пути игроков [T]"
              : "Показать пути игроков [T]",
            pressed: !trails,
          },
        ]),
    {
      action: "layers",
      icon: "pin",
      src: "/map/ui/markers/pin.png",
      label: "Слои меток",
      pressed: overlay === "layers" || !markers,
    },
    { action: "center", icon: "map", label: "К середине карты" },
    { action: "in", icon: "zoom_in", label: "Приблизить [+ / колесо]" },
    { action: "out", icon: "zoom_out", label: "Отдалить [- / колесо]" },
    {
      action: "dims",
      icon: "globe",
      label: "Измерения",
      pressed: overlay === "dims",
    },
    {
      action: "settings",
      icon: "gear",
      label: "Настройки",
      pressed: overlay === "settings",
    },
  ];
}

/** MapScreen.drawToolbar */
export function MapToolbar(props: {
  theme: AtlasTheme;
  g: number;
  items: Item[];
  disabled: (action: Action) => boolean;
  backHref: string;
  onAction: (action: Action) => void;
}) {
  const { theme, g } = props;
  return (
    <div
      className="atlas-toolbar"
      role="toolbar"
      aria-label="Инструменты карты"
      aria-orientation="vertical"
    >
      {props.items.map((b, i) => (
        <IconButton
          key={b.action}
          theme={theme}
          offset={i}
          icon={b.icon}
          label={b.label}
          pressed={b.pressed}
          disabled={props.disabled(b.action)}
          src={b.src}
          onClick={() => props.onAction(b.action)}
        />
      ))}
      <a
        href={props.backHref}
        onKeyDown={(e) => e.stopPropagation()}
        className="atlas-btn"
        aria-label="Закрыть карту"
        title="Закрыть карту"
        style={
          {
            "--bx": `${-300 * g}px`,
            "--by": `${-500 * g}px`,
          } as React.CSSProperties
        }
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={toolIcon(theme, "close")} alt="" draggable={false} />
      </a>
    </div>
  );
}
