import { redirect } from "next/navigation";
import { requireFlag } from "@/lib/flags";

/** Projects are listed among the plans; what an action answered goes along. */
export default async function ProjectsPage({
  searchParams,
}: PageProps<"/social/projects">) {
  await requireFlag("ff_p1a");
  const sp = await searchParams;
  const q = new URLSearchParams({
    show: sp.mine === "1" ? "mine" : "projects",
  });
  for (const key of ["ok", "error"])
    if (typeof sp[key] === "string") q.set(key, sp[key]);
  redirect(`/social/calendar?${q}`);
}
