import { NextResponse } from "next/server";
import { mcpErrorResponse, readJsonBody } from "@/lib/mcp/http";
import { callMcpTool } from "@/lib/mcp/session-manager";

export async function POST(request: Request) {
  try {
    const body = await readJsonBody<{
      serverId: string;
      name: string;
      arguments?: Record<string, unknown>;
    }>(request);

    if (!body.serverId || !body.name) {
      return NextResponse.json(
        { error: "serverId and name are required" },
        { status: 400 }
      );
    }

    const result = await callMcpTool(
      body.serverId,
      body.name,
      body.arguments ?? {}
    );
    return NextResponse.json({ ok: true, result });
  } catch (error) {
    return mcpErrorResponse(error);
  }
}
