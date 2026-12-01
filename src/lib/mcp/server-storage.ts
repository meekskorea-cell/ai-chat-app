import {
  loadMcpServersFromSupabase,
  saveMcpServersToSupabase,
} from "@/lib/chat/supabase-chat-repository";
import type { McpServerConfig } from "@/types/mcp";

export async function loadMcpServers(): Promise<McpServerConfig[]> {
  return loadMcpServersFromSupabase();
}

export async function saveMcpServers(servers: McpServerConfig[]) {
  await saveMcpServersToSupabase(servers);
}
