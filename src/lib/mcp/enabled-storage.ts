import {
  loadEnabledMcpServerIdsFromSupabase,
  saveEnabledMcpServerIdsToSupabase,
} from "@/lib/chat/supabase-chat-repository";

export async function loadEnabledMcpServerIds(): Promise<string[]> {
  return loadEnabledMcpServerIdsFromSupabase();
}

export async function saveEnabledMcpServerIds(ids: string[]) {
  await saveEnabledMcpServerIdsToSupabase(ids);
}
