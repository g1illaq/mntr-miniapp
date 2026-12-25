import { NextResponse } from "next/server";
import { dbFail, fail, parseProfile, requireMember, stateOf, type MemberRow } from "@/lib/community-server";
import { getServiceClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export async function PUT(req: Request) {
  const user = await requireMember(req);
  if (user instanceof NextResponse) return user;
  const profile = parseProfile((await req.json().catch(() => null)) || {});
  if (!profile) return fail("fields", 400);
  const { data, error } = await getServiceClient()
    .from("members")
    .upsert(
      { user_id: user.id, username: user.username || null, photo: user.photo_url || null, profile, updated_at: new Date().toISOString() },
      { onConflict: "user_id" }
    )
    .select("*")
    .single<MemberRow>();
  return error ? dbFail("profile", error) : NextResponse.json(stateOf(user, data));
}

export async function DELETE(req: Request) {
  const user = await requireMember(req);
  if (user instanceof NextResponse) return user;
  const { error } = await getServiceClient().from("members").delete().eq("user_id", user.id);
  return error ? dbFail("profile", error) : NextResponse.json(stateOf(user, null));
}
