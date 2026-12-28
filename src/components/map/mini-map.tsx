import type { Dim } from "@/lib/map/dims";

const REGION = 512;

/**
 * A still piece of the Atlas map around a point: the same pictures of regions, one block to a pixel.
 * A region nobody has explored simply stays dark.
 */
export function MiniMap({
  dim,
  x,
  z,
  icon,
  label,
}: {
  dim: Dim;
  x: number;
  z: number;
  icon: string;
  label: string;
}) {
  const from = (v: number) => Math.floor((v - 170) / REGION);
  const to = (v: number) => Math.floor((v + 170) / REGION);
  const regions: { rx: number; rz: number }[] = [];
  for (let rz = from(z); rz <= to(z); rz++)
    for (let rx = from(x); rx <= to(x); rx++) regions.push({ rx, rz });
  return (
    <div
      role="img"
      aria-label={`Место на карте: ${label}`}
      className="rounded-btn relative h-44 overflow-hidden bg-[#1d2521]"
    >
      {regions.map(({ rx, rz }) => (
        <div
          key={`${rx}:${rz}`}
          className="pixelated absolute size-[512px]"
          style={{
            left: `calc(50% + ${rx * REGION - x}px)`,
            top: `calc(50% + ${rz * REGION - z}px)`,
            backgroundImage: `url(/api/map/tile?dim=${dim}&rx=${rx}&rz=${rz})`,
          }}
        />
      ))}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`/map/ui/markers/${icon}.png`}
        alt=""
        width={48}
        height={48}
        className="pixelated absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2"
      />
    </div>
  );
}

/** "Where it is": the piece of the map with the way to the whole one, or a plain line without a place. */
export function PlaceCard({
  place,
  back,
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
}) {
  if (!place) return <p className="text-ink-muted">Место не указано.</p>;
  return (
    <>
      <MiniMap {...place} label={place.name} />
      <p className="font-medium break-words">{place.name}</p>
      <a
        href={`/map?m=${place.id}&back=${encodeURIComponent(back)}`}
        className="hover:bg-well rounded-btn inline-flex min-h-11 w-full items-center justify-center border border-(--btn-line) px-4 font-semibold text-(--btn-ink)"
      >
        Открыть карту
      </a>
    </>
  );
}
