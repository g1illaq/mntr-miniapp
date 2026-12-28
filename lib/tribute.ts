import crypto from "crypto";

// Уведомления Tribute: https://wiki.tribute.tg/for-content-creators/api-documentation/webhooks
export interface PaymentRow {
  event_id: number; kind: "new" | "renewed" | "cancelled"; user_id: number; username: string | null; subscription: string;
  period: string; type: string; amount: number; currency: string; expires_at: string | null; at: string;
}
const KINDS: Record<string, PaymentRow["kind"]> = { new_subscription: "new", renewed_subscription: "renewed", cancelled_subscription: "cancelled" };

// Подпись: HMAC-SHA256 тела ключом API. В какой записи она приходит, Tribute не пишет, поэтому принимаем обе
export function isFromTribute(raw: string, signature: string | null, key: string): boolean {
  if (!signature || !key) return false;
  const right = crypto.createHmac("sha256", key).update(raw).digest(), got = signature.trim();
  const sent = Buffer.from(got, /^[0-9a-f]{64}$/i.test(got) ? "hex" : "base64");
  return sent.length === right.length && crypto.timingSafeEqual(sent, right);
}

const when = (v: unknown) => (typeof v === "string" && !Number.isNaN(Date.parse(v)) ? new Date(v).toISOString() : null);
const text = (v: unknown, max = 200) => (typeof v === "string" ? v.slice(0, max) : "");

// В этом аккаунте Tribute продают и другие продукты. Нашу подписку узнаём по названию: переименуют её, поправить здесь
export const isOurs = (subscription: string) => /mentor\s*community/i.test(subscription);

// Открывает ли событие доступ в приложение. Разовые покупки не открывают: это не подписка, срока у них нет.
// После отмены доступ остаётся до конца оплаченного срока
export const givesAccess = (p: Pick<PaymentRow, "period" | "expires_at">, now = Date.now()) =>
  p.period !== "onetime" && !!p.expires_at && Date.parse(p.expires_at) > now;

// Оплачена ли сейчас хоть одна подписка. rows от новых к старым: по каждой подписке верим последнему событию
export function paidNow(rows: Pick<PaymentRow, "subscription" | "period" | "expires_at">[], now = Date.now()): boolean {
  const seen = new Set<string>();
  return rows.filter((r) => isOurs(r.subscription)).some((r) => !seen.has(r.subscription) && !!seen.add(r.subscription) && givesAccess(r, now));
}

// null: событие не про нашу подписку (донат, товар, другой продукт) или в нём нет покупателя. Почту покупателя не сохраняем
export function paymentOf(event: Record<string, unknown>): PaymentRow | null {
  const kind = KINDS[event?.name as string], p = event?.payload as Record<string, unknown> | undefined;
  const id = Number(event?.event_id), user = Number(p?.telegram_user_id), at = when(event?.created_at);
  if (!kind || !p || !at || !Number.isSafeInteger(id) || !Number.isSafeInteger(user) || user <= 0 || !isOurs(text(p.subscription_name))) return null;
  return {
    event_id: id, kind, user_id: user, username: text(p.telegram_username, 64).replace(/^@/, "") || null, subscription: text(p.subscription_name),
    period: text(p.period, 20), type: text(p.type, 20) || "regular", currency: text(p.currency, 8).toLowerCase() || "rub",
    amount: kind === "cancelled" ? 0 : Math.max(0, Math.round(Number(p.amount) || 0)), expires_at: when(p.expires_at), at,
  };
}
