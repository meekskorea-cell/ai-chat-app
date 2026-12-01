import { NextResponse } from "next/server";
import { mcpErrorResponse, readJsonBody } from "@/lib/mcp/http";
import { readMcpResource } from "@/lib/mcp/session-manager";

export async function POST(request: Request) {
  try {
    const body = await readJsonBody<{ serverId: string; uri: string }>(request);
    if (!body.serverId || !body.uri) {
      return NextResponse.json(
        { error: "serverId and uri are required" },
        { status: 400 }
      );
    }

    const result = await readMcpResource(body.serverId, body.uri);
    return NextResponse.json({ ok: true, result });
  } catch (error) {
    return mcpErrorResponse(error);
  }
}
