import type { CSSProperties, ReactNode } from "react";
import { phaseOf, skyLight } from "@/lib/site/world-time";

/**
 * The sky behind a picture of the world: the same hour as in the game now. While the server does
 * not say the time, it is the sky of the theme.
 */
export function Sky({
  time,
  className = "",
  children,
}: {
  /** Ticks of the world, null when they are not known. */
  time: number | null;
  className?: string;
  children: ReactNode;
}) {
  const light = time === null ? null : skyLight(time);
  return (
    <div
      data-phase={time === null ? undefined : phaseOf(time)}
      className={`sky relative isolate overflow-hidden ${className}`}
    >
      <span aria-hidden="true" className="sky-stars" />
      {light && (
        <span
          aria-hidden="true"
          className={light.moon ? "sky-moon" : "sky-sun"}
          style={
            {
              "--x": `${light.left}%`,
              "--y": `${light.top}%`,
            } as CSSProperties
          }
        />
      )}
      {["a", "b"].map((cloud) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={cloud}
          src={`/art/clouds-${cloud}.webp`}
          alt=""
          decoding="async"
          className={`sky-cloud sky-cloud-${cloud}`}
        />
      ))}
      {children}
    </div>
  );
}
