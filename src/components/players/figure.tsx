import { FEATS, type FeatCode } from "@/lib/community/achievements";
import { skinFor } from "@/lib/avatar";
import { CLOTHES, OUTFITS, type Drawing } from "./figure-art";

const WIDTH = 36;
const HEIGHT = 40;

/** One drawing as rows of rectangles: neighbours of one colour make one. */
function Pixels({ art }: { art: Drawing }) {
  const rects = art.rows.flatMap((row, y) =>
    [...row.matchAll(/([^.])\1*/g)].map((run) => (
      <rect
        key={`${y}:${run.index}`}
        x={art.x + run.index}
        y={art.y + y}
        width={run[0].length}
        height={1}
        fill={art.colors[run[1]]}
      />
    )),
  );
  return (
    <>
      <g>{rects}</g>
      {art.mirror && <g transform={`matrix(-1 0 0 1 ${WIDTH} 0)`}>{rects}</g>}
    </>
  );
}

/** The player from the front with the things that are worn. `width` is in px. */
export function Figure({
  nick,
  worn = [],
  width = 144,
  label,
  className = "",
}: {
  nick?: string | null;
  worn?: FeatCode[];
  width?: number;
  /** Left out where the text next to it says the same. */
  label?: string;
  className?: string;
}) {
  const skin = skinFor(nick) ?? "steve";
  const c = CLOTHES[skin];
  const layer = (side: "behind" | "front") =>
    worn.flatMap((code) =>
      (OUTFITS[code][side] ?? []).map((art, n) => (
        <Pixels key={`${code}${n}`} art={art} />
      )),
    );
  const things = worn.map((code) => FEATS[code].item.toLowerCase()).join(", ");
  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      width={width}
      height={(width * HEIGHT) / WIDTH}
      shapeRendering="crispEdges"
      role={label ? "img" : undefined}
      aria-label={label && (things ? `${label}: ${things}` : label)}
      aria-hidden={label ? undefined : true}
      className={`shrink-0 ${className}`}
    >
      {layer("behind")}
      {/* legs */}
      <path fill={c.legs} d="M14 26h8v9h-8z" />
      <path fill={c.dark} d="M17 27h2v8h-2zM14 33h1v2h-1zM21 31h1v4h-1z" />
      <path fill={c.shoes} d="M14 35h8v3h-8z" />
      <path fill={c.dark} d="M18 35h0.5v3H18z" />
      {/* arms: a sleeve and a hand */}
      <path fill={c.skin} d="M10 14h4v12h-4zM22 14h4v12h-4z" />
      <path fill={c.shade} d="M10 24h4v2h-4zM22 24h4v2h-4zM25 18h1v6h-1z" />
      <path fill={c.shirt} d="M10 14h4v5h-4zM22 14h4v5h-4z" />
      <path fill={c.fold} d="M13 15h1v4h-1zM22 15h1v4h-1zM10 18h3v1h-3z" />
      {/* body */}
      <path fill={c.shirt} d="M14 14h8v12h-8z" />
      <path fill={c.skin} d="M17 14h2v1h-2z" />
      <path fill={c.fold} d="M14 24h8v2h-8zM16 18h1v3h-1zM20 20h1v3h-1z" />
      <image
        href={`/avatars/${skin}.png`}
        x={14}
        y={6}
        width={8}
        height={8}
        style={{ imageRendering: "pixelated" }}
      />
      {layer("front")}
    </svg>
  );
}
