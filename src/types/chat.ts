export type ChatRole = "user" | "assistant";

export type McpToolInvocation = {
  id: string;
  serverId: string;
  serverName: string;
  toolName: string;
  arguments: Record<string, unknown>;
  status: "running" | "done" | "error";
  result?: unknown;
  error?: string;
};

export type ChatMessage = {
  id: string;
  role: ChatRole;
  content: string;
  createdAt: number;
  toolInvocations?: McpToolInvocation[];
};

export type ChatRoom = {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: ChatMessage[];
};

export type ChatStore = {
  rooms: ChatRoom[];
  activeRoomId: string;
};

export type ChatSseEvent =
  | {
      type: "tool_call";
      id: string;
      serverId: string;
      serverName: string;
      toolName: string;
      arguments: Record<string, unknown>;
    }
  | {
      type: "tool_result";
      id: string;
      result?: unknown;
      error?: string;
    }
  | { type: "text"; text: string }
  | { type: "error"; error: string }
  | { type: "done"; model?: string };
