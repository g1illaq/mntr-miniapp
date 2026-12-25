import { NextResponse } from "next/server";
import { getServiceClient } from "@/lib/supabase";
import { signedUserId } from "@/lib/auth";

export async function POST(req: Request) {
  const userId = signedUserId(req);
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { postId } = await req.json();
  if (!postId) return NextResponse.json({ error: "Missing params" }, { status: 400 });
  const db = getServiceClient();
  await db
    .from("completed_materials")
    .upsert({ user_id: userId, post_id: Number(postId) }, { onConflict: "user_id,post_id" });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const userId = signedUserId(req);
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { postId } = await req.json();
  if (!postId) return NextResponse.json({ error: "Missing params" }, { status: 400 });
  const db = getServiceClient();
  await db.from("completed_materials").delete().eq("user_id", userId).eq("post_id", Number(postId));
  return NextResponse.json({ ok: true });
}
