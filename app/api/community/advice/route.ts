import crypto from "crypto";
import { NextResponse } from "next/server";
import { aiAdvice, aiReady, factsOf, ruleAdvice, type AdviceRow } from "@/lib/advice";
import { allRows } from "@/lib/all-rows";
import { moscowToday, type Advice } from "@/lib/community";
import { dbFail, findMember, requireMember } from "@/lib/community-server";
import { loadCourses } from "@/lib/library";
import type { ReadRow } from "@/lib/rating";
import { loadExtra } from "@/lib/rating-extra";
import { getServiceClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
const TRIES = 3; // столько раз в сутки участник может получить новый совет от ИИ
interface Saved { day: string; facts: string; tries: number; body: Advice | null }

export async function GET(req: Request) {
  const user = await requireMember(req);
  if (user instanceof NextResponse) return user;
  const db = getServiceClient(), today = moscowToday();
  try {
    const [items, member, progress, reads, extra] = await Promise.all([
      loadCourses(), findMember(user.id),
      allRows<AdviceRow>((a, b) => db.from("lesson_progress").select("*").eq("user_id", user.id).order("lesson_key").range(a, b)),
      allRows<ReadRow>((a, b) => db.from("completed_materials").select("user_id,post_id,completed_at").eq("user_id", user.id).order("post_id").range(a, b)),
      loadExtra(user.id),
    ]);
    if (member.error) throw member.error;
    const f = factsOf(items, member.data, progress, reads, extra(member.data), today), rules = ruleAdvice(f);
    // Без анкеты нет и согласия на обработку данных, поэтому в ИИ ничего не отправляем
    if (!aiReady() || !member.data) return NextResponse.json(rules);

    const facts = crypto.createHash("sha256").update(JSON.stringify([f.goal, f.measure, f.deadline, f.tasksDone, f.tasksAll, f.late, f.thisWeek])).digest("hex");
    const saved = await db.from("advice").select("day,facts,tries,body").eq("user_id", user.id).maybeSingle<Saved>();
    if (saved.error) throw saved.error;
    const old = saved.data?.day === today ? saved.data : null;
    if (old?.body && old.facts === facts) return NextResponse.json(old.body);
    if ((old?.tries || 0) >= TRIES) return NextResponse.json(rules);

    // Попытку записываем до запроса: сбой ИИ не должен превращаться в бесконечные платные повторы
    const row = { user_id: user.id, day: today, facts, tries: (old?.tries || 0) + 1 };
    const before = await db.from("advice").upsert({ ...row, body: null }, { onConflict: "user_id" });
    if (before.error) throw before.error;
    let body: Advice;
    try { body = await aiAdvice(f); } catch (e) {
      console.error("community/advice:", (e as Error).message);
      return NextResponse.json(rules);
    }
    const after = await db.from("advice").upsert({ ...row, body }, { onConflict: "user_id" });
    if (after.error) console.error("community/advice:", after.error.message);
    return NextResponse.json(body);
  } catch (e) { return dbFail("advice", e as { message: string }); }
}
