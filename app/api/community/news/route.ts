import { NextResponse } from "next/server";
import { allRows } from "@/lib/all-rows";
import { EDITOR_IDS } from "@/lib/auth";
import { POST_NEWS, type NewsState, type NewsStatus } from "@/lib/community";
import { cardOf, dbFail, fail, findMember, requireMember, type MemberRow } from "@/lib/community-server";
import { getServiceClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";
const APP_URL = "https://mntr-miniapp.vercel.app/next?news=1";
interface Row { id: number; user_id: number; text: string; status: NewsStatus; created_at: string; published_at: string | null }

// Одобренные видят все. Остальные видит только автор, а ждущие решения ещё и редактор
async function stateFor(userId: number): Promise<NewsState> {
  const db = getServiceClient(), admin = EDITOR_IDS.includes(userId);
  const [rows, members] = await Promise.all([
    allRows<Row>((a, b) => db.from("community_news").select("*").order("id").range(a, b)),
    allRows<MemberRow>((a, b) => db.from("members").select("*").order("id").range(a, b)),
  ]);
  const cards = new Map(members.map((x) => [x.user_id, cardOf(x, userId)]));
  const list = rows
    .filter((r) => r.status === "published" || r.user_id === userId || (admin && r.status === "pending"))
    .map((r) => {
      const card = cards.get(r.user_id);
      return { id: r.id, text: r.text, status: r.status, at: r.published_at || r.created_at, name: card?.name || "Участник", photo: card?.photo || "", mine: r.user_id === userId };
    })
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at) || b.id - a.id);
  return { admin, list };
}

// Новость уже сохранена, поэтому сбой Telegram не мешает: она всё равно ждёт в приложении
async function notify(name: string, text: string) {
  await Promise.all(EDITOR_IDS.map((chat_id) =>
    fetch(`https://api.telegram.org/bot${process.env.BOT_TOKEN}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(8000),
      body: JSON.stringify({
        chat_id, link_preview_options: { is_disabled: true },
        text: `Новость на одобрение\nПредлагает: ${name}\n\n${text.length > 700 ? `${text.slice(0, 700)}…` : text}\n\nПока вы не одобрите, другие участники её не видят.`,
        reply_markup: { inline_keyboard: [[{ text: "Посмотреть и решить", web_app: { url: APP_URL } }]] },
      }),
    }).then((r) => r.json()).then((j) => { if (!j.ok) console.error("community/news: уведомление не доставлено"); }).catch(() => console.error("community/news: Telegram недоступен"))
  ));
}

export async function GET(req: Request) {
  const user = await requireMember(req);
  if (user instanceof NextResponse) return user;
  try { return NextResponse.json(await stateFor(user.id)); } catch (e) { return dbFail("news", e as { message: string }); }
}

export async function POST(req: Request) {
  const user = await requireMember(req);
  if (user instanceof NextResponse) return user;
  const b = (await req.json().catch(() => null)) as { action?: unknown; text?: unknown; id?: unknown } | null;
  const db = getServiceClient(), admin = EDITOR_IDS.includes(user.id), now = new Date().toISOString();
  const text = typeof b?.text === "string" ? b.text.trim().slice(0, POST_NEWS.max) : "";
  try {
    if (b?.action === "add") {
      if (text.length < POST_NEWS.min) return fail("short", 400);
      const member = await findMember(user.id);
      if (member.error) throw member.error;
      if (!member.data) return fail("profile", 409);
      if (!admin) {
        const { count, error } = await db.from("community_news").select("id", { count: "exact", head: true })
          .eq("user_id", user.id).gte("created_at", new Date(Date.now() - 86400000).toISOString());
        if (error) throw error;
        if ((count || 0) >= POST_NEWS.day) return fail("news", 409);
      }
      const { error } = await db.from("community_news").insert(admin ? { user_id: user.id, text, status: "published", published_at: now } : { user_id: user.id, text, status: "pending" });
      if (error) throw error;
      if (!admin) await notify(member.data.profile.name, text);
      return NextResponse.json(await stateFor(user.id));
    }
    if (typeof b?.id !== "number") return fail("fields", 400);
    if (b.action === "approve" || b.action === "decline") {
      if (!admin) return fail("admin", 403);
      if (b.action === "approve" && text.length < POST_NEWS.min) return fail("short", 400);
      const { error } = await db.from("community_news")
        .update(b.action === "approve" ? { status: "published", published_at: now, text } : { status: "declined" })
        .eq("id", b.id).eq("status", "pending");
      if (error) throw error;
    } else if (b.action === "delete") {
      const q = db.from("community_news").delete().eq("id", b.id);
      const { error } = await (admin ? q : q.eq("user_id", user.id));
      if (error) throw error;
    } else return fail("fields", 400);
    return NextResponse.json(await stateFor(user.id));
  } catch (e) { return dbFail("news", e as { message: string }); }
}
