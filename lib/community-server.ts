import { NextResponse } from "next/server";
import { countFail } from "@/lib/alarm";
import { EDITOR_IDS, OWNER_IDS, userFromRequest, type TgUser } from "@/lib/auth";
import { grantOf } from "@/lib/grants";
import { inMainChat } from "@/lib/main-chat";
import { CHANNEL_OPENS, CHAT_OPENS, HIDDEN, OPEN_TO_ALL } from "@/lib/open";
import { getServiceClient } from "@/lib/supabase";
import { checkChannelMembership } from "@/lib/telegram";
import { paidNow, type PaymentRow } from "@/lib/tribute";
import {
  LIMITS, NOW, SEEK, SHOW, SPHERES, WAYS, levelFor, moscowToday,
  type CommunityState, type GoalPlan, type MemberCard, type MemberProfile,
} from "@/lib/community";

export interface MemberRow {
  id: number; user_id: number; username: string | null; photo: string | null;
  profile: MemberProfile; done: Record<string, number[]>; goals?: Record<string, string>; goal_plans?: Record<string, GoalPlan>; expert: boolean;
}

export const fail = (error: string, status: number) => NextResponse.json({ error }, { status });
// Подробности пишем в лог, наружу отдаем только код
export function dbFail(where: string, e: { message: string }) {
  console.error(`community/${where}:`, e.message);
  countFail();
  return fail("server", 503);
}

const checked = new Map<number, number>();
const MEMBER_TTL = 10 * 60 * 1000;
const unsure = new Set<number>(); // впустили во время сбоя Telegram: не запоминаем, в следующий раз проверим заново
// Этим аккаунтом Сафа смотрит приложение как человек со стороны: участие в канале не считаем, впускает оплата или главный чат
const AS_GUEST = [7276417797];

// Оплата из Tribute открывает приложение сама, вступать в канал для этого не нужно
async function hasPaid(userId: number): Promise<boolean> {
  const { data, error } = await getServiceClient().from("payments").select("subscription, period, expires_at").eq("user_id", userId).neq("period", "onetime").order("at", { ascending: false }).limit(50);
  if (error) throw new Error(error.message);
  return paidNow(data as Pick<PaymentRow, "subscription" | "period" | "expires_at">[]);
}

// Пускает оплата, главный чат или доступ, выданный вручную. Участие в чате и канале считаем, только если вручную ничего не выдавали:
// иначе дата, которую Сафа поставила участнику канала, ничего бы не закрывала
async function letIn(user: TgUser): Promise<boolean> {
  const grant = await grantOf(user);
  if (grant === "on") return true;
  const byChannel = EDITOR_IDS.includes(user.id) || (CHANNEL_OPENS && !grant && !AS_GUEST.includes(user.id));
  // Оплату знает наша база, поэтому сначала она: тому, кто оплатил, сбой Telegram не мешает
  if (await hasPaid(user.id)) return true;
  try {
    if (byChannel && (await checkChannelMembership(user.id))) return true;
    return CHAT_OPENS && !grant && (await inMainChat(user.id));
  } catch (e) {
    // Telegram не отвечает: у кого есть анкета, того мы уже впускали, он входит без проверки. Остальных просим повторить
    const { data, error } = await findMember(user.id);
    if (!error && data && !grant) { unsure.add(user.id); return true; }
    throw e;
  }
}

// Анкеты — личные данные: нужна проверенная подпись Telegram и участие в канале или оплаченная подписка
export async function requireMember(req: Request): Promise<TgUser | NextResponse> {
  const user = userFromRequest(req);
  if (!user?.verified) return fail("auth", 401);
  if ((OWNER_IDS.includes(user.id) && !AS_GUEST.includes(user.id)) || Date.now() - (checked.get(user.id) || 0) < MEMBER_TTL) return user;
  try {
    if (!(await letIn(user))) return fail("member", 403);
    // Пока новая версия на проверке, пускаем только людей из таблицы testers
    if (!OPEN_TO_ALL || (HIDDEN && !(await hasPaid(user.id)))) {
      const { data, error } = await getServiceClient().from("testers").select("user_id").eq("user_id", user.id).maybeSingle();
      if (error) return dbFail("testers", error);
      if (!data) return fail("closed", 403);
    }
  } catch (e) {
    return dbFail("access", e as { message: string });
  }
  if (!unsure.delete(user.id)) checked.set(user.id, Date.now());
  return user;
}

export function requireAdmin(req: Request): TgUser | NextResponse {
  const user = userFromRequest(req);
  if (!user?.verified) return fail("auth", 401);
  return EDITOR_IDS.includes(user.id) ? user : fail("admin", 403);
}

export const findMember = (userId: number) =>
  getServiceClient().from("members").select("*").eq("user_id", userId).maybeSingle<MemberRow>();

export function stateOf(user: TgUser, row: MemberRow | null): CommunityState {
  return {
    today: moscowToday(),
    username: user.username || "",
    profile: row?.profile ?? null,
    done: row?.done ?? {},
    goals: row?.goals ?? {},
    plans: row?.goal_plans ?? {},
    level: row ? levelFor(row.done, row.expert) : 0,
  };
}

const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const pick = (v: unknown, allowed: string[]) => (Array.isArray(v) ? allowed.filter((a) => v.includes(a)) : []);

export function parseProfile(b: Record<string, unknown>): MemberProfile | null {
  const p: MemberProfile = {
    name: text(b.name, LIMITS.name), city: text(b.city, LIMITS.city), job: text(b.job, LIMITS.job), project: text(b.project, LIMITS.project),
    question: text(b.question, LIMITS.question), help: text(b.help, LIMITS.help), exp: text(b.exp, LIMITS.exp), goal: text(b.goal, LIMITS.goal),
    now: NOW.includes(b.now as string) ? (b.now as string) : "",
    spheres: pick(b.spheres, SPHERES), ways: pick(b.ways, WAYS), seek: pick(b.seek, SEEK), show: pick(b.show, SHOW),
  };
  return b.consent === true && p.name && p.city && p.job && p.question && p.help ? p : null;
}

// Кого не видят другие участники: ни в «Людях», ни в рейтинге, ни в спринте, ни под заметками. Себя такой человек видит, админка показывает всех.
// Сафа попросила 29 декабря
const UNSEEN = [172575833];
export const seenBy = (rows: MemberRow[], viewer: number) => rows.filter((r) => r.user_id === viewer || !UNSEEN.includes(r.user_id));

// Что видят другие: цель не показываем никому, остальное — по выбору участника
export function cardOf(row: MemberRow, viewer: number): MemberCard {
  const { goal: _goal, show, ...p } = row.profile;
  void _goal;
  const on = (k: string) => show.includes(k);
  return {
    ...p,
    city: on("Город") ? p.city : "",
    project: on("Проект") ? p.project : "",
    username: on("Telegram") ? row.username || "" : "",
    photo: on("Фото") ? row.photo || "" : "",
    id: row.id, level: levelFor(row.done, row.expert), mine: row.user_id === viewer,
  };
}
