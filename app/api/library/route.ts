import { NextResponse } from "next/server";
import { countFail } from "@/lib/alarm";
import type { LibraryItem } from "@/lib/types";
import { requireMember } from "@/lib/community-server";
import { loadLibrary } from "@/lib/library";

export const dynamic = "force-dynamic";

// Последний удачный список: его показываем, если база на время замолчала
let last: LibraryItem[] | null = null;

// Внутри тексты уроков, поэтому отдаем только участникам и не кешируем на общих серверах
export async function GET(req: Request) {
  const user = await requireMember(req);
  if (user instanceof NextResponse) return user;
  try {
    last = await loadLibrary();
    return NextResponse.json({ items: last }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    console.error("library:", e);
    countFail();
    if (last) return NextResponse.json({ items: last }, { headers: { "Cache-Control": "private, no-store" } });
    return NextResponse.json({ items: [], error: "Не удалось загрузить материалы" }, { status: 500 });
  }
}
