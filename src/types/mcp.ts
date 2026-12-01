export type McpTransport = "stdio" | "streamable-http";

export type McpConnectionStatus =
  | "disconnected"
  | "connecting"
  | "connected"
  | "error";

export type McpServerConfig = {
  id: string;
  name: string;
  transport: McpTransport;
  // STDIO
  command?: string;
  args?: string[];
  env?: Record<string, string>;
  // Streamable HTTP
  url?: string;
  headers?: Record<string, string>;
};

export type McpTool = {
  name: string;
  description?: string;
  inputSchema?: Record<string, unknown>;
};

export type McpResource = {
  uri: string;
  name: string;
  description?: string;
  mimeType?: string;
};

export type McpPrompt = {
  name: string;
  description?: string;
  arguments?: Array<{
    name: string;
    description?: string;
    required?: boolean;
  }>;
};

export type McpCatalogExport = {
  mcpServers: Record<
    string,
    {
      command?: string;
      args?: string[];
      env?: Record<string, string>;
      type?: "http";
      url?: string;
      headers?: Record<string, string>;
    }
  >;
};
