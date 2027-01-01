import crypto from "crypto";
import { getServiceClient } from "@/lib/supabase";

// Ключ база создает сама (v7_reminders.sql) и прикладывает к вызову по расписанию. Снаружи таблица закрыта
export async function cronAllowed(req: Request): Promise<boolean> {
  const got = Buffer.from(req.headers.get("x-cron-key") || "");
  if (!got.length) return false;
  const { data } = await getServiceClient().from("app_keys").select("key").eq("name", "sprint_cron").maybeSingle<{ key: string }>();
  const want = Buffer.from(data?.key || "");
  return want.length > 0 && got.length === want.length && crypto.timingSafeEqual(got, want);
}
