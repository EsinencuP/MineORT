import "server-only";
import { db } from "@/lib/supabase-admin";

/** Names to show for these users: the nickname, else the display name, else the Telegram name. */
export async function authorsOf(ids: string[]) {
  const map = new Map<
    string,
    { id: string; name: string; nick: string | null }
  >();
  if (ids.length === 0) return map;
  const [{ data: users }, { data: nicks }, { data: tgs }] = await Promise.all([
    db().from("users").select("id, display_name").in("id", ids),
    db()
      .from("minecraft_identities")
      .select("user_id, nickname")
      .in("user_id", ids)
      .in("binding_status", ["reserved", "confirmed"]),
    db()
      .from("telegram_identities")
      .select("user_id, username")
      .in("user_id", ids),
  ]);
  const nickOf = new Map(
    (nicks ?? []).map((n) => [n.user_id, n.nickname as string]),
  );
  const tgOf = new Map(
    (tgs ?? []).map((t) => [t.user_id, t.username as string | null]),
  );
  for (const u of users ?? []) {
    const nick = nickOf.get(u.id) ?? null;
    map.set(u.id as string, {
      id: u.id as string,
      nick,
      name:
        nick ?? (u.display_name as string | null) ?? tgOf.get(u.id) ?? "Игрок",
    });
  }
  return map;
}
