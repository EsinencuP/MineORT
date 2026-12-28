"use client";

import { useRef, useState } from "react";
import { MAX_VERTICES, validPolygon, type Vertex } from "@/lib/map/polygon";
import { Panel } from "./atlas-ui";
import { screenToWorld, worldToScreen } from "./camera";
import type { View } from "./sketch";

const CLOSE_RADIUS = 8;

/** The outline of an area marker while it is being drawn on the map. */
export function useAreaEditor(
  repaint: () => void,
  onFinish: (outline: Vertex[]) => void,
) {
  const [open, setOpen] = useState(false);
  const [points, setPoints] = useState<Vertex[]>([]);
  const [error, setError] = useState("");
  const [moving, setMoving] = useState<number | null>(null);
  const [history, setHistory] = useState<Vertex[][]>([]);
  // the painter reads the outline outside of React; null while the editor is closed
  const outline = useRef<Vertex[] | null>(null);

  const change = (next: Vertex[], remember = true) => {
    if (remember) {
      const before = outline.current ?? [];
      setHistory((h) => [...h, before]);
    }
    outline.current = next;
    setPoints(next);
    setError("");
    repaint();
  };
  const start = (from: Vertex[]) => {
    setHistory([]);
    setMoving(null);
    setOpen(true);
    change(from, false);
  };
  const close = () => {
    outline.current = null;
    setOpen(false);
    setMoving(null);
    repaint();
  };
  const finish = () => {
    const done = outline.current ?? [];
    if (!validPolygon(done)) {
      setError(
        "Нужно минимум три разные вершины. Стороны контура не должны пересекаться.",
      );
      return;
    }
    onFinish(done);
    close();
  };
  const undo = () => {
    const before = history.at(-1);
    if (before) {
      setHistory((h) => h.slice(0, -1));
      change(before, false);
    }
    setMoving(null);
  };
  /** A click on the map adds a vertex, moves the chosen one or closes the outline. */
  const click = ({ camera, viewport }: View, mx: number, my: number) => {
    const [wx, wz] = screenToWorld(camera, viewport, mx, my);
    const point: Vertex = [Math.round(wx), Math.round(wz)];
    const now = outline.current ?? [];
    if (moving !== null) {
      change(now.map((v, i) => (i === moving ? point : v)));
      setMoving(null);
      return;
    }
    if (now.length >= 3) {
      const [first] = now;
      const [x, y] = worldToScreen(camera, viewport, ...first);
      if (
        (point[0] === first[0] && point[1] === first[1]) ||
        Math.hypot(mx - x, my - y) <= CLOSE_RADIUS
      )
        return finish();
    }
    if (now.some(([x, z]) => x === point[0] && z === point[1]))
      setError("Эта вершина уже есть. Выберите другое место.");
    else if (now.length >= MAX_VERTICES)
      setError(`Максимум вершин: ${MAX_VERTICES}.`);
    else change([...now, point]);
  };

  return {
    open,
    points,
    error,
    moving,
    canUndo: history.length > 0,
    outline,
    start,
    close,
    finish,
    undo,
    click,
    setMoving,
  };
}

export function AreaEditorPanel({
  area,
  gap,
}: {
  area: Omit<ReturnType<typeof useAreaEditor>, "outline">;
  gap: string;
}) {
  return (
    <Panel
      className="atlas-area-editor"
      role="region"
      aria-label="Контур области"
    >
      <p>
        {area.moving !== null
          ? "Нажмите на новое место вершины."
          : area.points.length < 3
            ? "Поставьте на карте минимум три вершины по порядку."
            : "Нажмите на первую вершину или кнопку «Замкнуть контур»."}
      </p>
      {area.error && <p role="alert">{area.error}</p>}
      {area.points.length > 0 && (
        <label>
          Переместить вершину{" "}
          <select
            className="atlas-input"
            value={area.moving === null ? "" : area.moving + 1}
            onChange={(e) =>
              area.setMoving(e.target.value ? Number(e.target.value) - 1 : null)
            }
          >
            <option value="">Выбрать</option>
            {area.points.map((_, i) => (
              <option key={i} value={i + 1}>
                {i + 1}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="flex flex-wrap" style={{ gap }}>
        <button type="button" className="atlas-text-btn" onClick={area.finish}>
          Замкнуть контур
        </button>
        <button
          type="button"
          className="atlas-text-btn"
          disabled={!area.canUndo}
          onClick={area.undo}
        >
          Отменить шаг
        </button>
        <button type="button" className="atlas-text-btn" onClick={area.close}>
          Назад
        </button>
      </div>
    </Panel>
  );
}
