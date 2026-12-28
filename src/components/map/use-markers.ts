import { useCallback, useEffect, useRef, useState } from "react";
import type { Dim } from "@/lib/map/dims";
import { sendMarker } from "./marker-api";
import type { Draft } from "./markers";
import type { MapMarker } from "./render/markers";

const HIDDEN_KEY = "mineort.map.hiddenMarkers";

type Me = {
  signedIn: boolean;
  canCreate: boolean;
  canLabel: boolean;
  canModerate: boolean;
  inGuild: boolean;
  /** The site has an encyclopedia, and markers can be connected with its articles. */
  wiki: boolean;
};
const NO_ONE: Me = {
  signedIn: false,
  canCreate: false,
  canLabel: false,
  canModerate: false,
  inGuild: false,
  wiki: false,
};

/** The markers of the map: what the site has, the card or editor that is open, what is hidden here. */
export function useMarkers(repaint: () => void) {
  const [list, setListState] = useState<MapMarker[]>([]);
  const [me, setMe] = useState<Me>(NO_ONE);
  const [unavailable, setUnavailable] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [panel, setPanel] = useState<"none" | "view" | "edit">("none");
  const [draft, setDraftState] = useState<Draft | null>(null);
  const [hidden, setHiddenState] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  // the same values for the painter and the pointer handlers, which work outside of React
  const live = useRef({
    list: [] as MapMarker[],
    selected: null as string | null,
    draft: null as Draft | null,
    hidden: new Set<string>(),
  });
  const revision = useRef(0);
  const etag = useRef({ dim: "", tag: "" });

  /** Reads the markers of a dimension that this viewer may see. Never fails. */
  const load = useCallback(
    async (dim: Dim, stale: () => boolean, signal?: AbortSignal) => {
      const before = revision.current;
      try {
        const known = etag.current.dim === dim ? etag.current.tag : "";
        const res = await fetch(`/api/map/markers?dim=${dim}`, {
          cache: "no-store",
          signal,
          headers: known ? { "If-None-Match": known } : {},
        });
        if (!res.ok && res.status !== 304)
          throw new Error(`markers ${res.status}`);
        const body =
          res.status === 304
            ? null
            : ((await res.json()) as { markers: MapMarker[]; me: Me });
        if (stale()) return;
        setUnavailable(false);
        if (!body) return;
        setMe(body.me);
        // a marker saved here while the answer was on its way must not disappear
        if (before !== revision.current) return;
        etag.current = { dim, tag: res.headers.get("etag") ?? "" };
        live.current.list = body.markers;
        setListState(body.markers);
        repaint();
      } catch {
        if (!stale()) setUnavailable(true);
      }
    },
    [repaint],
  );

  // hidden markers, read after the first paint so the server and the browser agree on the markup
  useEffect(() => {
    const read = setTimeout(() => {
      try {
        const saved = JSON.parse(localStorage.getItem(HIDDEN_KEY) ?? "[]");
        if (!Array.isArray(saved)) return;
        const ids = saved.filter((x) => typeof x === "string");
        live.current.hidden = new Set(ids);
        setHiddenState(live.current.hidden);
        repaint();
      } catch {
        /* storage can be blocked; nothing is hidden then */
      }
    }, 0);
    return () => clearTimeout(read);
  }, [repaint]);

  const setList = (next: MapMarker[]) => {
    revision.current++;
    live.current.list = next;
    setListState(next);
    repaint();
  };
  const select = (id: string | null) => {
    live.current.selected = id;
    setSelectedId(id);
    repaint();
  };
  const setDraft = (d: Draft | null) => {
    live.current.draft = d;
    setDraftState(d);
    repaint();
  };
  const flash = (text: string) => {
    setToast(text);
    setTimeout(() => setToast((t) => (t === text ? null : t)), 3500);
  };
  const close = () => {
    setPanel("none");
    setDraft(null);
    select(null);
    setError(null);
  };

  /** MapScreen.openView: the card of a marker. */
  const open = (m: MapMarker) => {
    // a marker opened by a link may be missing from the list of this dimension
    if (!live.current.list.some((x) => x.id === m.id))
      setList([...live.current.list, m]);
    setDraft(null);
    setError(null);
    select(m.id);
    setPanel("view");
  };

  /** Opens the editor for a new marker, or says why this viewer cannot put one. */
  const create = (dim: Dim, x: number, z: number) => {
    if (!me.canCreate) {
      flash(
        me.signedIn
          ? "Метки ставят участники сервера."
          : "Войдите, чтобы ставить метки.",
      );
      return false;
    }
    select(null);
    setError(null);
    setDraft({
      id: null,
      kind: "point",
      dim,
      x: Math.floor(x),
      z: Math.floor(z),
      y: null,
      name: `Метка ${live.current.list.filter((m) => m.mine).length + 1}`,
      description: "",
      icon: "pin",
      color: null,
      wiki: null,
      visibility: "private",
    });
    setPanel("edit");
    return true;
  };

  const edit = (m: MapMarker) => {
    setError(null);
    setDraft({
      id: m.id,
      kind: m.kind,
      dim: m.dim,
      x: m.x,
      z: m.z,
      y: m.y ?? null,
      name: m.name,
      description: m.description,
      icon: m.icon,
      color: m.color,
      wiki: m.wiki ?? null,
      visibility: m.visibility,
      boundary: m.boundary,
      geometry: m.geometry,
    });
    setPanel("edit");
  };
  const cancelEdit = () => {
    const id = live.current.draft?.id;
    if (!id) return close();
    setDraft(null);
    setError(null);
    select(id);
    setPanel("view");
  };

  const send = async (...change: Parameters<typeof sendMarker>) => {
    setBusy(true);
    const answer = await sendMarker(...change);
    setBusy(false);
    return answer;
  };
  const save = async () => {
    if (!live.current.draft) return;
    const { id, ...fields } = live.current.draft;
    const r = id
      ? await send("PATCH", `/${id}`, fields)
      : await send("POST", "", fields);
    if (!r.ok) {
      setError(String(r.data.message ?? "Не удалось сохранить метку."));
      return;
    }
    const saved = r.data.marker as MapMarker;
    setList([...live.current.list.filter((m) => m.id !== saved.id), saved]);
    setDraft(null);
    select(saved.id);
    setPanel("view");
    if (saved.status === "pending")
      flash("Метка отправлена на проверку модератору.");
  };
  const remove = async () => {
    const id = live.current.selected ?? live.current.draft?.id;
    if (!id) return;
    const r = await send("DELETE", `/${id}`);
    if (!r.ok) {
      flash(String(r.data.message ?? "Не удалось удалить метку."));
      return;
    }
    setList(live.current.list.filter((m) => m.id !== id));
    close();
  };
  /** Returns whether the report was accepted. */
  const report = async (reason: string) => {
    const id = live.current.selected;
    if (!id) return false;
    const r = await send("POST", `/${id}/report`, { reason });
    setError(
      r.ok ? null : String(r.data.message ?? "Не удалось отправить жалобу."),
    );
    if (r.ok) flash("Жалоба отправлена модераторам.");
    return r.ok;
  };

  /** "Hide" in the list and on the card hides a marker in this browser only, as the mod does. */
  const setHidden = (next: Set<string>) => {
    live.current.hidden = next;
    setHiddenState(next);
    try {
      localStorage.setItem(HIDDEN_KEY, JSON.stringify([...next]));
    } catch {
      /* kept until the page closes */
    }
    repaint();
  };
  const toggleHidden = (id: string) => {
    const next = new Set(live.current.hidden);
    if (!next.delete(id)) next.add(id);
    setHidden(next);
  };
  const toggleAllHidden = (dim: Dim) => {
    const here = live.current.list.filter((m) => m.dim === dim);
    const next = new Set(live.current.hidden);
    const hide = here.some((m) => !next.has(m.id));
    for (const m of here) {
      if (hide) next.add(m.id);
      else next.delete(m.id);
    }
    setHidden(next);
  };

  return {
    live,
    list,
    me,
    /** false until the site has said who is looking */
    known: me !== NO_ONE,
    unavailable,
    selectedId,
    panel,
    draft,
    hidden,
    busy,
    error,
    toast,
    load,
    open,
    close,
    create,
    edit,
    cancelEdit,
    setDraft,
    save,
    remove,
    report,
    clearError: () => setError(null),
    toggleHidden,
    toggleAllHidden,
  };
}
