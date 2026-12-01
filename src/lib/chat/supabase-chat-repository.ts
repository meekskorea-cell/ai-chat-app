import { SAMPLE_SERVERS } from "@/components/inspector/mock-data";
import {
  CHAT_STORE_KEY,
  LEGACY_MESSAGES_KEY,
  createRoom,
  loadChatStore,
} from "@/lib/chat-storage";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { Json } from "@/lib/supabase/database.types";
import { getOrCreateDeviceId } from "@/lib/supabase/device";
import { isoToMs, msToIso } from "@/lib/supabase/time";
import type {
  ChatMessage,
  ChatRoom,
  ChatStore,
  McpToolInvocation,
} from "@/types/chat";
import type { McpServerConfig } from "@/types/mcp";

const MCP_STORAGE_KEY = "ai-chat-app-mcp-servers";
const ENABLED_KEY = "ai-chat-app-mcp-chat-enabled";
const MIGRATED_FLAG_KEY = "ai-chat-app-supabase-migrated";

function asToolInvocations(value: Json | null): McpToolInvocation[] | undefined {
  if (!value) return undefined;
  if (!Array.isArray(value)) return undefined;
  return value as McpToolInvocation[];
}

function asStringArray(value: Json | null | undefined): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

function asRecord(value: Json | null | undefined): Record<string, string> | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const entries = Object.entries(value).filter(
    (entry): entry is [string, string] => typeof entry[1] === "string"
  );
  return Object.fromEntries(entries);
}

function asStringList(value: Json | null | undefined): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return value.filter((item): item is string => typeof item === "string");
}

async function ensureDevice(deviceId: string) {
  const supabase = createSupabaseBrowserClient();
  const { error } = await supabase.from("app_devices").upsert(
    {
      id: deviceId,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "id", ignoreDuplicates: true }
  );
  if (error) throw error;
}

function readLegacyEnabledIds(): string[] {
  try {
    const raw = window.localStorage.getItem(ENABLED_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === "string");
  } catch {
    return [];
  }
}

function readLegacyMcpServers(): McpServerConfig[] {
  try {
    const raw = window.localStorage.getItem(MCP_STORAGE_KEY);
    if (!raw) return SAMPLE_SERVERS;
    const parsed = JSON.parse(raw) as McpServerConfig[];
    if (!Array.isArray(parsed)) return SAMPLE_SERVERS;
    return parsed;
  } catch {
    return SAMPLE_SERVERS;
  }
}

async function importLegacyLocalStorage(deviceId: string) {
  const supabase = createSupabaseBrowserClient();
  const legacyStore = loadChatStore();
  const rooms =
    legacyStore.rooms[0]?.id === "pending" &&
    legacyStore.rooms[0].messages.length === 0
      ? [createRoom()]
      : legacyStore.rooms;

  const activeRoomId =
    rooms.find((room) => room.id === legacyStore.activeRoomId)?.id ??
    rooms[0]?.id ??
    null;

  const enabledIds = readLegacyEnabledIds();
  const mcpServers = readLegacyMcpServers();

  const { error: deviceError } = await supabase.from("app_devices").upsert({
    id: deviceId,
    active_room_id: activeRoomId,
    enabled_mcp_server_ids: enabledIds,
    updated_at: new Date().toISOString(),
  });
  if (deviceError) throw deviceError;

  if (rooms.length > 0) {
    const { error: roomsError } = await supabase.from("chat_rooms").upsert(
      rooms.map((room) => ({
        id: room.id,
        device_id: deviceId,
        title: room.title,
        created_at: msToIso(room.createdAt),
        updated_at: msToIso(room.updatedAt),
      }))
    );
    if (roomsError) throw roomsError;

    const messageRows = rooms.flatMap((room) =>
      room.messages.map((message) => ({
        id: message.id,
        room_id: room.id,
        role: message.role,
        content: message.content,
        tool_invocations: (message.toolInvocations ?? null) as Json | null,
        created_at: msToIso(message.createdAt),
      }))
    );

    if (messageRows.length > 0) {
      const { error: messagesError } = await supabase
        .from("chat_messages")
        .upsert(messageRows);
      if (messagesError) throw messagesError;
    }
  }

  if (mcpServers.length > 0) {
    const { error: mcpError } = await supabase.from("mcp_servers").upsert(
      mcpServers.map((server, index) => ({
        device_id: deviceId,
        id: server.id,
        name: server.name,
        transport: server.transport,
        command: server.command ?? null,
        args: (server.args ?? null) as Json | null,
        env: (server.env ?? null) as Json | null,
        url: server.url ?? null,
        headers: (server.headers ?? null) as Json | null,
        sort_order: index,
        updated_at: new Date().toISOString(),
      }))
    );
    if (mcpError) throw mcpError;
  }

  window.localStorage.removeItem(CHAT_STORE_KEY);
  window.localStorage.removeItem(LEGACY_MESSAGES_KEY);
  window.localStorage.removeItem(MCP_STORAGE_KEY);
  window.localStorage.removeItem(ENABLED_KEY);
  window.localStorage.setItem(MIGRATED_FLAG_KEY, "1");
}

export async function loadChatStoreFromSupabase(): Promise<ChatStore> {
  const deviceId = getOrCreateDeviceId();
  await ensureDevice(deviceId);
  const supabase = createSupabaseBrowserClient();

  const { data: existingRooms, error: countError } = await supabase
    .from("chat_rooms")
    .select("id")
    .eq("device_id", deviceId)
    .limit(1);
  if (countError) throw countError;

  const alreadyMigrated = window.localStorage.getItem(MIGRATED_FLAG_KEY) === "1";
  if ((!existingRooms || existingRooms.length === 0) && !alreadyMigrated) {
    const hasLegacy =
      Boolean(window.localStorage.getItem(CHAT_STORE_KEY)) ||
      Boolean(window.localStorage.getItem(LEGACY_MESSAGES_KEY));
    if (hasLegacy) {
      await importLegacyLocalStorage(deviceId);
    }
  }

  const [{ data: device, error: deviceError }, { data: rooms, error: roomsError }] =
    await Promise.all([
      supabase
        .from("app_devices")
        .select("active_room_id")
        .eq("id", deviceId)
        .maybeSingle(),
      supabase
        .from("chat_rooms")
        .select("id, title, created_at, updated_at")
        .eq("device_id", deviceId)
        .order("updated_at", { ascending: false }),
    ]);

  if (deviceError) throw deviceError;
  if (roomsError) throw roomsError;

  if (!rooms || rooms.length === 0) {
    const room = createRoom();
    await createChatRoomInSupabase(room);
    await setActiveRoomIdInSupabase(room.id);
    return { rooms: [room], activeRoomId: room.id };
  }

  const roomIds = rooms.map((room) => room.id);
  const { data: messages, error: messagesError } = await supabase
    .from("chat_messages")
    .select("id, room_id, role, content, tool_invocations, created_at")
    .in("room_id", roomIds)
    .order("created_at", { ascending: true });
  if (messagesError) throw messagesError;

  const messagesByRoom = new Map<string, ChatMessage[]>();
  for (const row of messages ?? []) {
    if (row.role !== "user" && row.role !== "assistant") continue;
    const list = messagesByRoom.get(row.room_id) ?? [];
    list.push({
      id: row.id,
      role: row.role,
      content: row.content,
      createdAt: isoToMs(row.created_at),
      toolInvocations: asToolInvocations(row.tool_invocations),
    });
    messagesByRoom.set(row.room_id, list);
  }

  const chatRooms: ChatRoom[] = rooms.map((room) => ({
    id: room.id,
    title: room.title,
    createdAt: isoToMs(room.created_at),
    updatedAt: isoToMs(room.updated_at),
    messages: messagesByRoom.get(room.id) ?? [],
  }));

  const activeRoomId =
    chatRooms.find((room) => room.id === device?.active_room_id)?.id ??
    chatRooms[0].id;

  return { rooms: chatRooms, activeRoomId };
}

export async function createChatRoomInSupabase(room: ChatRoom) {
  const deviceId = getOrCreateDeviceId();
  await ensureDevice(deviceId);
  const supabase = createSupabaseBrowserClient();
  const { error } = await supabase.from("chat_rooms").insert({
    id: room.id,
    device_id: deviceId,
    title: room.title,
    created_at: msToIso(room.createdAt),
    updated_at: msToIso(room.updatedAt),
  });
  if (error) throw error;
}

export async function deleteChatRoomInSupabase(roomId: string) {
  const supabase = createSupabaseBrowserClient();
  const { error } = await supabase.from("chat_rooms").delete().eq("id", roomId);
  if (error) throw error;
}

export async function setActiveRoomIdInSupabase(roomId: string) {
  const deviceId = getOrCreateDeviceId();
  const supabase = createSupabaseBrowserClient();
  const { error } = await supabase
    .from("app_devices")
    .upsert({
      id: deviceId,
      active_room_id: roomId,
      updated_at: new Date().toISOString(),
    });
  if (error) throw error;
}

export async function replaceRoomMessagesInSupabase(
  room: Pick<ChatRoom, "id" | "title" | "updatedAt" | "messages">
) {
  const supabase = createSupabaseBrowserClient();

  const { error: roomError } = await supabase
    .from("chat_rooms")
    .update({
      title: room.title,
      updated_at: msToIso(room.updatedAt),
    })
    .eq("id", room.id);
  if (roomError) throw roomError;

  const { error: deleteError } = await supabase
    .from("chat_messages")
    .delete()
    .eq("room_id", room.id);
  if (deleteError) throw deleteError;

  if (room.messages.length === 0) return;

  const { error: insertError } = await supabase.from("chat_messages").insert(
    room.messages.map((message) => ({
      id: message.id,
      room_id: room.id,
      role: message.role,
      content: message.content,
      tool_invocations: (message.toolInvocations ?? null) as Json | null,
      created_at: msToIso(message.createdAt),
    }))
  );
  if (insertError) throw insertError;
}

export async function loadEnabledMcpServerIdsFromSupabase(): Promise<string[]> {
  const deviceId = getOrCreateDeviceId();
  await ensureDevice(deviceId);
  const supabase = createSupabaseBrowserClient();
  const { data, error } = await supabase
    .from("app_devices")
    .select("enabled_mcp_server_ids")
    .eq("id", deviceId)
    .maybeSingle();
  if (error) throw error;
  return asStringArray(data?.enabled_mcp_server_ids);
}

export async function saveEnabledMcpServerIdsToSupabase(ids: string[]) {
  const deviceId = getOrCreateDeviceId();
  const supabase = createSupabaseBrowserClient();
  const { error } = await supabase.from("app_devices").upsert({
    id: deviceId,
    enabled_mcp_server_ids: ids,
    updated_at: new Date().toISOString(),
  });
  if (error) throw error;
}

export async function loadMcpServersFromSupabase(): Promise<McpServerConfig[]> {
  const deviceId = getOrCreateDeviceId();
  await ensureDevice(deviceId);
  const supabase = createSupabaseBrowserClient();

  const { data, error } = await supabase
    .from("mcp_servers")
    .select("*")
    .eq("device_id", deviceId)
    .order("sort_order", { ascending: true });
  if (error) throw error;

  if (!data || data.length === 0) {
    await saveMcpServersToSupabase(SAMPLE_SERVERS);
    return SAMPLE_SERVERS;
  }

  const loaded = data.map((row) => ({
    id: row.id,
    name: row.name,
    transport: row.transport as McpServerConfig["transport"],
    command: row.command ?? undefined,
    args: asStringList(row.args),
    env: asRecord(row.env),
    url: row.url ?? undefined,
    headers: asRecord(row.headers),
  }));

  // 프리셋 서버의 Cloudflare 헤더 등이 DB에 비어 있으면 샘플 설정으로 보강
  const presetById = new Map(SAMPLE_SERVERS.map((server) => [server.id, server]));
  return loaded.map((server) => {
    const preset = presetById.get(server.id);
    if (!preset) return server;
    const headersEmpty =
      !server.headers || Object.keys(server.headers).length === 0;
    if (!headersEmpty) return server;
    return {
      ...server,
      headers: preset.headers,
      url: server.url || preset.url,
    };
  });
}

export async function saveMcpServersToSupabase(servers: McpServerConfig[]) {
  const deviceId = getOrCreateDeviceId();
  await ensureDevice(deviceId);
  const supabase = createSupabaseBrowserClient();

  const { error: deleteError } = await supabase
    .from("mcp_servers")
    .delete()
    .eq("device_id", deviceId);
  if (deleteError) throw deleteError;

  if (servers.length === 0) return;

  const { error } = await supabase.from("mcp_servers").insert(
    servers.map((server, index) => ({
      device_id: deviceId,
      id: server.id,
      name: server.name,
      transport: server.transport,
      command: server.command ?? null,
      args: (server.args ?? null) as Json | null,
      env: (server.env ?? null) as Json | null,
      url: server.url ?? null,
      headers: (server.headers ?? null) as Json | null,
      sort_order: index,
      updated_at: new Date().toISOString(),
    }))
  );
  if (error) throw error;
}
