import { allRows } from "@/lib/all-rows";
import type { MemberRow } from "@/lib/community-server";
import type { DayRow, Extra, GoalRow } from "@/lib/rating";
import { getServiceClient } from "@/lib/supabase";

type Owned<T> = T & { user_id: number };
// Находки, вопросы к созвонам и спринты для подсчёта баллов: по всем участникам или по одному
export async function loadExtra(userId?: number): Promise<(member: MemberRow | null) => Extra> {
  const db = getServiceClient();
  const all = <T extends { user_id: number }>(table: string, columns: string, order: string) =>
    allRows<T>((a, b) => {
      const q = db.from(table).select(columns), rows = userId === undefined ? q : q.eq("user_id", userId);
      return order.split(",").reduce((x, c) => x.order(c), rows).range(a, b).returns<T[]>();
    });
  const [questions, tips, sprints, days] = await Promise.all([
    all<Owned<Extra["questions"][number]>>("call_questions", "user_id, call_date, created_at", "id"),
    all<Owned<Extra["tips"][number]>>("chat_tips", "user_id, created_at", "id"),
    all<GoalRow>("sprint_goals", "*", "user_id,sprint"),
    all<DayRow>("sprint_days", "*", "user_id,sprint,day"),
  ]);
  const by = <T extends { user_id: number }>(rows: T[]) => {
    const map = new Map<number, T[]>();
    for (const r of rows) { const l = map.get(r.user_id); if (l) l.push(r); else map.set(r.user_id, [r]); }
    return map;
  };
  const q = by(questions), t = by(tips), s = by(sprints), d = by(days);
  return (member) => {
    const id = member?.user_id ?? userId ?? 0;
    return { member, questions: q.get(id) || [], tips: t.get(id) || [], sprints: s.get(id) || [], days: d.get(id) || [] };
  };
}
