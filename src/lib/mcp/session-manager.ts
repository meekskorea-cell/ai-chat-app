import {
  Client,
  StreamableHTTPClientTransport,
  type Transport,
} from "@modelcontextprotocol/client";
import {
  StdioClientTransport,
  getDefaultEnvironment,
} from "@modelcontextprotocol/client/stdio";
import type {
  McpPrompt,
  McpResource,
  McpServerConfig,
  McpTool,
} from "@/types/mcp";

type McpSession = {
  serverId: string;
  client: Client;
  transport: Transport;
};

type GlobalMcpStore = {
  sessions: Map<string, McpSession>;
};

function getStore(): GlobalMcpStore {
  const globalKey = "__mcp_inspector_sessions__";
  const g = globalThis as typeof globalThis & {
    [globalKey]?: GlobalMcpStore;
  };
  if (!g[globalKey]) {
    g[globalKey] = { sessions: new Map() };
  }
  return g[globalKey];
}

function normalizeCommand(command: string): string {
  if (
    process.platform === "win32" &&
    ["npx", "npm", "pnpm", "yarn", "node"].includes(command)
  ) {
    return `${command}.cmd`;
  }
  return command;
}

async function createTransport(config: McpServerConfig): Promise<Transport> {
  if (config.transport === "stdio") {
    if (!config.command?.trim()) {
      throw new Error("STDIO transport requires a command");
    }

    const args = (config.args ?? []).map((arg) => {
      if (arg === "." || arg === "./") return process.cwd();
      return arg;
    });

    return new StdioClientTransport({
      command: normalizeCommand(config.command.trim()),
      args,
      cwd: process.cwd(),
      env: {
        ...getDefaultEnvironment(),
        ...(config.env ?? {}),
      },
      stderr: "pipe",
    });
  }

  if (!config.url?.trim()) {
    throw new Error("Streamable HTTP transport requires a URL");
  }

  return new StreamableHTTPClientTransport(new URL(config.url), {
    requestInit: {
      headers: config.headers ?? {},
    },
  });
}

export async function connectMcpServer(
  config: McpServerConfig
): Promise<{
  tools: McpTool[];
  resources: McpResource[];
  prompts: McpPrompt[];
}> {
  const store = getStore();
  await disconnectMcpServer(config.id);

  const client = new Client({
    name: "ai-chat-app",
    version: "1.0.0",
  });
  const transport = await createTransport(config);

  try {
    await client.connect(transport);
  } catch (error) {
    await transport.close().catch(() => undefined);
    throw error;
  }

  store.sessions.set(config.id, {
    serverId: config.id,
    client,
    transport,
  });

  return listCapabilities(config.id);
}

/** 이미 연결되어 있으면 재사용하고, 없으면 연결한다. */
export async function ensureMcpServer(config: McpServerConfig) {
  if (isMcpConnected(config.id)) {
    return listCapabilities(config.id);
  }
  return connectMcpServer(config);
}

export async function disconnectMcpServer(serverId: string): Promise<void> {
  const store = getStore();
  const session = store.sessions.get(serverId);
  if (!session) return;

  store.sessions.delete(serverId);
  await session.client.close().catch(() => undefined);
  await session.transport.close().catch(() => undefined);
}

function getSession(serverId: string): McpSession {
  const session = getStore().sessions.get(serverId);
  if (!session) {
    throw new Error("MCP server is not connected");
  }
  return session;
}

export function isMcpConnected(serverId: string): boolean {
  return getStore().sessions.has(serverId);
}

export async function listCapabilities(serverId: string): Promise<{
  tools: McpTool[];
  resources: McpResource[];
  prompts: McpPrompt[];
}> {
  const { client } = getSession(serverId);

  const [toolsResult, resourcesResult, promptsResult] = await Promise.all([
    client.listTools().catch(() => ({ tools: [] })),
    client.listResources().catch(() => ({ resources: [] })),
    client.listPrompts().catch(() => ({ prompts: [] })),
  ]);

  return {
    tools: (toolsResult.tools ?? []).map((tool) => ({
      name: tool.name,
      description: tool.description,
      inputSchema: tool.inputSchema as Record<string, unknown> | undefined,
    })),
    resources: (resourcesResult.resources ?? []).map((resource) => ({
      uri: resource.uri,
      name: resource.name,
      description: resource.description,
      mimeType: resource.mimeType,
    })),
    prompts: (promptsResult.prompts ?? []).map((prompt) => ({
      name: prompt.name,
      description: prompt.description,
      arguments: prompt.arguments?.map((argument) => ({
        name: argument.name,
        description: argument.description,
        required: argument.required,
      })),
    })),
  };
}

export async function callMcpTool(
  serverId: string,
  name: string,
  args: Record<string, unknown>
) {
  const { client } = getSession(serverId);
  return client.callTool({ name, arguments: args });
}

export async function readMcpResource(serverId: string, uri: string) {
  const { client } = getSession(serverId);
  return client.readResource({ uri });
}

export async function getMcpPrompt(
  serverId: string,
  name: string,
  args: Record<string, string>
) {
  const { client } = getSession(serverId);
  return client.getPrompt({ name, arguments: args });
}
