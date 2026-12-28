"use client";

import { useState } from "react";

/** The pictures of a build: a large one and a row of the others. */
export function Stage({
  images,
  title,
}: {
  images: { src: string; thumb: string }[];
  title: string;
}) {
  const [at, setAt] = useState(0);
  const now = images[Math.min(at, images.length - 1)];
  if (!now) return null;
  return (
    <div>
      <a href={now.src} target="_blank" rel="noreferrer" className="block">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={now.src}
          alt={`${title}, кадр ${at + 1} из ${images.length}`}
          className="bg-well aspect-video w-full rounded-(--radius-card) object-cover"
        />
      </a>
      {images.length > 1 && (
        <div className="mt-2.5 flex gap-2.5 overflow-x-auto pb-1">
          {images.map((image, n) => (
            <button
              key={image.src}
              type="button"
              aria-pressed={n === at}
              aria-label={`Кадр ${n + 1}`}
              onClick={() => setAt(n)}
              className="rounded-btn aria-pressed:border-brand-500 shrink-0 overflow-hidden border-2 border-transparent"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={image.thumb}
                alt=""
                className="h-15 w-23 object-cover"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
