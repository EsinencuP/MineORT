import { notFound, redirect } from "next/navigation";
import { ProgressView } from "@/components/community/progress-view";
import { Page } from "@/components/ui/page";
import { authorsOf } from "@/lib/social/authors";
import { safely } from "@/lib/safe";
import { featHolders, lookOfPlayer } from "@/lib/community/looks";
import {
  playerProgress,
  progressEnabled,
  seasonProgress,
} from "@/lib/community/progress";
import { getViewer } from "@/lib/social/viewer";

export const metadata = { title: "Достижения" };

export default async function ProgressPage({
  searchParams,
}: PageProps<"/dashboard/progress">) {
  if (!progressEnabled()) notFound();
  const viewer = await getViewer();
  if (!viewer.userId) redirect("/login?return_to=%2Fdashboard%2Fprogress");
  const [progress, look, holders, names, seasons] = await Promise.all([
    playerProgress(viewer.userId),
    lookOfPlayer(viewer.userId),
    safely("feat holders", featHolders, {}),
    authorsOf([viewer.userId]),
    seasonProgress(),
  ]);
  return (
    <Page feedback={await searchParams}>
      <ProgressView
        progress={progress}
        seasons={seasons}
        nick={names.get(viewer.userId)?.nick ?? null}
        look={look}
        holders={holders}
      />
    </Page>
  );
}
