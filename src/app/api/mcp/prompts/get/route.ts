import { NextResponse } from "next/server";
import { mcpErrorResponse, readJsonBody } from "@/lib/mcp/http";
import { getMcpPrompt } from "@/lib/mcp/session-manager";

export async function POST(request: Request) {
  try {
    const body = await readJsonBody<{
      serverId: string;
      name: string;
      arguments?: Record<string, string>;
    }>(request);

    if (!body.serverId || !body.name) {
      return NextResponse.json(
        { error: "serverId and name are required" },
        { status: 400 }
      );
    }

    const result = await getMcpPrompt(
      body.serverId,
      body.name,
      body.arguments ?? {}
    );
    return NextResponse.json({ ok: true, result });
  } catch (error) {
    return mcpErrorResponse(error);
  }
}
