import {
  bindMcpToolsToGemini,
  serializeToolResult,
  type BoundMcpTool,
  type GeminiFunctionDeclaration,
} from "@/lib/chat/mcp-gemini-tools";
import {
  callMcpTool,
  ensureMcpServer,
} from "@/lib/mcp/session-manager";
import type { McpServerConfig, McpTool } from "@/types/mcp";

export type { BoundMcpTool };
export { serializeToolResult };

export type OpenAITool = {
  type: "function";
  function: {
    name: string;
    description?: string;
    parameters?: Record<string, unknown>;
  };
};

export async function prepareBoundMcpTools(servers: McpServerConfig[]): Promise<{
  declarations: GeminiFunctionDeclaration[];
  bindings: Map<string, BoundMcpTool>;
  warnings: string[];
}> {
  const warnings: string[] = [];
  const prepared: Array<{ config: McpServerConfig; tools: McpTool[] }> = [];

  for (const config of servers) {
    try {
      const caps = await ensureMcpServer(config);
      if (caps.tools.length === 0) {
        warnings.push(`MCP "${config.name}"에 사용 가능한 도구가 없습니다.`);
        continue;
      }
      prepared.push({ config, tools: caps.tools });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "연결에 실패했습니다.";
      warnings.push(`MCP "${config.name}" 연결 실패: ${message}`);
    }
  }

  const { declarations, bindings } = bindMcpToolsToGemini(prepared);
  return { declarations, bindings, warnings };
}

export function toOpenAITools(
  declarations: GeminiFunctionDeclaration[]
): OpenAITool[] {
  return declarations.map((declaration) => ({
    type: "function",
    function: {
      name: declaration.name,
      description: declaration.description,
      parameters:
        declaration.parametersJsonSchema ??
        declaration.parameters ?? {
          type: "object",
          properties: {},
        },
    },
  }));
}

export async function executeBoundTool(
  binding: BoundMcpTool,
  args: Record<string, unknown>
): Promise<{ ok: true; result: unknown } | { ok: false; error: string }> {
  try {
    const result = await callMcpTool(
      binding.serverId,
      binding.toolName,
      args
    );
    return { ok: true, result };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}
