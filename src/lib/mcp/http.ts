import { NextResponse } from "next/server";

export function mcpErrorResponse(error: unknown, fallbackStatus = 500) {
  const message =
    error instanceof Error ? error.message : "Unexpected MCP error";

  const status =
    message.includes("not connected") || message.includes("requires")
      ? 400
      : fallbackStatus;

  return NextResponse.json({ error: message }, { status });
}

export async function readJsonBody<T>(request: Request): Promise<T> {
  return (await request.json()) as T;
}
