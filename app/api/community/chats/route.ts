import { NextResponse } from "next/server";
import { CHAT_LINKS, type ChatLinks } from "@/lib/community";
import { dbFail, fail, requireAdmin, requireMember } from "@/lib/community-server";
import { getServiceClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";

async function links() {
  const { data, error } = await getServiceClient().from("chat_links").select("name,url").returns<{ name: string; url: string }[]>();
  if (error) return dbFail("chats", error);
  return NextResponse.json(Object.fromEntries((data || []).filter((r) => CHAT_LINKS.some((c) => c.key === r.name)).map((r) => [r.name, r.url])) satisfies ChatLinks);
}

export async function GET(req: Request) {
  const user = await requireMember(req);
  return user instanceof NextResponse ? user : links();
}

// Ссылки меняет только тот, кто управляет материалами
export async function POST(req: Request) {
  const user = requireAdmin(req);
  if (user instanceof NextResponse) return user;
  const b = (await req.json().catch(() => null)) as { name?: unknown; url?: unknown } | null;
  const name = CHAT_LINKS.find((c) => c.key === b?.name)?.key, url = typeof b?.url === "string" ? b.url.trim() : "";
  if (!name || !/^https:\/\/t\.me\/[\w+/-]{3,100}$/.test(url)) return fail("link", 400);
  const { error } = await getServiceClient().from("chat_links").upsert({ name, url }, { onConflict: "name" });
  return error ? dbFail("chats", error) : links();
}
