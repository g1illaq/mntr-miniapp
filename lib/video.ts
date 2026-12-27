import crypto from "crypto";

// Подпись ссылки на видео: плеер не умеет слать заголовки, поэтому право смотреть лежит в самой ссылке
const TTL = 6 * 3600;
const mac = (id: number, exp: number, attachment = "") =>
  crypto.createHmac("sha256", process.env.BOT_TOKEN!).update(`media:${id}:${exp}` + (attachment ? ":task:"+attachment : "")).digest("hex");

export function mediaLink(id: number, attachment = ""): string {
  const exp = Math.floor(Date.now() / 1000) + TTL;
  return `/api/media/${id}?exp=${exp}&sig=${mac(id, exp, attachment)}` + (attachment ? "&attachment="+encodeURIComponent(attachment) : "");
}
export function mediaAllowed(id: number, params: URLSearchParams): boolean {
  const exp = Number(params.get("exp")), sig = Buffer.from(params.get("sig") || "");
  const good = Buffer.from(mac(id, exp, params.get("attachment") || ""));
  return exp > Date.now() / 1000 && sig.length === good.length && crypto.timingSafeEqual(sig, good);
}
export const LINK_TTL = TTL;

// Ссылка на видео → адрес встроенного плеера. Чужие сайты не пускаем
export function embedOf(raw: string): string | null {
  let u: URL;
  // Можно вставить и код для встраивания: у закрытых видео VK ключ доступа есть только в нем
  const src = raw.match(/<iframe[^>]*\ssrc=["']([^"']+)/i)?.[1].replace(/&amp;/g, "&").replace(/^\/\//, "https://");
  try { u = new URL((src || raw).trim()); } catch { return null; }
  if (u.protocol !== "https:") return null;
  const host = u.hostname.replace(/^(www|m)\./, ""), path = u.pathname;
  const id = (re: RegExp) => path.match(re)?.[1];

  if (host === "youtu.be" || host === "youtube.com") {
    const v = host === "youtu.be" ? id(/^\/([\w-]{6,20})$/) : u.searchParams.get("v")?.match(/^[\w-]{6,20}$/)?.[0] || id(/^\/(?:embed|shorts|live)\/([\w-]{6,20})/);
    return v ? `https://www.youtube.com/embed/${v}?playsinline=1&rel=0` : null;
  }
  if (host === "rutube.ru") {
    const v = id(/^\/(?:video|play\/embed)\/(?:private\/)?(\w{8,40})/), p = u.searchParams.get("p");
    return v ? `https://rutube.ru/play/embed/${v}${p ? `?p=${encodeURIComponent(p)}` : ""}` : null;
  }
  if (host === "kinescope.io") {
    const v = id(/^\/(?:embed\/)?([\w-]{8,40})$/);
    return v ? `https://kinescope.io/embed/${v}` : null;
  }
  if (host === "vk.com" || host === "vkvideo.ru" || host === "vk.ru") {
    const oid = u.searchParams.get("oid"), vid = u.searchParams.get("id");
    const [, o, i] = path === "/video_ext.php" && oid && vid ? ["", oid, vid] : `${path}${u.searchParams.get("z") || ""}`.match(/video(-?\d+)_(\d+)/) || [];
    const hash = u.searchParams.get("hash");
    return /^-?\d+$/.test(o || "") && /^\d+$/.test(i || "") ? `https://vk.com/video_ext.php?oid=${o}&id=${i}&hd=2${hash ? `&hash=${encodeURIComponent(hash)}` : ""}` : null;
  }
  return null;
}
