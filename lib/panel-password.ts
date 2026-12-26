import crypto from "crypto";
import { promisify } from "util";
import { getServiceClient } from "@/lib/supabase";

// Пароль задаёт сама Сафа в админке. Храним только отпечаток с солью, узнать по нему пароль нельзя
const NAME = "panel_password";
const TRIES = 10, WINDOW = 15 * 60 * 1000;
const scrypt = promisify(crypto.scrypt) as (p: string, salt: string, len: number) => Promise<Buffer>;

export async function setPassword(password: string) {
  const salt = crypto.randomBytes(16).toString("hex");
  const key = `${salt}:${(await scrypt(password, salt, 64)).toString("hex")}`;
  const { error } = await getServiceClient().from("app_keys").upsert({ name: NAME, key }, { onConflict: "name" });
  if (error) throw error;
}

// Попытку записываем до проверки, чтобы много запросов сразу не обошли предел
export async function checkPassword(password: string): Promise<"ok" | "wrong" | "wait"> {
  const db = getServiceClient();
  const put = await db.from("panel_attempts").insert({ at: new Date().toISOString() });
  if (put.error) throw put.error;
  const tries = await db.from("panel_attempts").select("id", { count: "exact", head: true }).gte("at", new Date(Date.now() - WINDOW).toISOString());
  if (tries.error) throw tries.error;
  if ((tries.count ?? 0) > TRIES) return "wait";
  const { data, error } = await db.from("app_keys").select("key").eq("name", NAME).maybeSingle<{ key: string }>();
  if (error) throw error;
  const [salt, hash] = (data?.key || "").split(":");
  if (!salt || !hash) return "wrong";
  if (!crypto.timingSafeEqual(Buffer.from(hash, "hex"), await scrypt(password, salt, 64))) return "wrong";
  await db.from("panel_attempts").delete().gt("id", 0);
  return "ok";
}
