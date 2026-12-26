import { NextResponse } from "next/server";
import { allRows } from "@/lib/all-rows";
import { ADMIN_IDS } from "@/lib/auth";
import { moscowToday, QUESTION, type QuestionsState } from "@/lib/community";
import { dbFail, fail, findMember, requireMember, type MemberRow } from "@/lib/community-server";
import { loadEvents } from "@/lib/events";
import { getServiceClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";
interface Row { id: number; user_id: number; call_date: string; text: string }

// Участник видит свои вопросы, команда все и с именами
async function stateFor(userId: number): Promise<QuestionsState> {
  const db = getServiceClient(), team = ADMIN_IDS.includes(userId);
  const rows = await allRows<Row>((a, b) => {
    const q = db.from("call_questions").select("*").order("id").range(a, b);
    return team ? q : q.eq("user_id", userId);
  });
  const members = team && rows.length ? await allRows<MemberRow>((a, b) => db.from("members").select("*").order("id").range(a, b)) : [];
  const names = new Map(members.map((x) => [x.user_id, x.profile.name]));
  return { team, list: rows.map((r) => ({ id: r.id, date: r.call_date, text: r.text, name: names.get(r.user_id) || "", mine: r.user_id === userId })) };
}

export async function GET(req: Request) {
  const user = await requireMember(req);
  if (user instanceof NextResponse) return user;
  try { return NextResponse.json(await stateFor(user.id)); } catch (e) { return dbFail("questions", e as { message: string }); }
}

export async function POST(req: Request) {
  const user = await requireMember(req);
  if (user instanceof NextResponse) return user;
  const b = (await req.json().catch(() => null)) as { action?: string; date?: string; text?: unknown; id?: unknown } | null;
  const db = getServiceClient();
  try {
    if (b?.action === "delete") {
      if (typeof b.id !== "number") return fail("fields", 400);
      const { error } = await db.from("call_questions").delete().eq("id", b.id).eq("user_id", user.id); // только свой
      if (error) throw error;
      return NextResponse.json(await stateFor(user.id));
    }
    const text = typeof b?.text === "string" ? b.text.trim().slice(0, QUESTION.max) : "";
    const call = (await loadEvents()).find((e) => e.call && e.date === b?.date);
    if (!call || text.length < QUESTION.min) return fail("fields", 400);
    if (call.date < moscowToday()) return fail("closed", 409);
    const member = await findMember(user.id);
    if (member.error) throw member.error;
    if (!member.data) return fail("profile", 409);
    const mine = (await stateFor(user.id)).list.filter((q) => q.mine && q.date === call.date);
    if (mine.length >= QUESTION.each) return fail("many", 409);
    const { error } = await db.from("call_questions").insert({ user_id: user.id, call_date: call.date, text });
    if (error) throw error;
    return NextResponse.json(await stateFor(user.id));
  } catch (e) { return dbFail("questions", e as { message: string }); }
}
