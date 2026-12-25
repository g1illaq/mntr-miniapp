import { NextResponse } from "next/server";
import { requireMember } from "@/lib/community-server";
import { loadLibrary } from "@/lib/library";

export const dynamic = "force-dynamic";

// Внутри тексты уроков, поэтому отдаем только участникам и не кешируем на общих серверах
export async function GET(req: Request) {
  const user = await requireMember(req);
  if (user instanceof NextResponse) return user;
  try {
    return NextResponse.json({ items: await loadLibrary() }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    console.error("library:", e);
    return NextResponse.json({ items: [], error: "Не удалось загрузить материалы" }, { status: 500 });
  }
}
