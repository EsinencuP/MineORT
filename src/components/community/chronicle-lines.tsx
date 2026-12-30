import { RowLink, RowList } from "@/components/ui/row";
import { CHRONICLE_KINDS, type ChronicleLine } from "@/lib/community/chronicle";

/** Lines of the chronicle in one frame: what happened, who did it, the way to it. */
export function ChronicleLines({ lines }: { lines: ChronicleLine[] }) {
  return (
    <RowList>
      {lines.map((l) => (
        <li key={`${l.kind}:${l.at}:${l.title}`}>
          <RowLink
            href={l.href}
            icon={CHRONICLE_KINDS[l.kind].icon}
            title={l.title}
            note={`${CHRONICLE_KINDS[l.kind].note}${l.who ? `, ${l.who}` : ""}`}
          />
        </li>
      ))}
    </RowList>
  );
}
