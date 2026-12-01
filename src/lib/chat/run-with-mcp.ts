import {
  FunctionCallingConfigMode,
  GoogleGenAI,
  type Content,
  type FunctionCall,
  type GenerateContentResponse,
  type Part,
} from "@google/genai";
import {
  bindMcpToolsToGemini,
  serializeToolResult,
  type BoundMcpTool,
} from "@/lib/chat/mcp-gemini-tools";
import { withGeminiModelFallback } from "@/lib/chat/model-fallback";
import { encodeSseEvent } from "@/lib/chat/sse";
import {
  callMcpTool,
  ensureMcpServer,
} from "@/lib/mcp/session-manager";
import type { ChatSseEvent } from "@/types/chat";
import type { McpServerConfig, McpTool } from "@/types/mcp";

const MAX_TOOL_ROUNDS = 5;

type IncomingMessage = {
  role: "user" | "assistant";
  content: string;
};

export type ChatRequestBody = {
  messages: IncomingMessage[];
  mcpServers?: McpServerConfig[];
};

type Emit = (event: ChatSseEvent) => void;

function toContents(messages: IncomingMessage[]): Content[] {
  return messages.map((message) => ({
    role: message.role === "assistant" ? "model" : "user",
    parts: [{ text: message.content }],
  }));
}

function collectFunctionCalls(
  response: GenerateContentResponse
): FunctionCall[] {
  const fromHelper = response.functionCalls ?? [];
  if (fromHelper.length > 0) return fromHelper;

  const parts = response.candidates?.[0]?.content?.parts ?? [];
  return parts
    .map((part) => part.functionCall)
    .filter((call): call is FunctionCall => Boolean(call?.name));
}

function modelContentFromResponse(
  response: GenerateContentResponse
): Content | null {
  const content = response.candidates?.[0]?.content;
  if (!content?.parts?.length) return null;
  return {
    role: content.role ?? "model",
    parts: content.parts,
  };
}

function extractText(response: GenerateContentResponse): string {
  return response.text ?? "";
}

async function prepareMcpTools(servers: McpServerConfig[]): Promise<{
  declarations: ReturnType<typeof bindMcpToolsToGemini>["declarations"];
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

async function executeBoundTool(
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

async function streamModelText(options: {
  ai: GoogleGenAI;
  models: string[];
  contents: Content[];
  emit: Emit;
  signal?: AbortSignal;
  config?: Record<string, unknown>;
}): Promise<string> {
  const { ai, models, contents, emit, signal, config } = options;

  const { value: stream, model } = await withGeminiModelFallback({
    models,
    emit,
    run: (candidate) =>
      ai.models.generateContentStream({
        model: candidate,
        contents,
        ...(config ? { config } : {}),
      }),
  });

  for await (const chunk of stream) {
    if (signal?.aborted) break;
    const text = chunk.text;
    if (text) emit({ type: "text", text });
  }

  return model;
}

export async function runChatWithOptionalMcp(options: {
  ai: GoogleGenAI;
  models: string[];
  messages: IncomingMessage[];
  mcpServers: McpServerConfig[];
  emit: Emit;
  signal?: AbortSignal;
}): Promise<{ model: string }> {
  const { ai, models, messages, mcpServers, emit, signal } = options;
  const contents = toContents(messages);
  let activeModels = models;

  if (mcpServers.length === 0) {
    const model = await streamModelText({
      ai,
      models: activeModels,
      contents,
      emit,
      signal,
    });
    return { model };
  }

  const { declarations, bindings, warnings } =
    await prepareMcpTools(mcpServers);

  for (const warning of warnings) {
    emit({ type: "text", text: `\n\n> ⚠️ ${warning}\n` });
  }

  if (declarations.length === 0) {
    const model = await streamModelText({
      ai,
      models: activeModels,
      contents,
      emit,
      signal,
    });
    return { model };
  }

  const toolsConfig = {
    tools: [{ functionDeclarations: declarations }],
    automaticFunctionCalling: { disable: true as const },
  };

  let selectedModel = activeModels[0];

  for (let round = 0; round < MAX_TOOL_ROUNDS; round += 1) {
    if (signal?.aborted) break;

    const { value: response, model } = await withGeminiModelFallback({
      models: activeModels,
      emit,
      run: (candidate) =>
        ai.models.generateContent({
          model: candidate,
          contents,
          config: toolsConfig,
        }),
    });

    selectedModel = model;
    // 과부하로 하위 모델로 내려갔다면 이후 라운드도 그 모델부터 시도
    const modelIndex = activeModels.indexOf(model);
    if (modelIndex > 0) {
      activeModels = activeModels.slice(modelIndex);
    }

    const functionCalls = collectFunctionCalls(response);
    if (functionCalls.length === 0) {
      const text = extractText(response);
      if (text) emit({ type: "text", text });
      return { model: selectedModel };
    }

    const modelContent = modelContentFromResponse(response);
    if (modelContent) {
      contents.push(modelContent);
    } else {
      contents.push({
        role: "model",
        parts: functionCalls.map((call) => ({ functionCall: call })),
      });
    }

    const responseParts: Part[] = [];

    for (const call of functionCalls) {
      if (signal?.aborted) break;

      const name = call.name ?? "";
      const args = (call.args ?? {}) as Record<string, unknown>;
      const binding = bindings.get(name);
      const invocationId = call.id ?? crypto.randomUUID();

      if (!binding) {
        emit({
          type: "tool_call",
          id: invocationId,
          serverId: "unknown",
          serverName: "unknown",
          toolName: name,
          arguments: args,
        });
        emit({
          type: "tool_result",
          id: invocationId,
          error: `알 수 없는 도구: ${name}`,
        });
        responseParts.push({
          functionResponse: {
            id: call.id,
            name,
            response: { error: `Unknown tool: ${name}` },
          },
        });
        continue;
      }

      emit({
        type: "tool_call",
        id: invocationId,
        serverId: binding.serverId,
        serverName: binding.serverName,
        toolName: binding.toolName,
        arguments: args,
      });

      const executed = await executeBoundTool(binding, args);

      if (executed.ok) {
        const serialized = serializeToolResult(executed.result);
        emit({
          type: "tool_result",
          id: invocationId,
          result: serialized,
        });
        responseParts.push({
          functionResponse: {
            id: call.id,
            name,
            response: serialized,
          },
        });
      } else {
        emit({
          type: "tool_result",
          id: invocationId,
          error: executed.error,
        });
        responseParts.push({
          functionResponse: {
            id: call.id,
            name,
            response: { error: executed.error },
          },
        });
      }
    }

    contents.push({
      role: "user",
      parts: responseParts,
    });
  }

  // 도구 라운드 한도 초과 시 도구 없이 최종 답변 생성
  selectedModel = await streamModelText({
    ai,
    models: activeModels,
    contents,
    emit,
    signal,
    config: {
      toolConfig: {
        functionCallingConfig: { mode: FunctionCallingConfigMode.NONE },
      },
    },
  });

  return { model: selectedModel };
}

export function createSseReadableStream(options: {
  run: (emit: Emit) => Promise<{ model: string }>;
}): Response {
  const encoder = new TextEncoder();
  let selectedModel = "";

  const readable = new ReadableStream({
    async start(controller) {
      const emit: Emit = (event) => {
        controller.enqueue(encoder.encode(encodeSseEvent(event)));
      };

      try {
        const result = await options.run(emit);
        selectedModel = result.model;
        emit({ type: "done", model: selectedModel });
        controller.close();
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "알 수 없는 오류";
        emit({ type: "error", error: message });
        emit({ type: "done" });
        controller.close();
      }
    },
  });

  return new Response(readable, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
      ...(selectedModel ? { "X-LLM-Model": selectedModel } : {}),
    },
  });
}
