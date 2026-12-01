import type { McpServerConfig, McpTool } from "@/types/mcp";

export type GeminiFunctionDeclaration = {
  name: string;
  description?: string;
  parameters?: Record<string, unknown>;
  parametersJsonSchema?: Record<string, unknown>;
};

export type BoundMcpTool = {
  geminiName: string;
  serverId: string;
  serverName: string;
  toolName: string;
  tool: McpTool;
};

function sanitizeName(value: string): string {
  const cleaned = value.replace(/[^a-zA-Z0-9_]/g, "_");
  if (!cleaned) return "tool";
  return /^[a-zA-Z_]/.test(cleaned) ? cleaned : `t_${cleaned}`;
}

function uniqueGeminiName(base: string, used: Set<string>): string {
  let name = sanitizeName(base).slice(0, 64);
  if (!used.has(name)) {
    used.add(name);
    return name;
  }
  let index = 2;
  while (used.has(`${name}_${index}`.slice(0, 64))) {
    index += 1;
  }
  const next = `${name}_${index}`.slice(0, 64);
  used.add(next);
  return next;
}

function toGeminiParameters(
  inputSchema?: Record<string, unknown>
): Record<string, unknown> | undefined {
  if (!inputSchema || typeof inputSchema !== "object") {
    return {
      type: "object",
      properties: {},
    };
  }

  const schema = { ...inputSchema };
  delete schema.$schema;
  delete schema.additionalProperties;

  if (!schema.type) {
    schema.type = "object";
  }

  return schema;
}

export function bindMcpToolsToGemini(
  servers: Array<{ config: McpServerConfig; tools: McpTool[] }>
): {
  declarations: GeminiFunctionDeclaration[];
  bindings: Map<string, BoundMcpTool>;
} {
  const used = new Set<string>();
  const bindings = new Map<string, BoundMcpTool>();
  const declarations: GeminiFunctionDeclaration[] = [];

  for (const { config, tools } of servers) {
    for (const tool of tools) {
      const geminiName = uniqueGeminiName(
        `${config.name}_${tool.name}`,
        used
      );
      bindings.set(geminiName, {
        geminiName,
        serverId: config.id,
        serverName: config.name,
        toolName: tool.name,
        tool,
      });
      declarations.push({
        name: geminiName,
        description:
          tool.description ||
          `MCP tool "${tool.name}" from server "${config.name}"`,
        parametersJsonSchema: toGeminiParameters(tool.inputSchema),
      });
    }
  }

  return { declarations, bindings };
}

export function serializeToolResult(result: unknown): Record<string, unknown> {
  try {
    return JSON.parse(JSON.stringify(result)) as Record<string, unknown>;
  } catch {
    return { result: String(result) };
  }
}
