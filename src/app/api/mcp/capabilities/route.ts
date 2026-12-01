import { NextResponse } from "next/server";
import { mcpErrorResponse, readJsonBody } from "@/lib/mcp/http";
import { listCapabilities } from "@/lib/mcp/session-manager";

export async function POST(request: Request) {
  try {
    const body = await readJsonBody<{ serverId: string }>(request);
    if (!body.serverId) {
      return NextResponse.json(
        { error: "serverId is required" },
        { status: 400 }
      );
    }

    const capabilities = await listCapabilities(body.serverId);
    return NextResponse.json({ ok: true, ...capabilities });
  } catch (error) {
    return mcpErrorResponse(error);
  }
}
