import { skinFor } from "@/lib/avatar";
import { CLOTHES } from "./figure-art";

/** The player from the front, twice as high as `width` in px. */
export function Figure({
  nick,
  width,
  label,
}: {
  nick?: string | null;
  width: number;
  /** Left out where the text next to it says the same. */
  label?: string;
}) {
  const skin = skinFor(nick) ?? "steve";
  const c = CLOTHES[skin];
  return (
    <svg
      viewBox="0 0 16 32"
      width={width}
      height={width * 2}
      shapeRendering="crispEdges"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className="shrink-0"
    >
      {/* legs */}
      <path fill={c.legs} d="M4 20h8v9H4z" />
      <path fill={c.dark} d="M7 21h2v8H7zM4 27h1v2H4zM11 25h1v4h-1z" />
      <path fill={c.shoes} d="M4 29h8v3H4z" />
      <path fill={c.dark} d="M8 29h0.5v3H8z" />
      {/* arms: a sleeve and a hand */}
      <path fill={c.skin} d="M0 8h4v12H0zM12 8h4v12h-4z" />
      <path fill={c.shade} d="M0 18h4v2H0zM12 18h4v2h-4zM15 12h1v6h-1z" />
      <path fill={c.shirt} d="M0 8h4v5H0zM12 8h4v5h-4z" />
      <path fill={c.fold} d="M3 9h1v4H3zM12 9h1v4h-1zM0 12h3v1H0z" />
      {/* body */}
      <path fill={c.shirt} d="M4 8h8v12H4z" />
      <path fill={c.skin} d="M7 8h2v1H7z" />
      <path fill={c.fold} d="M4 18h8v2H4zM6 12h1v3H6zM10 14h1v3h-1z" />
      <image
        href={`/avatars/${skin}.png`}
        x={4}
        width={8}
        height={8}
        style={{ imageRendering: "pixelated" }}
      />
    </svg>
  );
}
