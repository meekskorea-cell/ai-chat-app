import type {
  McpPrompt,
  McpResource,
  McpServerConfig,
  McpTool,
} from "@/types/mcp";

type CapabilitiesResponse = {
  ok: boolean;
  tools: McpTool[];
  resources: McpResource[];
  prompts: McpPrompt[];
  error?: string;
};

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  const data = (await response.json()) as T & { error?: string };
  if (!response.ok) {
    throw new Error(data.error || `Request failed (${response.status})`);
  }
  return data;
}

export function connectMcp(server: McpServerConfig) {
  return postJson<CapabilitiesResponse>("/api/mcp/connect", { server });
}

export function disconnectMcp(serverId: string) {
  return postJson<{ ok: boolean }>("/api/mcp/disconnect", { serverId });
}

export function refreshMcpCapabilities(serverId: string) {
  return postJson<CapabilitiesResponse>("/api/mcp/capabilities", { serverId });
}

export function callMcpToolApi(
  serverId: string,
  name: string,
  args: Record<string, unknown>
) {
  return postJson<{ ok: boolean; result: unknown }>("/api/mcp/tools/call", {
    serverId,
    name,
    arguments: args,
  });
}

export function readMcpResourceApi(serverId: string, uri: string) {
  return postJson<{ ok: boolean; result: unknown }>("/api/mcp/resources/read", {
    serverId,
    uri,
  });
}

export function getMcpPromptApi(
  serverId: string,
  name: string,
  args: Record<string, string>
) {
  return postJson<{ ok: boolean; result: unknown }>("/api/mcp/prompts/get", {
    serverId,
    name,
    arguments: args,
  });
}
