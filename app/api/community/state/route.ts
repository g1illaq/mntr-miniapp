import { NextResponse } from "next/server";
import { dbFail, findMember, requireMember, stateOf } from "@/lib/community-server";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const user = await requireMember(req);
  if (user instanceof NextResponse) return user;
  const { data, error } = await findMember(user.id);
  return error ? dbFail("state", error) : NextResponse.json(stateOf(user, data));
}
