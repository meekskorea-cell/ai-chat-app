import { GoogleGenAI } from "@google/genai";
import { runChatWithOptionalMcp } from "@/lib/chat/run-with-mcp";
import {
  formatGeminiError,
  isOverloadedError,
  isQuotaError,
  getErrorPayload,
} from "@/lib/gemini-errors";
import {
  getConfiguredOpenAIProviders,
  runOpenAICompatibleChat,
  type ChatMessageInput,
} from "@/lib/llm/openai-compatible";
import type { ChatSseEvent } from "@/types/chat";
import type { McpServerConfig } from "@/types/mcp";

type Emit = (event: ChatSseEvent) => void;

function shouldTryNextProvider(error: unknown): boolean {
  if (isOverloadedError(error) || isQuotaError(error)) return true;
  const payload = getErrorPayload(error);
  if (payload.code === 401 || payload.code === 403) return false;
  // Gemini 모델 체인 소진 후 다른 무료 API로 계속 시도
  return true;
}

export async function runChatProviderChain(options: {
  geminiApiKey?: string;
  geminiModels: string[];
  messages: ChatMessageInput[];
  mcpServers: McpServerConfig[];
  emit: Emit;
  signal?: AbortSignal;
}): Promise<{ model: string }> {
  const { geminiApiKey, geminiModels, messages, mcpServers, emit, signal } =
    options;

  const errors: string[] = [];

  if (geminiApiKey && geminiModels.length > 0) {
    try {
      const ai = new GoogleGenAI({ apiKey: geminiApiKey });
      return await runChatWithOptionalMcp({
        ai,
        models: geminiModels,
        messages,
        mcpServers,
        emit,
        signal,
      });
    } catch (error) {
      const message = formatGeminiError(error);
      errors.push(`Gemini: ${message}`);
      if (!shouldTryNextProvider(error)) {
        throw new Error(message);
      }
      emit({
        type: "text",
        text: `\n\n> ⏳ Gemini 사용 불가 → 다른 무료 API로 전환합니다.\n`,
      });
    }
  }

  const altProviders = getConfiguredOpenAIProviders();
  if (altProviders.length === 0 && errors.length > 0) {
    throw new Error(
      `${errors.join(" / ")} (Groq/OpenRouter 키가 없어 대체 API로 전환하지 못했습니다.)`
    );
  }

  for (const provider of altProviders) {
    try {
      emit({
        type: "text",
        text: `\n\n> 🔄 ${provider.label} (\`${provider.model}\`) 사용\n`,
      });
      return await runOpenAICompatibleChat({
        provider,
        messages,
        mcpServers,
        emit,
        signal,
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : String(error);
      errors.push(`${provider.label}: ${message}`);
      if (!shouldTryNextProvider(error)) {
        throw new Error(message);
      }
      emit({
        type: "text",
        text: `\n\n> ⏳ ${provider.label} 실패 → 다음 API 시도\n`,
      });
    }
  }

  throw new Error(
    errors.length > 0
      ? errors.join(" / ")
      : "사용 가능한 LLM API가 없습니다. GEMINI_API_KEY, GROQ_API_KEY, OPENROUTER_API_KEY 중 하나를 설정하세요."
  );
}
