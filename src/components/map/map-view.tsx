"use client";

// The full-screen map, laid out and drawn like the map screen of AtlasMap by erkinpaw (MIT,
// https://github.com/erkinpaw/atlasmap, MapScreen.java and MapView.java). Every size is in the mod's
// GUI pixels; `g` is one GUI pixel on screen. Copyright (c) 2026 erkinpaw for the ported design.
// This file joins the parts: tiles.ts loads the world, render/ paints it, use-markers.ts and
// area-editor.tsx hold the markers, sketch.ts the drawings, players.ts the live positions.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DIM_NAMES, type Dim } from "@/lib/map/dims";
import { isLayer, type Layer } from "@/lib/map/layers";
import { routeStart } from "@/lib/map/route-geometry";
import type { TrailHistory } from "@/lib/map/trail-geometry";
import "./atlas.css";
import { AreaEditorPanel, useAreaEditor } from "./area-editor";
import {
  DEFAULT_THEME,
  themeById,
  themeVars,
  toolIcon,
  type AtlasTheme,
} from "./atlas-theme";
import { Panel, TB } from "./atlas-ui";
import {
  panBy,
  REGION_BLOCKS,
  screenToWorld,
  zoomAt,
  type Camera,
  type Viewport,
} from "./camera";
import { PALETTE, WIDTHS, type DrawTool } from "./drawing";
import {
  ColorPicker,
  IconPicker,
  MarkerCard,
  MarkerEditor,
  MarkerList,
  ReportDialog,
  SORTS,
  sortMarkers,
  type SortId,
} from "./markers";
import { ConfirmDialog, MapNotes, type MapStatus } from "./notes";
import {
  DimsMenu,
  DRAW_BAR_W,
  DrawBar,
  LayersMenu,
  SettingsDialog,
  StatusBar,
  type MapPrefs,
} from "./panels";
import { PlayerFeed, type FeedState } from "./players";
import { Ground } from "./render/ground";
import {
  drawBoundary,
  drawMarkerPath,
  drawMarkers,
  markerAt,
  ROUTE_DONE_INK,
  type MapMarker,
} from "./render/markers";
import { drawPlayers } from "./render/players";
import { drawRuler, rulerText } from "./render/ruler";
import { TrailLayer } from "./render/trails";
import { Sketch, type View } from "./sketch";
import { TileStore } from "./tiles";
import { MapToolbar, toolbarItems, type Action } from "./toolbar";
import { useMarkers } from "./use-markers";
import { WikiPanel } from "./wiki-panel";
import { whileVisible } from "./while-visible";

type Overlay =
  | "none"
  | "dims"
  | "layers"
  | "settings"
  | "confirm"
  | "icons"
  | "colors"
  | "report"
  | "delete-marker";
type Tool = "none" | "ruler" | "draw" | "marker";

const MIN_ZOOM = 0.25;
const MAX_ZOOM = 16;
const REFRESH_MS = 30_000;
const TRAILS_REFRESH_MS = 15_000;
/** a hidden tab keeps the live positions this long, so a short look elsewhere costs nothing */
const FEED_HIDDEN_MS = 60_000;
const THEME_KEY = "mineort.map.theme";
const PREFS_KEY = "mineort.map.prefs";
const NICE = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000];

/** Minecraft's GUI scale for this window: 3 on a large screen, 2 on a usual one, 1.5 on a phone. */
const guiScale = (w: number, h: number) =>
  w >= 1600 && h >= 900 ? 3 : w >= 640 ? 2 : 1.5;

/** the buttons are never drawn smaller than this scale: 40 pixels and a gap of 6 */
const BAR_SCALE = 2;

const inLayers = (prefs: MapPrefs, m: MapMarker) =>
  prefs.markers && !prefs.off.includes(m.layer);

const px = (n: number) => `${n}px`;

/** Keeps a choice in this browser. Storage can be blocked: then it lasts until the page closes. */
function remember(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* see above */
  }
}

/** An invisible button over an area label, so the label can be focused and clicked. */
function AreaTarget({
  id,
  register,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  id: string;
  register: (id: string, node: HTMLButtonElement | null) => void;
}) {
  const ref = useCallback(
    (node: HTMLButtonElement | null) => register(id, node),
    [id, register],
  );
  return (
    <button
      ref={ref}
      type="button"
      className="atlas-label-target absolute"
      hidden
      {...rest}
    />
  );
}

export function MapView({
  backHref = "/",
  hasCollections = false,
}: {
  backHref?: string;
  hasCollections?: boolean;
}) {
  const root = useRef<HTMLDivElement>(null);
  const surface = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const cam = useRef<Camera>({ x: 256, z: 256, scale: 4 });
  const size = useRef<Viewport>({ width: 800, height: 500 });
  const gRef = useRef(2);
  const tiles = useRef(new TileStore());
  const ground = useRef(new Ground());
  const sketch = useRef(new Sketch());
  // read once per theme or resize, not on every frame: getComputedStyle forces a style pass
  const fontFamily = useRef("sans-serif");
  // the staff cursor readout is written straight into the DOM, so moving the mouse re-renders nothing
  const cursorText = useRef<HTMLSpanElement>(null);
  const arrow = useRef<HTMLImageElement | null>(null);
  const queued = useRef(false);
  const fetchTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );

  const feed = useRef<PlayerFeed | null>(null);
  const trails = useRef<TrailLayer | null>(null);
  const easing = useRef(false);
  const [feedState, setFeedState] = useState<FeedState>("connecting");
  const [staff, setStaff] = useState(false);

  const [g, setG] = useState(2);
  const [width, setWidth] = useState(800);
  const [dim, setDim] = useState<Dim>("overworld");
  const [demo, setDemo] = useState(false);
  const [status, setStatus] = useState<MapStatus>("loading");
  const [overlay, setOverlay] = useState<Overlay>("none");
  const [theme, setTheme] = useState<AtlasTheme>(DEFAULT_THEME);
  const [tool, setToolState] = useState<Tool>("none");
  const [drawTool, setDrawTool] = useState<DrawTool>("pen");
  const [colorIdx, setColorIdx] = useState(20);
  const [widthIdx, setWidthIdx] = useState(1);
  const [prefs, setPrefs] = useState<MapPrefs>({
    players: true,
    drawings: true,
    markers: true,
    off: [],
  });
  const [scaleInfo, setScaleInfo] = useState({ px: 40, blocks: 20 });
  const [measured, setMeasured] = useState("");
  // the panel on the left: one at a time
  const [side, setSide] = useState<"none" | "list" | "wiki">("none");
  const [article, setArticle] = useState<string | null>(null);
  const [sort, setSort] = useState<SortId>("name");
  const [query, setQuery] = useState("");
  const [colorFor, setColorFor] = useState<string | null>(null);
  // the middle of the view, for distances in the marker list; kept in state so the list re-renders
  const [viewMid, setViewMid] = useState<[number, number]>([0, 0]);

  // the same choices for the painter and the pointer handlers, which work outside of React
  const dimRef = useRef<Dim>("overworld");
  const themeRef = useRef<AtlasTheme>(DEFAULT_THEME);
  const prefsRef = useRef(prefs);
  const toolRef = useRef<Tool>("none");
  const ruler = useRef<[number, number][]>([]);
  const mouse = useRef<[number, number] | null>(null);
  // the area label under the keyboard focus, the mouse and the last touch
  const focusedArea = useRef<string | null>(null);
  const hoveredRef = useRef<string | null>(null);
  const touchedArea = useRef<string | null>(null);
  const labelTargets = useRef(new Map<string, HTMLButtonElement>());

  const view = (): View => ({
    camera: cam.current,
    viewport: size.current,
    g: gRef.current,
  });

  // painting is asked for from everywhere, also by the parts the painter itself reads
  const paintRef = useRef<() => void>(() => {});
  const requestPaint = useCallback(() => {
    if (queued.current) return;
    queued.current = true;
    requestAnimationFrame(() => {
      queued.current = false;
      paintRef.current();
    });
  }, []);

  const markers = useMarkers(requestPaint);
  const { live: liveMarkers, me, draft, panel } = markers;
  const area = useAreaEditor(requestPaint, (boundary) => {
    const d = liveMarkers.current.draft;
    if (d) markers.setDraft({ ...d, boundary });
  });
  const { outline, ...areaState } = area;

  const isShown = (m: MapMarker) =>
    m.dim === dimRef.current &&
    (m.id === liveMarkers.current.selected ||
      (inLayers(prefsRef.current, m) && !liveMarkers.current.hidden.has(m.id)));

  const paint = () => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    const v = view();
    const { camera: c, viewport, g: gp } = v;
    const t = themeRef.current;
    const here = dimRef.current;
    const shows = prefsRef.current;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ground.current.draw(ctx, v, dpr, t, tiles.current);

    if (shows.players && trails.current?.dim === here)
      trails.current.draw(ctx, c, viewport, { own: t.accent, peer: t.ink });

    const using = toolRef.current;
    sketch.current.draw(ctx, here, v, shows.drawings || using === "draw");
    if (using === "draw" && sketch.current.tool === "eraser" && mouse.current)
      sketch.current.drawEraser(ctx, gp, ...mouse.current);

    ctx.font = `${10.5 * gp}px ${fontFamily.current}`;
    drawRuler(
      ctx,
      v,
      ruler.current,
      using === "ruler" ? mouse.current : null,
      t,
    );

    // MapView.drawMarkers: the markers of this dimension that are not hidden; the selected one always
    const { list, selected, draft: edited } = liveMarkers.current;
    const shown = list.filter((m) => m.id !== edited?.id && isShown(m));
    if (edited?.dim === here)
      shown.push({
        ...edited,
        id: edited.id ?? "draft",
        status: "approved",
        layer: "mine",
        author: "",
        mine: true,
        canEdit: true,
        canDelete: true,
        createdAt: "",
      });
    const activeArea =
      focusedArea.current ?? hoveredRef.current ?? touchedArea.current;
    const boundary =
      (edited?.dim === here ? edited.boundary : null) ??
      shown.find((m) => m.id === activeArea)?.boundary ??
      shown.find((m) => m.id === selected)?.boundary;
    if (outline.current)
      drawBoundary(ctx, c, viewport, outline.current, t.accent, false, true);
    else if (boundary) drawBoundary(ctx, c, viewport, boundary, t.accent, true);
    for (const m of shown)
      if (m.geometry) {
        drawMarkerPath(ctx, c, viewport, m.geometry, m.color ?? t.accent);
        if (m.done)
          drawMarkerPath(
            ctx,
            c,
            viewport,
            routeStart(m.geometry, m.done / 100),
            ROUTE_DONE_INK,
          );
      }
    drawMarkers(ctx, c, viewport, shown, {
      g: gp,
      family: fontFamily.current,
      selected: edited ? (edited.id ?? "draft") : selected,
      hovered: hoveredRef.current,
      onLabelBounds: (id, bounds) => {
        const target = labelTargets.current.get(id);
        if (!target) return;
        target.hidden = bounds === null;
        if (!bounds) return;
        target.style.left = px(bounds.left);
        target.style.top = px(bounds.top);
        target.style.width = px(bounds.width);
        target.style.height = px(bounds.height);
      },
      colors: {
        ink: t.ink,
        inkSoft: t.inkSoft,
        cream: t.cream,
        gold: t.accent,
        goldLight: t.accentLight,
      },
      onLoad: requestPaint,
    });

    if (feed.current && shows.players)
      drawPlayers(
        ctx,
        c,
        viewport,
        feed.current.dots.values(),
        here,
        feed.current.staff,
        { ink: t.ink, cream: t.cream, g: gp, arrow: arrow.current },
      );
  };
  useEffect(() => {
    paintRef.current = paint;
  });

  /** The status bar follows the zoom: the shortest round distance at least 40 GUI pixels long. */
  const syncScale = useCallback(() => {
    const zoom = cam.current.scale / gRef.current;
    const blocks = NICE.find((n) => n * zoom >= 40) ?? NICE[NICE.length - 1];
    setScaleInfo((s) =>
      s.blocks === blocks && s.px === Math.round(blocks * zoom)
        ? s
        : { blocks, px: Math.round(blocks * zoom) },
    );
  }, []);

  /** Keeps painting while a dot is still gliding to its new position. */
  const glide = useCallback(() => {
    if (feed.current) setStaff(feed.current.staff);
    const layer = trails.current;
    if (layer?.nickname) layer.observe(feed.current?.dots.get(layer.nickname));
    if (easing.current) return;
    easing.current = true;
    const step = () => {
      const moving = feed.current?.ease() ?? false;
      requestPaint();
      if (moving) requestAnimationFrame(step);
      else easing.current = false;
    };
    requestAnimationFrame(step);
  }, [requestPaint]);

  const loadTiles = useCallback(
    async (force = false) => {
      const next = await tiles.current.show(
        cam.current,
        size.current,
        requestPaint,
        force,
      );
      if (next) setStatus(next);
      requestPaint();
    },
    [requestPaint],
  );

  const moved = useCallback(() => {
    requestPaint();
    syncScale();
    const mid: [number, number] = [
      Math.round(cam.current.x / 8) * 8,
      Math.round(cam.current.z / 8) * 8,
    ];
    setViewMid((v) => (v[0] === mid[0] && v[1] === mid[1] ? v : mid));
    clearTimeout(fetchTimer.current);
    fetchTimer.current = setTimeout(() => void loadTiles(), 120);
  }, [requestPaint, syncScale, loadTiles]);

  const zoomBy = useCallback(
    (factor: number, sx?: number, sz?: number) => {
      const gp = gRef.current;
      cam.current = zoomAt(
        cam.current,
        size.current,
        sx ?? size.current.width / 2,
        sz ?? size.current.height / 2,
        factor,
        MIN_ZOOM * gp,
        MAX_ZOOM * gp,
      );
      moved();
    },
    [moved],
  );

  /** Puts the middle of the explored world on screen at the mod's starting zoom. */
  const center = useCallback(() => {
    const middle = tiles.current.anchor;
    if (!middle) return;
    cam.current = {
      x: (middle.rx + 0.5) * REGION_BLOCKS,
      z: (middle.rz + 0.5) * REGION_BLOCKS,
      scale: 2 * gRef.current,
    };
    moved();
  }, [moved]);

  const { load: loadMarkers } = markers;
  const refresh = useCallback(
    async (first: boolean, signal?: AbortSignal) => {
      const dimension = dimRef.current;
      const stale = () => !!signal?.aborted || dimension !== dimRef.current;
      void loadMarkers(dimension, stale, signal);
      if (first || !tiles.current.anchor) {
        try {
          const made = await tiles.current.locate(signal);
          if (stale()) return;
          setDemo(made);
          if (first && !new URLSearchParams(location.search).has("m")) center();
        } catch {
          // A failed extent lookup must still allow the current viewport to load.
        }
      }
      if (!stale()) await loadTiles(true);
    },
    [center, loadMarkers, loadTiles],
  );

  const setTool = (t: Tool) => {
    toolRef.current = t;
    setToolState(t);
    sketch.current.cancel();
    if (t !== "ruler") measure([]);
    requestPaint();
  };
  const measure = (points: [number, number][]) => {
    ruler.current = points;
    setMeasured(rulerText(points));
    requestPaint();
  };

  const savePrefs = (p: MapPrefs) => {
    prefsRef.current = p;
    setPrefs(p);
    remember(PREFS_KEY, JSON.stringify(p));
    requestPaint();
  };
  const chooseTheme = (t: AtlasTheme) => {
    setTheme(t);
    remember(THEME_KEY, t.id);
  };
  const showDim = (d: Dim) => {
    if (d === dimRef.current) return;
    setStatus("loading");
    setDim(d);
    measure([]);
  };

  // size the canvas and the GUI scale to the window
  useEffect(() => {
    const el = root.current;
    const cv = canvas.current;
    if (!el || !cv) return;
    const resize = () => {
      fontFamily.current = getComputedStyle(cv).fontFamily;
      const dpr = window.devicePixelRatio || 1;
      const { width: w, height: h } = el.getBoundingClientRect();
      const nextG = guiScale(window.innerWidth, window.innerHeight);
      if (nextG !== gRef.current) {
        cam.current = {
          ...cam.current,
          scale: (cam.current.scale / gRef.current) * nextG,
        };
        gRef.current = nextG;
      }
      setG(nextG);
      setWidth(w);
      size.current = { width: w, height: h };
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
      moved();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    return () => ro.disconnect();
  }, [moved]);

  // the page under the map does not scroll while the map is open
  useEffect(() => {
    const html = document.documentElement;
    const before = html.style.overflow;
    html.style.overflow = "hidden";
    return () => {
      html.style.overflow = before;
    };
  }, []);

  // first load, a change of dimension, and a refresh every half minute while the tab is on screen
  useEffect(() => {
    const store = tiles.current;
    dimRef.current = dim;
    store.open(dim);
    const controller = new AbortController();
    const first = setTimeout(() => void refresh(true, controller.signal), 0);
    const stop = whileVisible(
      REFRESH_MS,
      () => void refresh(false, controller.signal),
    );
    return () => {
      controller.abort();
      store.close();
      clearTimeout(first);
      stop();
      clearTimeout(fetchTimer.current);
    };
  }, [dim, refresh]);

  // saved choices, read after the first paint so the server and the browser agree on the markup
  useEffect(() => {
    const read = setTimeout(() => {
      try {
        setTheme(themeById(localStorage.getItem(THEME_KEY)));
        const p = JSON.parse(localStorage.getItem(PREFS_KEY) ?? "null");
        if (
          p &&
          typeof p.players === "boolean" &&
          typeof p.drawings === "boolean"
        ) {
          const next = {
            markers: true,
            ...p,
            off: Array.isArray(p.off) ? p.off.filter(isLayer) : [],
          };
          prefsRef.current = next;
          setPrefs(next);
        }
      } catch {
        /* storage can be blocked; the defaults stay */
      }
    }, 0);
    return () => clearTimeout(read);
  }, []);

  // the chosen design's sheet is the ground of the map, its arrow marks the players
  useEffect(() => {
    themeRef.current = theme;
    if (canvas.current)
      fontFamily.current = getComputedStyle(canvas.current).fontFamily;
    const sheet = new Image();
    sheet.onload = () => {
      ground.current.sheet = sheet;
      requestPaint();
    };
    sheet.src = theme.panel;
    const a = new Image();
    a.onload = () => {
      arrow.current = a;
      requestPaint();
    };
    a.src = toolIcon(theme, "arrow");
    requestPaint();
  }, [theme, requestPaint]);

  // live players for a signed-in user; a guest and a tab hidden for a while ask for nothing
  useEffect(() => {
    if (!me.signedIn) return;
    let pause: ReturnType<typeof setTimeout> | undefined;
    const close = () => {
      feed.current?.stop();
      feed.current = null;
    };
    const follow = () => {
      clearTimeout(pause);
      if (document.hidden) pause = setTimeout(close, FEED_HIDDEN_MS);
      else if (!feed.current) {
        feed.current = new PlayerFeed(setFeedState, glide);
        void feed.current.start();
      }
    };
    follow();
    document.addEventListener("visibilitychange", follow);
    return () => {
      document.removeEventListener("visibilitychange", follow);
      clearTimeout(pause);
      close();
    };
  }, [me.signedIn, glide]);

  useEffect(() => {
    if (!me.signedIn || !prefs.players) return;
    const controller = new AbortController();
    const layer = new TrailLayer(dim);
    async function refreshTrails() {
      try {
        const response = await fetch(`/api/map/trails?dim=${dim}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) throw new Error(String(response.status));
        const history = (await response.json()) as TrailHistory;
        if (controller.signal.aborted) return;
        layer.replace(history);
        if (layer.nickname)
          layer.observe(feed.current?.dots.get(layer.nickname));
        trails.current = layer;
      } catch {
        if (controller.signal.aborted) return;
        if (trails.current === layer) trails.current = null;
      }
      requestPaint();
    }
    void refreshTrails();
    const stop = whileVisible(TRAILS_REFRESH_MS, () => void refreshTrails());
    return () => {
      controller.abort();
      stop();
      if (trails.current === layer) trails.current = null;
      requestPaint();
    };
  }, [dim, me.signedIn, prefs.players, requestPaint]);

  // wheel zoom needs a non-passive listener to keep the page from scrolling
  useEffect(() => {
    const map = surface.current;
    if (!map) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = map.getBoundingClientRect();
      const notches =
        Math.max(-3, Math.min(3, -e.deltaY / 100)) || (e.deltaY < 0 ? 1 : -1);
      zoomBy(Math.pow(1.2, notches), e.clientX - r.left, e.clientY - r.top);
    };
    map.addEventListener("wheel", onWheel, { passive: false });
    return () => map.removeEventListener("wheel", onWheel);
  }, [zoomBy]);

  // ------------------------------------------------------------------ markers

  /** MapScreen.openView: the card of a marker, the map centred on it when asked. */
  const openView = (m: MapMarker, centre: boolean) => {
    markers.open(m);
    if (size.current.width / gRef.current < 420) setSide("none");
    if (!centre) return;
    if (m.dim !== dimRef.current) showDim(m.dim);
    cam.current = { ...cam.current, x: m.x + 0.5, z: m.z + 0.5 };
    moved();
  };

  /** Opens the editor for a new marker at the chosen world position. */
  const startMarker = (wx: number, wz: number) => {
    if (markers.create(dimRef.current, wx, wz) && toolRef.current === "marker")
      setTool("none");
  };

  const openById = (id: string) => {
    void fetch(`/api/map/markers/${encodeURIComponent(id)}`, {
      cache: "no-store",
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((body: { marker: MapMarker } | null) => {
        if (body) openLinked.current(body.marker);
      })
      .catch(() => {});
  };

  // /map?m=<id> opens the map on a marker once the map is there (a link from moderation or a chat)
  const linked = useRef(false);
  const openLinked = useRef<(m: MapMarker) => void>(() => {});
  useEffect(() => {
    openLinked.current = (m) => openView(m, true);
  });
  useEffect(() => {
    if (linked.current || (status !== "ready" && status !== "empty")) return;
    linked.current = true;
    const params = new URLSearchParams(window.location.search);
    const id = params.get("m");
    if (id) openById(id);
    const code = params.get("wiki");
    if (code)
      setTimeout(() => {
        setSide("wiki");
        setArticle(code);
      });
  }, [status]);

  // ------------------------------------------------------------------ pointer input

  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const press = useRef<{
    x: number;
    y: number;
    button: number;
    cam: Camera;
    dragging: boolean;
  } | null>(null);
  const pinch = useRef(0);
  const longPress = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );

  const local = (e: React.PointerEvent): [number, number] => {
    const r = e.currentTarget.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  const worldAt = (mx: number, my: number) =>
    screenToWorld(cam.current, size.current, mx, my);
  const markerUnder = (mx: number, my: number) =>
    markerAt(
      cam.current,
      size.current,
      liveMarkers.current.list.filter(isShown),
      mx,
      my,
      gRef.current,
    );

  /** The invisible button over an area label registers itself here for the painter to place. */
  const registerLabel = useCallback(
    (id: string, node: HTMLButtonElement | null) => {
      if (node) {
        labelTargets.current.set(id, node);
        requestPaint();
      } else labelTargets.current.delete(id);
    },
    [requestPaint],
  );

  /** MapScreen.onMapClick: a marker opens its card; a right click on bare map puts a marker. */
  const mapClick = (mx: number, my: number, button: number) => {
    if (area.open) {
      if (button === 0) area.click(view(), mx, my);
      return;
    }
    touchedArea.current = null;
    requestPaint();
    if (toolRef.current === "marker") {
      if (button === 0 || button === 2) startMarker(...worldAt(mx, my));
      return;
    }
    const hit = markerUnder(mx, my);
    if (hit) openView(hit, false);
    else if (button === 2) {
      if (panel !== "edit") startMarker(...worldAt(mx, my));
    } else if (panel !== "none") markers.close();
  };

  const onPointerDown = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    pinch.current = 0;
    const [mx, my] = local(e);
    press.current = {
      x: mx,
      y: my,
      button: e.button,
      cam: cam.current,
      dragging: false,
    };
    clearTimeout(longPress.current);
    // a long press on a touch screen does what a right click does
    if (e.pointerType === "touch" && toolRef.current === "none" && !area.open) {
      longPress.current = setTimeout(() => {
        const p = press.current;
        if (!p || p.dragging || pointers.current.size !== 1) return;
        p.dragging = true; // the release is no longer a tap
        mapClick(p.x, p.y, 2);
      }, 550);
    }
    if (
      toolRef.current === "draw" &&
      e.button === 0 &&
      pointers.current.size === 1
    ) {
      sketch.current.begin(dimRef.current, view(), mx, my);
      requestPaint();
    }
  };

  /** The mouse over the map with no button pressed. */
  const hover = (el: HTMLElement, mx: number, my: number) => {
    if (area.open) return;
    const using = toolRef.current;
    const hit = using === "none" ? markerUnder(mx, my) : null;
    if ((hit?.id ?? null) !== hoveredRef.current) {
      hoveredRef.current = hit?.id ?? null;
      el.setAttribute("title", hit?.name ?? "");
      el.style.cursor = hit
        ? "pointer"
        : using === "none"
          ? "grab"
          : "crosshair";
      requestPaint();
    } else if (using !== "none") requestPaint();
  };

  const onPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const [mx, my] = local(e);
    mouse.current = [mx, my];
    if (feed.current?.staff && cursorText.current) {
      const [wx, wz] = worldAt(mx, my);
      cursorText.current.textContent = `X ${Math.floor(wx)}   Z ${Math.floor(wz)}`;
    }
    if (!pointers.current.has(e.pointerId))
      return hover(e.currentTarget, mx, my);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const p = press.current;
    const [a, b] = [...pointers.current.values()];
    if (pointers.current.size === 2) {
      sketch.current.cancel();
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch.current) {
        const r = e.currentTarget.getBoundingClientRect();
        zoomBy(
          d / pinch.current,
          (a.x + b.x) / 2 - r.left,
          (a.y + b.y) / 2 - r.top,
        );
      }
      pinch.current = d;
      if (p) p.dragging = true;
      return;
    }
    if (!p) return;
    if (toolRef.current === "draw" && p.button === 0) {
      sketch.current.move(dimRef.current, view(), mx, my);
      requestPaint();
      return;
    }
    if (!p.dragging && Math.hypot(mx - p.x, my - p.y) > 3 * gRef.current) {
      p.dragging = true;
      clearTimeout(longPress.current);
    }
    if (p.dragging) {
      cam.current = panBy(p.cam, mx - p.x, my - p.y);
      moved();
    }
  };

  const onPointerUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    pinch.current = 0;
    const p = press.current;
    if (!p || pointers.current.size > 0) return;
    press.current = null;
    const [mx, my] = local(e);
    const using = toolRef.current;
    if (using === "draw" && p.button === 0) {
      const added = sketch.current.end(dimRef.current, view());
      if (added && !prefsRef.current.drawings)
        savePrefs({ ...prefsRef.current, drawings: true });
      requestPaint();
      return;
    }
    clearTimeout(longPress.current);
    if (p.dragging) return;
    if (using === "none" || using === "marker") mapClick(mx, my, p.button);
    else if (using === "ruler") {
      if (p.button === 0) measure([...ruler.current, worldAt(mx, my)]);
      else if (p.button === 2) measure(ruler.current.slice(0, -1));
    }
  };

  const undoDrawing = () => {
    sketch.current.undo();
    requestPaint();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (
      e.target instanceof HTMLInputElement ||
      e.target instanceof HTMLSelectElement ||
      e.target instanceof HTMLTextAreaElement
    )
      return;
    if (e.key === "Escape") {
      if (overlay !== "none") setOverlay("none");
      else if (area.open) area.close();
      else if (panel !== "none") markers.close();
      else if (tool !== "none") setTool("none");
      return;
    }
    if (overlay !== "none") return;
    if (e.key === "Enter" && tool === "marker" && e.target === root.current) {
      e.preventDefault();
      startMarker(cam.current.x, cam.current.z);
      return;
    }
    const step = 80;
    const keys: Record<string, [number, number]> = {
      ArrowLeft: [step, 0],
      ArrowRight: [-step, 0],
      ArrowUp: [0, step],
      ArrowDown: [0, -step],
    };
    if (keys[e.key]) {
      e.preventDefault();
      cam.current = panBy(cam.current, ...keys[e.key]);
      moved();
    } else if (e.key === "+" || e.key === "=") run("in");
    else if (e.key === "-") run("out");
    else if (e.code === "KeyJ") run("list");
    else if (e.code === "KeyR" && !area.open) run("ruler");
    else if (e.code === "KeyG" && !area.open) run("draw");
    else if (e.code === "KeyH") run("drawings");
    else if (e.code === "KeyZ" && (e.ctrlKey || e.metaKey)) undoDrawing();
    else if (e.key === "Backspace" && tool === "ruler") measure([]);
  };

  // ------------------------------------------------------------------ layout

  // the list re-sorts only when its inputs change, not on every pan or hover
  const dimMarkers = useMemo(
    () => markers.list.filter((m) => m.dim === dim),
    [markers.list, dim],
  );
  // distances are rounded to the list's own step so a pan does not re-sort it constantly
  const listFrom = useMemo<[number, number]>(
    () => [Math.round(viewMid[0] / 32) * 32, Math.round(viewMid[1] / 32) * 32],
    [viewMid],
  );
  const listed = useMemo(
    () =>
      side === "list"
        ? sortMarkers(
            dimMarkers.filter((m) => !prefs.off.includes(m.layer)),
            sort,
            query,
            listFrom,
          )
        : [],
    [side, dimMarkers, prefs.off, sort, query, listFrom],
  );
  const layerCounts = useMemo(() => {
    const counts: Partial<Record<Layer, number>> = {};
    for (const m of dimMarkers) counts[m.layer] = (counts[m.layer] ?? 0) + 1;
    return counts;
  }, [dimMarkers]);

  const gw = width / g; // the window width in GUI pixels
  // the buttons keep the size of a finger when the rest of the screen is drawn smaller
  const barRight = (6 + TB) * Math.max(1, BAR_SCALE / g);
  const listW = Math.max(130, Math.min(180, gw / 4));
  const sideW =
    side === "wiki"
      ? Math.min(200, gw - barRight - 14)
      : side === "list"
        ? listW
        : 0;
  // a phone has no room for the map and a card side by side, so the card takes what the buttons leave
  const phone = gw < 300;
  const panelW = phone
    ? Math.min(210, gw - barRight - 14)
    : Math.max(150, Math.min(190, gw / 3));
  const freeLeft = barRight + 8 + (sideW ? sideW + 4 : 0);
  const freeRight = panel !== "none" ? gw - panelW - 10 : gw - 6;
  const midX = ((freeLeft + freeRight) / 2) * g;
  const u = (n: number) => px(n * g);
  /** a bar at the top, in the middle of the free width */
  const topBar: React.CSSProperties = {
    left: px(midX),
    top: u(6),
    maxWidth: u(freeRight - freeLeft),
    transform: "translateX(-50%)",
  };

  const run = (action: Action) => {
    if (action === "list" || action === "wiki") {
      setSide(side === action ? "none" : action);
      // a phone has room for one panel
      if (side !== action && gw < 420) markers.close();
    } else if (action === "place") {
      const placing = tool !== "marker";
      setTool(placing ? "marker" : "none");
      if (placing) {
        markers.close();
        if (gw < 420) setSide("none");
        root.current?.focus();
      }
    } else if (action === "ruler" || action === "draw")
      setTool(tool === action ? "none" : action);
    else if (action === "drawings")
      savePrefs({ ...prefs, drawings: !prefs.drawings });
    else if (action === "center") center();
    else if (action === "in") zoomBy(1.5);
    else if (action === "out") zoomBy(1 / 1.5);
    else setOverlay(overlay === action ? "none" : action);
  };
  const toolbar = toolbarItems({
    tool,
    overlay,
    listOpen: side === "list",
    wikiOpen: me.wiki ? side === "wiki" : undefined,
    canCreate: me.canCreate,
    drawings: prefs.drawings,
    markers: prefs.markers,
  });
  /** the top of a menu, next to its button */
  const besideButton = (action: Action) =>
    Math.max(
      6,
      6 +
        toolbar.findIndex((b) => b.action === action) *
          (TB + 3) *
          Math.max(1, BAR_SCALE / g),
    );

  const { selectedId, hidden } = markers;
  const selectedMarker = markers.list.find((x) => x.id === selectedId) ?? null;

  return (
    <div
      ref={root}
      tabIndex={0}
      onKeyDown={onKeyDown}
      style={
        {
          ...themeVars(theme),
          "--g": px(g),
          "--gui": px(g),
        } as React.CSSProperties
      }
      data-ornate={theme.ornate}
      className="atlas"
    >
      <div ref={surface} className="absolute inset-0 isolate">
        <canvas
          ref={canvas}
          role="img"
          aria-label="Карта мира. Перетаскивайте, чтобы двигать, колесо мыши или кнопки плюс и минус, чтобы менять масштаб."
          className="absolute inset-0 size-full"
          style={{
            cursor: tool === "none" && !area.open ? "grab" : "crosshair",
          }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          // the tap that opens a card must not also press the button that appears under the finger
          onTouchEnd={(e) => e.cancelable && e.preventDefault()}
          onPointerLeave={() => {
            mouse.current = null;
            if (cursorText.current) cursorText.current.textContent = "";
            if (toolRef.current !== "none") requestPaint();
          }}
          onContextMenu={(e) => e.preventDefault()}
        />
        {overlay === "none" &&
          tool === "none" &&
          !area.open &&
          markers.list
            .filter(
              (m) =>
                m.kind === "label" &&
                m.boundary &&
                m.dim === dim &&
                m.id !== draft?.id &&
                (m.id === selectedId ||
                  (inLayers(prefs, m) && !hidden.has(m.id))),
            )
            .map((m) => (
              <AreaTarget
                key={m.id}
                id={m.id}
                register={registerLabel}
                aria-label={m.name}
                onPointerEnter={() => {
                  hoveredRef.current = m.id;
                  requestPaint();
                }}
                onPointerLeave={() => {
                  hoveredRef.current = null;
                  requestPaint();
                }}
                onFocus={() => {
                  focusedArea.current = m.id;
                  requestPaint();
                }}
                onBlur={() => {
                  focusedArea.current = null;
                  requestPaint();
                }}
                onClick={() => {
                  touchedArea.current = m.id;
                  openView(m, false);
                }}
              />
            ))}
      </div>

      <MapToolbar
        theme={theme}
        g={g}
        items={toolbar}
        disabled={(action) =>
          (action === "place" && panel === "edit") ||
          (area.open && (action === "ruler" || action === "draw"))
        }
        backHref={backHref}
        onAction={run}
      />

      {/* MapScreen.drawTitle, or the ruler bar, or the drawing bar */}
      {tool === "none" && (
        <Panel
          className="flex items-center"
          style={{
            ...topBar,
            height: u(18),
            padding: `0 ${u(3)}`,
            overflow: "hidden",
          }}
        >
          <span className="atlas-title">
            {demo ? "Демо-карта" : "Мир MineOrt"} &nbsp;·&nbsp; {DIM_NAMES[dim]}
          </span>
        </Panel>
      )}

      {tool === "marker" && (
        <Panel
          role="status"
          className="pointer-events-none text-center"
          style={{
            ...topBar,
            width: "max-content",
            padding: `${u(4)} ${u(6)}`,
          }}
        >
          Выберите место на карте. Enter — поставить в центре.
        </Panel>
      )}

      {tool === "ruler" && (
        <Panel
          role="status"
          style={{
            ...topBar,
            width: "max-content",
            padding: `${u(5)} ${u(14)} ${u(5)} ${u(30)}`,
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={toolIcon(theme, "ruler")}
            alt=""
            className="absolute"
            style={{
              left: u(8),
              top: "50%",
              width: u(16),
              height: u(16),
              transform: "translateY(-50%)",
            }}
          />
          {measured && <div>{measured}</div>}
          <div style={{ color: "var(--ink-soft)" }}>
            ЛКМ — точка, ПКМ — убрать последнюю, Backspace — сброс
          </div>
        </Panel>
      )}

      {tool === "draw" && (
        <DrawBar
          theme={theme}
          g={g}
          left={midX - (DRAW_BAR_W * g) / 2}
          tool={drawTool}
          widthIdx={widthIdx}
          colorIdx={colorIdx}
          onTool={(t) => {
            setDrawTool(t);
            sketch.current.tool = t;
          }}
          onWidth={(i) => {
            setWidthIdx(i);
            sketch.current.width = WIDTHS[i];
          }}
          onColor={(i) => {
            setColorIdx(i);
            sketch.current.color = PALETTE[i];
          }}
          onUndo={undoDrawing}
          onClear={() => setOverlay("confirm")}
        />
      )}

      {/* MapScreen.drawStatus: the cursor position (staff only on this site) and the scale bar */}
      <StatusBar
        g={g}
        left={barRight + 10 + (sideW ? sideW + 4 : 0)}
        staff={staff}
        cursorRef={cursorText}
        scalePx={scaleInfo.px}
        blocks={scaleInfo.blocks}
      />

      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/map/ui/compass.png"
        alt=""
        aria-hidden="true"
        draggable={false}
        className="pointer-events-none absolute"
        style={{
          right: u(panel !== "none" ? panelW + 16 : 10),
          bottom: u(8),
          width: u(48),
          height: u(48),
        }}
      />

      {!(phone && (panel !== "none" || side !== "none")) && (
        <MapNotes
          g={g}
          gw={gw}
          right={panel !== "none" ? panelW + 12 : 6}
          status={status}
          feed={markers.known && !me.signedIn ? "guest" : feedState}
          onRetry={() => void refresh(true)}
        />
      )}

      {/* MapScreen.drawDims */}
      {overlay === "dims" && (
        <DimsMenu
          g={g}
          left={barRight + 8}
          top={besideButton("dims")}
          dim={dim}
          onClose={() => setOverlay("none")}
          onPick={(d) => {
            showDim(d);
            setOverlay("none");
          }}
        />
      )}

      {overlay === "layers" && (
        <LayersMenu
          g={g}
          left={barRight + 8}
          top={besideButton("layers")}
          prefs={prefs}
          counts={layerCounts}
          onPrefs={savePrefs}
          onClose={() => setOverlay("none")}
        />
      )}

      {/* SettingsScreen */}
      {overlay === "settings" && (
        <SettingsDialog
          theme={theme}
          g={g}
          gw={gw}
          prefs={prefs}
          hasCollections={hasCollections}
          onTheme={chooseTheme}
          onPrefs={savePrefs}
          onClose={() => setOverlay("none")}
        />
      )}

      {area.open && <AreaEditorPanel area={areaState} gap={u(3)} />}

      {/* MapScreen.drawList */}
      {side === "wiki" && (
        <WikiPanel
          theme={theme}
          g={g}
          left={barRight + 8}
          width={sideW}
          dim={dim}
          code={article}
          onCode={setArticle}
          onPlace={openById}
          onClose={() => setSide("none")}
        />
      )}
      {side === "list" && (
        <MarkerList
          theme={theme}
          g={g}
          left={barRight + 8}
          width={listW}
          total={listed.length}
          markers={listed}
          selected={selectedId}
          hidden={hidden}
          sort={sort}
          query={query}
          from={listFrom}
          emptyText={
            markers.unavailable
              ? "Не удалось загрузить метки."
              : me.canCreate
                ? "Меток пока нет. Нажмите «Поставить метку» или ПКМ по карте."
                : "Меток пока нет."
          }
          onSort={(dir) => {
            const i = SORTS.findIndex((x) => x.id === sort);
            setSort(SORTS[(i + dir + SORTS.length) % SORTS.length].id);
          }}
          onQuery={setQuery}
          onSelect={(m) => openView(m, true)}
          onToggleHidden={markers.toggleHidden}
          onToggleAll={() => markers.toggleAllHidden(dim)}
        />
      )}

      {/* MapScreen.drawViewPanel */}
      {panel === "view" && selectedMarker && (
        <MarkerCard
          theme={theme}
          g={g}
          width={panelW}
          marker={selectedMarker}
          staff={staff || me.canLabel}
          signedIn={me.signedIn}
          hiddenForMe={hidden.has(selectedMarker.id)}
          onClose={markers.close}
          onToggleHidden={() => markers.toggleHidden(selectedMarker.id)}
          onGoto={() => openView(selectedMarker, true)}
          onEdit={() => markers.edit(selectedMarker)}
          onDelete={() => setOverlay("delete-marker")}
          onReport={() => {
            markers.clearError();
            setOverlay("report");
          }}
        />
      )}

      {/* MapScreen.drawEditPanel */}
      {panel === "edit" && draft && !area.open && (
        <MarkerEditor
          theme={theme}
          g={g}
          width={panelW}
          draft={draft}
          canLabel={me.canLabel}
          inGuild={me.inGuild}
          hasWiki={me.wiki}
          busy={markers.busy}
          error={markers.error}
          onChange={markers.setDraft}
          onBoundary={() => {
            setTool("none");
            area.start(draft.boundary ?? []);
          }}
          onClearBoundary={() => markers.setDraft({ ...draft, boundary: null })}
          onPickIcon={() => setOverlay("icons")}
          onPickColor={() => {
            setColorFor(draft.icon);
            setOverlay("colors");
          }}
          onSave={() => void markers.save()}
          onCancel={markers.cancelEdit}
          onDelete={() => setOverlay("delete-marker")}
        />
      )}

      {overlay === "icons" && draft && (
        <IconPicker
          theme={theme}
          g={g}
          current={draft.icon}
          color={draft.color}
          onClose={() => setOverlay("none")}
          onPick={(icon, withColor) => {
            markers.setDraft({ ...draft, icon });
            if (withColor) {
              setColorFor(icon);
              setOverlay("colors");
            } else setOverlay("none");
          }}
        />
      )}
      {overlay === "colors" && draft && (
        <ColorPicker
          theme={theme}
          g={g}
          icon={colorFor ?? draft.icon}
          color={colorFor === draft.icon || !colorFor ? draft.color : null}
          onClose={() => setOverlay("none")}
          onPick={(color) => {
            markers.setDraft({
              ...draft,
              icon: colorFor ?? draft.icon,
              color,
            });
            setOverlay("none");
          }}
        />
      )}
      {overlay === "report" && selectedId && (
        <ReportDialog
          theme={theme}
          g={g}
          name={selectedMarker?.name ?? ""}
          error={markers.error}
          busy={markers.busy}
          onClose={() => setOverlay("none")}
          onSend={async (reason) => {
            if (await markers.report(reason)) setOverlay("none");
          }}
        />
      )}
      {overlay === "delete-marker" && (
        <ConfirmDialog
          theme={theme}
          g={g}
          gw={gw}
          question={`Удалить метку «${(selectedMarker ?? draft)?.name ?? ""}»?`}
          busy={markers.busy}
          onYes={() => {
            setOverlay("none");
            void markers.remove();
          }}
          onNo={() => setOverlay("none")}
        />
      )}

      {markers.toast && (
        <Panel
          role="status"
          style={{
            left: "50%",
            top: u(30),
            transform: "translateX(-50%)",
            padding: `${u(3)} ${u(8)}`,
          }}
        >
          {markers.toast}
        </Panel>
      )}

      {overlay === "confirm" && (
        <ConfirmDialog
          theme={theme}
          g={g}
          gw={gw}
          question="Стереть все рисунки в этом измерении?"
          onYes={() => {
            sketch.current.clear(dim);
            requestPaint();
            setOverlay("none");
          }}
          onNo={() => setOverlay("none")}
        />
      )}
    </div>
  );
}
