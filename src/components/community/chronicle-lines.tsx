import Link from "next/link";
import { CHRONICLE_KINDS, type ChronicleLine } from "@/lib/community/chronicle";

/** Lines of the chronicle in one frame: what happened, who did it, the way to it. */
export function ChronicleLines({ lines }: { lines: ChronicleLine[] }) {
  return (
    <ul className="border-line bg-surface divide-line rounded-card divide-y border">
      {lines.map((l) => (
        <li key={`${l.kind}:${l.href}`}>
          <Link
            href={l.href}
            className="hover:bg-well flex min-h-14 items-center gap-3 px-4 py-2.5"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`/map/ui/markers/${CHRONICLE_KINDS[l.kind].icon}.png`}
              alt=""
              width={28}
              height={28}
              className="pixelated shrink-0"
            />
            <span className="min-w-0">
              <b className="block font-semibold break-words">{l.title}</b>
              <span className="text-ink-muted block text-sm break-words">
                {CHRONICLE_KINDS[l.kind].note}
                {l.who && `, ${l.who}`}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
