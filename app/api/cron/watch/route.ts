import { NextResponse } from "next/server";
import { tellSafa } from "@/lib/alarm";
import { callBot } from "@/lib/bot";
import { dbFail, fail } from "@/lib/community-server";
import { cronAllowed } from "@/lib/cron";
import { viewUrl } from "@/lib/media-s3";
import { getServiceClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

interface Health { name: string; fails: number; told: boolean; seen_at: string }
const SELF = "app", STEP = 5, GAP = 16; // база зовёт раз в 5 минут; три пропуска подряд значат, что миниап не отвечал
const CHECKS: Record<string, { bad: string; good: string }> = {
  files: {
    bad: "⚠️ <b>Видео и файлы уроков не открываются</b>\n\nХранилище Timeweb не отдаёт файлы. Сначала проверьте <b>баланс</b> в Timeweb Cloud: чаще всего причина в нём. Сам миниап работает.",
    good: "✅ <b>Видео и файлы снова открываются.</b>",
  },
  library: { bad: "⚠️ <b>Уроки не загружаются</b>\n\nБаза отвечает с ошибкой. Напишите Claude: «проверь миниап».", good: "✅ <b>Уроки снова загружаются.</b>" },
};

// Скачиваем начало настоящего файла урока: так видно и закончившийся баланс, и неверный ключ
async function filesOpen(): Promise<boolean> {
  const { data, error } = await getServiceClient().from("lessons").select("storage_path").like("storage_path", "tw/%").not("hidden", "is", true).order("id", { ascending: false }).limit(3);
  if (error) throw error;
  if (!data.length) return true;
  const answers = await Promise.all(data.map(async ({ storage_path }) => {
    try {
      const r = await fetch(await viewUrl(storage_path, 300), { headers: { Range: "bytes=0-99" }, signal: AbortSignal.timeout(12000), cache: "no-store" });
      await r.body?.cancel();
      return r.ok;
    } catch { return false; }
  }));
  return answers.some(Boolean); // один удалённый файл это не сбой хранилища
}
async function libraryOpens(): Promise<boolean> {
  const { count, error } = await getServiceClient().from("posts").select("id", { count: "exact", head: true });
  return !error && !!count;
}

// Вызывает расписание базы каждые 5 минут (v30_watch.sql)
export async function POST(req: Request) {
  if (!(await cronAllowed(req))) return fail("auth", 401);
  const db = getServiceClient();
  const { data, error } = await db.from("app_health").select("*");
  if (error) return dbFail("watch", error);
  const was = new Map((data as Health[]).map((h) => [h.name, h]));
  const now = new Date(), rows: Health[] = [], result: Record<string, boolean> = {};

  const self = was.get(SELF);
  let told = self?.told ?? false;
  if (!told) told = await tellSafa("✅ <b>Включена проверка миниапа</b>\n\nКаждые <b>5 минут</b> она смотрит, открываются ли уроки, видео и файлы. Если что-то сломается, я напишу вам сюда. Пока всё хорошо, сообщений не будет.");
  const away = self ? Math.round((now.getTime() - Date.parse(self.seen_at)) / 60_000) : 0;
  if (away >= GAP) await tellSafa(`ℹ️ <b>Миниап снова отвечает</b>\n\nДо этого он не отвечал примерно <b>${away - STEP} мин</b>.`);
  rows.push({ name: SELF, fails: 0, told, seen_at: now.toISOString() });

  const [files, library] = await Promise.all([filesOpen().catch(() => false), libraryOpens().catch(() => false)]);
  for (const [name, ok] of Object.entries({ files, library })) {
    result[name] = ok;
    const old = was.get(name), fails = ok ? 0 : (old?.fails ?? 0) + 1;
    let said = old?.told ?? false;
    // Одна неудача бывает случайной: пишем со второй подряд
    if (!ok && fails >= 2 && !said) said = await tellSafa(CHECKS[name].bad);
    if (ok && said) said = !(await tellSafa(CHECKS[name].good));
    rows.push({ name, fails, told: said, seen_at: now.toISOString() });
  }
  const saved = await db.from("app_health").upsert(rows, { onConflict: "name" });
  if (saved.error) return dbFail("watch", saved.error);
  const token = process.env.COMMUNITY_BOT_TOKEN;
  result.bot = !!token && (await callBot(token, "getMe").then((r) => r.ok, () => false));
  return NextResponse.json({ ...result, told });
}
