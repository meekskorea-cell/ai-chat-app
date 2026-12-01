import { NextResponse } from "next/server";
import { mcpErrorResponse, readJsonBody } from "@/lib/mcp/http";
import { connectMcpServer } from "@/lib/mcp/session-manager";
import type { McpServerConfig } from "@/types/mcp";

export async function POST(request: Request) {
  try {
    const body = await readJsonBody<{ server: McpServerConfig }>(request);
    if (!body.server?.id || !body.server?.name || !body.server?.transport) {
      return NextResponse.json(
        { error: "server config is required" },
        { status: 400 }
      );
    }

    const capabilities = await connectMcpServer(body.server);
    return NextResponse.json({
      ok: true,
      ...capabilities,
    });
  } catch (error) {
    return mcpErrorResponse(error);
  }
}
