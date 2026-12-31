import crypto from "crypto";
import { NextResponse } from "next/server";
import { allRows } from "@/lib/all-rows";
import { PLAN_UNTIL_HOUR, REPORT_UNTIL_HOUR, SPRINT_XP, SPRINTS } from "@/lib/community";
import { dbFail, fail } from "@/lib/community-server";
import { points } from "@/lib/gamification";
import { firstDay, sprintClock, type DayRow, type GoalRow } from "@/lib/rating";
import { getServiceClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
const APP_URL = "https://mntr-miniapp.vercel.app/next?sprint=1";
const MORNING = 9, EVENING = 21; // когда приходит расписание базы: окна открыты раньше, но в шесть утра не будим
const BATCH = 20; // Telegram принимает до 30 сообщений в секунду

// Ключ база создает сама (v7_reminders.sql) и прикладывает к вызову по расписанию. Снаружи таблица закрыта
async function allowed(req: Request): Promise<boolean> {
  const got = Buffer.from(req.headers.get("x-cron-key") || "");
  if (!got.length) return false;
  const { data } = await getServiceClient().from("app_keys").select("key").eq("name", "sprint_cron").maybeSingle<{ key: string }>();
  const want = Buffer.from(data?.key || "");
  return want.length > 0 && got.length === want.length && crypto.timingSafeEqual(got, want);
}

// Человек мог запустить любой из двух ботов: пишем от того, которого он не останавливал
async function send(chat: number, text: string): Promise<boolean> {
  for (const token of [process.env.COMMUNITY_BOT_TOKEN, process.env.BOT_TOKEN]) {
    if (!token) continue;
    try {
      const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: chat, text, reply_markup: { inline_keyboard: [[{ text: "Открыть спринт", web_app: { url: APP_URL } }]] } }),
      });
      if ((await r.json()).ok === true) return true;
    } catch { return false; } // ответа нет: сообщение могло уйти, второй раз не отправляем
  }
  return false;
}

// Вызывает расписание базы в 9:00 и 21:00 по Москве (supabase/migrations/v7_reminders.sql, v8_home_calendar.sql)
export async function POST(req: Request) {
  if (!(await allowed(req))) return fail("auth", 401);
  const { day, hour } = sprintClock();
  if (hour !== MORNING && hour !== EVENING) return NextResponse.json({ sent: 0, skipped: "hour" });
  const db = getServiceClient();
  const queue: { chat: number; text: string }[] = [];
  try {
    for (const s of SPRINTS.filter((x) => x.start <= day && day <= x.end)) {
      const [goals, rows] = await Promise.all([
        allRows<GoalRow>((a, b) => db.from("sprint_goals").select("*").eq("sprint", s.id).order("user_id").range(a, b)),
        allRows<DayRow>((a, b) => db.from("sprint_days").select("*").eq("sprint", s.id).eq("day", day).order("user_id").range(a, b)),
      ]);
      const today = new Map(rows.map((r) => [r.user_id, r]));
      for (const g of goals) {
        const row = today.get(g.user_id);
        let text = "";
        if (firstDay(s, g) > day) continue; // записался сегодня после утреннего окна
        if (hour === MORNING && !row?.in_time) text = `Доброе утро! План на день открыт до ${PLAN_UNTIL_HOUR}:00. Запишите пункты, это плюс ${points(SPRINT_XP.plan)}.`;
        if (hour === EVENING && row?.report == null) text = `Как прошёл день? Отчёт открыт до ${REPORT_UNTIL_HOUR}:00. Отметьте, что получилось.`;
        if (hour === EVENING && day === s.end && !g.outcome) text = `${text ? `${text}\n\n` : ""}Сегодня последний день спринта. Отметьте итог: плюс ${points(SPRINT_XP.finish)} при любом исходе.`;
        if (text) queue.push({ chat: g.user_id, text });
      }
    }
  } catch (e) { return dbFail("cron", e as { message: string }); }

  let sent = 0;
  for (let i = 0; i < queue.length; i += BATCH) {
    if (i) await new Promise((r) => setTimeout(r, 1000));
    sent += (await Promise.all(queue.slice(i, i + BATCH).map((q) => send(q.chat, q.text)))).filter(Boolean).length;
  }
  return NextResponse.json({ sent, failed: queue.length - sent });
}
