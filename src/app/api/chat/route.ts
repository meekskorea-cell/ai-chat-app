import { NextResponse } from "next/server";
import { createSseReadableStream, type ChatRequestBody } from "@/lib/chat/run-with-mcp";
import {
  buildGeminiModelFallbackChain,
  formatGeminiError,
} from "@/lib/gemini-errors";
import { runChatProviderChain } from "@/lib/llm/run-provider-chain";
import type { McpServerConfig } from "@/types/mcp";

function isValidServer(value: unknown): value is McpServerConfig {
  if (!value || typeof value !== "object") return false;
  const server = value as McpServerConfig;
  return (
    typeof server.id === "string" &&
    typeof server.name === "string" &&
    (server.transport === "stdio" || server.transport === "streamable-http")
  );
}

function parseExtraFallbacks(raw: string | undefined): string[] {
  if (!raw?.trim()) return [];
  return raw
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

export async function POST(request: Request) {
  const geminiApiKey = process.env.GEMINI_API_KEY?.trim();
  const groqKey = process.env.GROQ_API_KEY?.trim();
  const openRouterKey = process.env.OPENROUTER_API_KEY?.trim();

  if (!geminiApiKey && !groqKey && !openRouterKey) {
    return NextResponse.json(
      {
        error:
          "LLM API 키가 없습니다. GEMINI_API_KEY / GROQ_API_KEY / OPENROUTER_API_KEY 중 하나를 설정하세요.",
      },
      { status: 500 }
    );
  }

  const primaryModel = process.env.GEMINI_MODEL?.trim();
  if (geminiApiKey && !primaryModel) {
    return NextResponse.json(
      { error: "GEMINI_MODEL is not configured" },
      { status: 500 }
    );
  }

  let body: ChatRequestBody;

  try {
    body = (await request.json()) as ChatRequestBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const messages = body.messages ?? [];
  if (messages.length === 0) {
    return NextResponse.json({ error: "messages is required" }, { status: 400 });
  }

  const mcpServers = (body.mcpServers ?? []).filter(isValidServer);
  const geminiModels = geminiApiKey
    ? buildGeminiModelFallbackChain({
        primary: primaryModel!,
        fallback: process.env.GEMINI_FALLBACK_MODEL,
        extras: parseExtraFallbacks(process.env.GEMINI_FALLBACK_MODELS),
      })
    : [];

  const signal = request.signal;

  return createSseReadableStream({
    run: async (emit) => {
      try {
        return await runChatProviderChain({
          geminiApiKey,
          geminiModels,
          messages,
          mcpServers,
          emit,
          signal,
        });
      } catch (error) {
        throw new Error(formatGeminiError(error));
      }
    },
  });
}
