import { notFound, redirect } from "next/navigation";
import { ProgressView } from "@/components/community/progress-view";
import { Page } from "@/components/ui/page";
import {
  playerProgress,
  progressEnabled,
  seasonProgress,
} from "@/lib/community/progress";
import { getViewer } from "@/lib/social/viewer";

export const metadata = { title: "Достижения" };

export default async function ProgressPage() {
  if (!progressEnabled()) notFound();
  const viewer = await getViewer();
  if (!viewer.userId) redirect("/login?return_to=%2Fdashboard%2Fprogress");
  const [progress, seasons] = await Promise.all([
    playerProgress(viewer.userId),
    seasonProgress(),
  ]);
  return (
    <Page
      crumbs={[
        { label: "Личный кабинет", href: "/dashboard" },
        { label: "Достижения" },
      ]}
    >
      <ProgressView progress={progress} seasons={seasons} />
    </Page>
  );
}
