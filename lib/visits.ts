import { getServiceClient } from "@/lib/supabase";

export interface VisitRow { user_id: number; source: string; username: string | null; name: string; first_at: string; last_at: string }
export interface BotUser { id: number; username?: string; first_name?: string; last_name?: string }

// Метка из ссылки t.me/mntrcomm_bot?start=метка. Пусто: обычная ссылка. null: это не «Старт»
export function sourceOf(text: string): string | null {
  const found = text.trim().match(/^\/start(?:@\w+)?(?:\s+([\w-]{1,64}))?$/i);
  return found ? (found[1] || "").toLowerCase() : null;
}

// Повторный «Старт» по той же ссылке новой строки не даёт: first_at остаётся, обновляется last_at
export async function saveVisit(user: BotUser, source: string): Promise<void> {
  const { error } = await getServiceClient().from("bot_visits").upsert({
    user_id: user.id, source, username: user.username || null, last_at: new Date().toISOString(),
    name: [user.first_name, user.last_name].filter(Boolean).join(" ").slice(0, 120),
  }, { onConflict: "user_id,source" });
  if (error) console.error("bot: визит не записан", error.message);
}
