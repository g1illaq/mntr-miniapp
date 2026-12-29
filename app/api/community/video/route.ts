import { splitSize } from "@/lib/parts";
import { NextResponse } from "next/server";
import { dbFail, fail, requireMember } from "@/lib/community-server";
import { isPlayable, type LessonRow } from "@/lib/library";
import { getServiceClient } from "@/lib/supabase";
import { isS3, viewUrl } from "@/lib/media-s3";
import { LINK_TTL, mediaLink } from "@/lib/video";

export const dynamic = "force-dynamic";

// Где лежит видео урока: { embed } — встроенный плеер, { src } — ссылка на файл на несколько часов
export async function GET(req: Request) {
  const user = await requireMember(req);
  if (user instanceof NextResponse) return user;
  const id = Number(new URL(req.url).searchParams.get("id"));
  const db = getServiceClient();
  const { data, error } = await db.from("lessons").select("*").eq("id", id || 0).maybeSingle<LessonRow>();
  if (error) return dbFail("video", error);
  if (!data || data.hidden || !isPlayable(data)) return fail("empty", 404);

  // Остальные видео урока всегда лежат в Timeweb
  const more = data.clips?.length ? { clips: await Promise.all(data.clips.map((c) => viewUrl(c.path, LINK_TTL))) } : {};
  if (data.video_url) return NextResponse.json({ embed: data.video_url });
  if (data.storage_path) {
    if (isS3(data.storage_path)) return NextResponse.json({ src: await viewUrl(data.storage_path, LINK_TTL), ...more });
    if (splitSize(data.storage_path)) return NextResponse.json({ src: mediaLink(data.id), ...more });
    const link = await db.storage.from("lessons").createSignedUrl(data.storage_path, LINK_TTL);
    return link.error ? dbFail("video", link.error) : NextResponse.json({ src: link.data.signedUrl, ...more });
  }
  return NextResponse.json({ src: mediaLink(data.id), ...more });
}
