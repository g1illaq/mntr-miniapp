import { NextResponse } from "next/server";
import { loadLibrary } from "@/lib/library";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const items = await loadLibrary();
    return NextResponse.json({ items }, { headers: { "Cache-Control": "s-maxage=30, stale-while-revalidate=300" } });
  } catch (e) {
    console.error("library:", e);
    return NextResponse.json({ items: [], error: "Не удалось загрузить материалы" }, { status: 500 });
  }
}
