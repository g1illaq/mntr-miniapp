import { CALL, type CommunityEvent } from "@/lib/community";
import { getServiceClient } from "@/lib/supabase";

// Календарь правят в админке, хранится он в базе
export async function loadEvents(): Promise<CommunityEvent[]> {
  const { data, error } = await getServiceClient().from("events").select("*").order("date").order("time").returns<Omit<CommunityEvent, "call">[]>();
  if (error) throw error;
  return (data || []).map((e) => ({ ...e, call: e.type === CALL }));
}
