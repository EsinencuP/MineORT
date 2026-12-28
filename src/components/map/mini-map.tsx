import type { Dim } from "@/lib/map/dims";
import { routeStart } from "@/lib/map/route-geometry";
import type { TrailPoint } from "@/lib/map/trail-geometry";

const REGION = 512;
/** Half of the piece shown around a point, in blocks. */
const HALF_WIDTH = 150;
const HALF_HEIGHT = 88;
/** A long route is drawn without the ground: each region is a picture of its own to load. */
const MAX_REGIONS = 20;

export type MiniMapProps = {
  dim: Dim;
  x: number;
  z: number;
  icon: string;
  label: string;
  /** Shows the whole route instead of the surroundings of the point; `done` is in percent. */
  route?: { geometry: TrailPoint[][]; done: number };
};

const line = (points: TrailPoint[]) =>
  points.map(([x, z]) => `${x},${z}`).join(" ");

/**
 * A still piece of the Atlas map around a point or along a route: the same pictures of regions, one
 * block to a unit of the drawing. A region nobody has explored simply stays dark.
 */
export function MiniMap({ dim, x, z, icon, label, route }: MiniMapProps) {
  const points = route?.geometry.flat() ?? [];
  const xs = points.length ? points.map((p) => p[0]) : [x];
  const zs = points.length ? points.map((p) => p[1]) : [z];
  const middleX = (Math.min(...xs) + Math.max(...xs)) / 2;
  const middleZ = (Math.min(...zs) + Math.max(...zs)) / 2;
  // the route with a margin, and never closer than one block to a pixel
  const scale = Math.max(
    1,
    ((Math.max(...xs) - Math.min(...xs)) / 2 / HALF_WIDTH) * 1.15,
    ((Math.max(...zs) - Math.min(...zs)) / 2 / HALF_HEIGHT) * 1.25,
  );
  const w = HALF_WIDTH * scale;
  const h = HALF_HEIGHT * scale;
  const at = (v: number) => Math.floor(v / REGION);
  const regions: { rx: number; rz: number }[] = [];
  // a wide card shows a little more than asked for on the sides
  for (let rz = at(middleZ - h); rz <= at(middleZ + h); rz++)
    for (let rx = at(middleX - w * 1.4); rx <= at(middleX + w * 1.4); rx++)
      regions.push({ rx, rz });
  const stroke = {
    fill: "none",
    strokeWidth: 4,
    strokeLinejoin: "round",
    vectorEffect: "non-scaling-stroke",
  } as const;
  const size = 44 * scale;
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`${middleX - w} ${middleZ - h} ${w * 2} ${h * 2}`}
      className="rounded-btn h-44 w-full bg-[#1d2521]"
    >
      {regions.length <= MAX_REGIONS &&
        regions.map(({ rx, rz }) => (
          <foreignObject
            key={`${rx}:${rz}`}
            x={rx * REGION}
            y={rz * REGION}
            width={REGION}
            height={REGION}
          >
            {/* a background and not an image: a missing region leaves no broken picture */}
            <div
              className="pixelated size-full bg-cover"
              style={{
                backgroundImage: `url(/api/map/tile?dim=${dim}&rx=${rx}&rz=${rz})`,
              }}
            />
          </foreignObject>
        ))}
      {route ? (
        <>
          {route.geometry.map((segment, n) => (
            <polyline
              key={n}
              points={line(segment)}
              stroke="#f3e3c4"
              {...stroke}
            />
          ))}
          {routeStart(route.geometry, route.done / 100).map((segment, n) => (
            <polyline
              key={n}
              points={line(segment)}
              stroke="#e0574a"
              {...stroke}
            />
          ))}
        </>
      ) : (
        <image
          className="pixelated"
          href={`/map/ui/markers/${icon}.png`}
          x={x - size / 2}
          y={z - size / 2}
          width={size}
          height={size}
        />
      )}
    </svg>
  );
}

const MAP_LINK =
  "hover:bg-well rounded-btn inline-flex min-h-11 w-full items-center justify-center border border-(--btn-line) px-4 font-semibold text-(--btn-ink)";

export const mapHref = (markerId: string, back: string) =>
  `/map?m=${markerId}&back=${encodeURIComponent(back)}`;

/** "Where it is": the piece of the map with the way to the whole one, or a plain line without a place. */
export function PlaceCard({
  place,
  back,
  route,
}: {
  place: {
    id: string;
    name: string;
    icon: string;
    dim: Dim;
    x: number;
    z: number;
  } | null;
  back: string;
  route?: MiniMapProps["route"];
}) {
  if (!place) return <p className="text-ink-muted">Место не указано.</p>;
  return (
    <>
      <MiniMap
        {...place}
        label={`${route ? "Трасса" : "Место"} на карте: ${place.name}`}
        route={route}
      />
      <p className="font-medium break-words">{place.name}</p>
      <a href={mapHref(place.id, back)} className={MAP_LINK}>
        Открыть карту
      </a>
    </>
  );
}
