import type { Metadata } from "next";
import { ChronicleView } from "@/components/community/chronicle-view";
import { ErrorState } from "@/components/ui/states";
import {
  chronicleKinds,
  lastWeeks,
  listChronicle,
} from "@/lib/community/chronicle";
import { PageTitle } from "@/components/ui/page";
import { requireFlag } from "@/lib/flags";
import { safely } from "@/lib/safe";
import { getViewer } from "@/lib/social/viewer";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Хроника мира" };

export default async function ChroniclePage({
  searchParams,
}: PageProps<"/social/chronicle">) {
  await requireFlag("ff_p1a");
  const [sp, viewer] = await Promise.all([searchParams, getViewer()]);
  const kinds = chronicleKinds();
  const kind = kinds.find((k) => k === sp.kind) ?? null;
  const at = typeof sp.before === "string" ? Date.parse(sp.before) : NaN;
  const [page, weeks] = await Promise.all([
    safely(
      "chronicle",
      () =>
        listChronicle(
          viewer,
          kind ? [kind] : kinds,
          // as it came: the database counts microseconds, a Date would lose them
          at ? (sp.before as string) : null,
        ),
      null,
    ),
    safely("weeks", lastWeeks, []),
  ]);
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-8">
      {page ? (
        <ChronicleView {...page} kinds={kinds} kind={kind} weeks={weeks} />
      ) : (
        <>
          <PageTitle>Хроника мира</PageTitle>
          <div className="mt-5">
            <ErrorState description="Не удалось прочитать хронику. Попробуйте позже." />
          </div>
        </>
      )}
    </div>
  );
}
