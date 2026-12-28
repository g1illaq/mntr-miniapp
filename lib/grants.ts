import type { TgUser } from "@/lib/auth";
import { moscowToday, parseWho } from "@/lib/community";
import { getServiceClient } from "@/lib/supabase";

export interface GrantRow { id: number; user_id: number | null; username: string | null; until: string; note: string; updated_at: string }

// Доступ, выданный вручную. on: действует, off: срок вышел или доступ закрыли, null: вручную не выдавали
export async function grantOf(user: TgUser): Promise<"on" | "off" | null> {
  const db = getServiceClient(), who = parseWho(user.username), name = who && "username" in who ? who.username : null;
  const { data, error } = await db.from("access_grants").select("id,user_id,username,until,note,updated_at")
    .or([`user_id.eq.${user.id}`, ...(name ? [`and(user_id.is.null,username.eq.${name})`] : [])].join(","))
    .order("updated_at", { ascending: false });
  if (error) throw new Error(error.message);
  const rows = data as GrantRow[], row = rows[0];
  if (!row) return null;
  // @username можно сменить или отдать другому, поэтому при первом входе привязываем доступ к номеру аккаунта
  if (row.user_id === null && !rows.some((r) => r.user_id !== null)) {
    const bound = await db.from("access_grants").update({ user_id: user.id }).eq("id", row.id).is("user_id", null);
    if (bound.error) throw new Error(bound.error.message);
  }
  return row.until >= moscowToday() ? "on" : "off";
}
