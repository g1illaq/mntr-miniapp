import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

// База не ответила за 8 секунд или оборвала связь: чтение таблиц повторяем один раз. Записи и файлы идут как обычно
const steady: typeof fetch = async (input, init) => {
  const url = input instanceof Request ? input.url : String(input);
  if (!url.includes("/rest/v1/") || !["GET", "HEAD"].includes(init?.method || "GET")) return fetch(input, init);
  const go = () => fetch(input, { ...init, signal: AbortSignal.any([AbortSignal.timeout(8000), ...(init?.signal ? [init.signal] : [])]) });
  try {
    const r = await go();
    if (r.status < 500) return r;
  } catch (e) { if (init?.signal?.aborted) throw e; }
  return go();
};

export function getServiceClient() {
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  return createClient(supabaseUrl, serviceKey, { global: { fetch: steady } });
}

export interface Post {
  id: number;
  message_id: number;
  caption: string | null;
  body: string | null;
  photo_url: string | null;
  hashtags: string[];
  views: number;
  published_at: string;
  created_at: string;
}

export interface Sprint {
  id: string;
  title: string;
  description: string | null;
  direction: string | null;
  daily_task: string | null;
  start_date: string;
  end_date: string;
  is_active: boolean;
  created_at: string;
}

export interface Checkin {
  id: string;
  user_id: number;
  sprint_id: string | null;
  checkin_date: string;
  energy: number | null;
  practice_done: string;
  note: string | null;
  created_at: string;
}
