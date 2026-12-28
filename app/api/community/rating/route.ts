import { NextResponse } from "next/server";
import { ADMIN_IDS } from "@/lib/auth";
import { allRows } from "@/lib/all-rows";
import type { RatingState, RatingRow } from "@/lib/community";
import { cardOf, dbFail, requireMember, seenBy, type MemberRow } from "@/lib/community-server";
import { loadCourses } from "@/lib/library";
import { moscowMonth, rank, scoreMonths, sumScores, type ProgressRow, type ReadRow, type Score } from "@/lib/rating";
import { getServiceClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";
const TOP = 100;
const ZERO: Score = { points: 0, lessons: 0, notes: 0 };

function group<T extends { user_id: number }>(rows: T[]) {
  const map = new Map<number, T[]>();
  for (const r of rows) map.set(r.user_id, [...(map.get(r.user_id) || []), r]);
  return map;
}

export async function GET(req: Request) {
  const user = await requireMember(req);
  if (user instanceof NextResponse) return user;
  const db = getServiceClient();
  try {
    const [items, members, progress, reads] = await Promise.all([
      loadCourses(),
      allRows<MemberRow>((a, b) => db.from("members").select("*").order("id").range(a, b)),
      allRows<ProgressRow>((a, b) => db.from("lesson_progress").select("user_id, lesson_key, status, completed_at, note, note_at").order("user_id").order("lesson_key").range(a, b)),
      allRows<ReadRow>((a, b) => db.from("completed_materials").select("user_id, post_id, completed_at").order("user_id").order("post_id").range(a, b)),
    ]);
    if (!items.length) throw new Error("материалы не загрузились");
    const p = group(progress), r = group(reads);
    const people = seenBy(members, user.id).map((row) => {
      const { id, name, photo, mine } = cardOf(row, user.id);
      return { who: { id, name, photo, mine, team: ADMIN_IDS.includes(row.user_id) }, months: scoreMonths(items, p.get(row.user_id) || [], r.get(row.user_id) || []) };
    });

    const month = moscowMonth(Date.now());
    const [y, m] = month.split("-").map(Number);
    const prev = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
    const table = (pick: (months: Record<string, Score>) => Score): RatingRow[] =>
      rank(people.map((x) => ({ ...x.who, ...pick(x.months) }))).filter((x, i) => x.mine || (x.points > 0 && i < TOP));
    const idle = (pick: (months: Record<string, Score>) => Score) => people.filter((x) => !x.who.team && !pick(x.months).points).length;
    const mine = people.find((x) => x.who.mine)?.months || {};
    const state: RatingState = {
      month, prev,
      lists: { month: table((s) => s[month] || ZERO), prev: table((s) => s[prev] || ZERO), all: table((s) => sumScores(Object.values(s))) },
      idle: { month: idle((s) => s[month] || ZERO), prev: idle((s) => s[prev] || ZERO), all: idle((s) => sumScores(Object.values(s))) },
      mine: Object.fromEntries(Object.entries(mine).map(([k, s]) => [k, s.points])),
    };
    return NextResponse.json(state);
  } catch (e) {
    return dbFail("rating", e as { message: string });
  }
}
