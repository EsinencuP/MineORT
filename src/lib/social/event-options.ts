import "server-only";
import { safely } from "@/lib/safe";
import { db } from "@/lib/supabase-admin";
import { myMarkers } from "./builds";
import { calendarEnabled, guildOf } from "./events";

/** Projects the player leads: only their author may gather players for them. */
async function ownProjects(userId: string) {
  const { data, error } = await db()
    .from("projects")
    .select("id, title")
    .eq("author_id", userId)
    .in("status", ["recruiting", "in_progress"])
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw new Error(`own projects: ${error.message}`);
  return data.map((p) => ({ id: p.id as string, name: p.title as string }));
}

/** What the form of an event offers to choose from. A list that fails to load is simply empty. */
export async function eventFormOptions(userId: string) {
  if (!calendarEnabled()) return { markers: [], projects: [], inGuild: false };
  const [markers, projects, guild] = await Promise.all([
    safely("own markers", () => myMarkers(userId), []),
    safely("own projects", () => ownProjects(userId), []),
    safely("own guild", () => guildOf(userId), null),
  ]);
  return { markers, projects, inGuild: !!guild };
}
