import {
  executeBoundTool,
  prepareBoundMcpTools,
  serializeToolResult,
  toOpenAITools,
  type BoundMcpTool,
} from "@/lib/llm/mcp-tools";
import type { ChatSseEvent } from "@/types/chat";
import type { McpServerConfig } from "@/types/mcp";

const MAX_TOOL_ROUNDS = 5;

export type ChatMessageInput = {
  role: "user" | "assistant";
  content: string;
};

type Emit = (event: ChatSseEvent) => void;

type OpenAIMessage =
  | { role: "system" | "user" | "assistant"; content: string | null; tool_calls?: OpenAIToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };

type OpenAIToolCall = {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
};

type ProviderConfig = {
  id: "groq" | "openrouter";
  label: string;
  apiKey: string;
  baseUrl: string;
  model: string;
  extraHeaders?: Record<string, string>;
};

function parseArgs(raw: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // ignore
  }
  return {};
}

async function readErrorMessage(response: Response): Promise<string> {
  const text = await response.text();
  try {
    const json = JSON.parse(text) as {
      error?: { message?: string; code?: string | number };
    };
    if (json.error?.message) {
      return JSON.stringify({
        error: {
          code: response.status,
          status: json.error.code ?? response.statusText,
          message: json.error.message,
        },
      });
    }
  } catch {
    // plain text
  }
  return JSON.stringify({
    error: {
      code: response.status,
      status: response.statusText,
      message: text || `HTTP ${response.status}`,
    },
  });
}

async function chatCompletion(options: {
  provider: ProviderConfig;
  messages: OpenAIMessage[];
  tools?: ReturnType<typeof toOpenAITools>;
  stream?: boolean;
  signal?: AbortSignal;
}): Promise<Response> {
  const { provider, messages, tools, stream = false, signal } = options;

  const response = await fetch(`${provider.baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${provider.apiKey}`,
      "Content-Type": "application/json",
      ...(provider.extraHeaders ?? {}),
    },
    body: JSON.stringify({
      model: provider.model,
      messages,
      stream,
      ...(tools && tools.length > 0
        ? { tools, tool_choice: "auto" }
        : {}),
    }),
    signal,
  });

  if (!response.ok) {
    throw new Error(await readErrorMessage(response));
  }

  return response;
}

async function completeOnce(options: {
  provider: ProviderConfig;
  messages: OpenAIMessage[];
  tools?: ReturnType<typeof toOpenAITools>;
  signal?: AbortSignal;
}): Promise<{
  content: string;
  toolCalls: OpenAIToolCall[];
}> {
  const response = await chatCompletion({ ...options, stream: false });
  const json = (await response.json()) as {
    choices?: Array<{
      message?: {
        content?: string | null;
        tool_calls?: OpenAIToolCall[];
      };
    }>;
  };

  const message = json.choices?.[0]?.message;
  return {
    content: message?.content ?? "",
    toolCalls: message?.tool_calls ?? [],
  };
}

async function streamText(options: {
  provider: ProviderConfig;
  messages: OpenAIMessage[];
  emit: Emit;
  signal?: AbortSignal;
}): Promise<void> {
  const response = await chatCompletion({ ...options, stream: true });
  if (!response.body) {
    throw new Error("스트리밍 응답 본문이 없습니다.");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("data:")) continue;
      const data = trimmed.slice(5).trim();
      if (!data || data === "[DONE]") continue;
      try {
        const chunk = JSON.parse(data) as {
          choices?: Array<{ delta?: { content?: string } }>;
        };
        const text = chunk.choices?.[0]?.delta?.content;
        if (text) options.emit({ type: "text", text });
      } catch {
        // ignore malformed SSE chunk
      }
    }
  }
}

async function runToolRound(options: {
  bindings: Map<string, BoundMcpTool>;
  toolCalls: OpenAIToolCall[];
  emit: Emit;
  signal?: AbortSignal;
}): Promise<OpenAIMessage[]> {
  const toolMessages: OpenAIMessage[] = [];

  for (const call of options.toolCalls) {
    if (options.signal?.aborted) break;

    const name = call.function.name;
    const args = parseArgs(call.function.arguments);
    const binding = options.bindings.get(name);
    const invocationId = call.id || crypto.randomUUID();

    if (!binding) {
      options.emit({
        type: "tool_call",
        id: invocationId,
        serverId: "unknown",
        serverName: "unknown",
        toolName: name,
        arguments: args,
      });
      options.emit({
        type: "tool_result",
        id: invocationId,
        error: `알 수 없는 도구: ${name}`,
      });
      toolMessages.push({
        role: "tool",
        tool_call_id: call.id,
        content: JSON.stringify({ error: `Unknown tool: ${name}` }),
      });
      continue;
    }

    options.emit({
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
      options.emit({
        type: "tool_result",
        id: invocationId,
        result: serialized,
      });
      toolMessages.push({
        role: "tool",
        tool_call_id: call.id,
        content: JSON.stringify(serialized),
      });
    } else {
      options.emit({
        type: "tool_result",
        id: invocationId,
        error: executed.error,
      });
      toolMessages.push({
        role: "tool",
        tool_call_id: call.id,
        content: JSON.stringify({ error: executed.error }),
      });
    }
  }

  return toolMessages;
}

export async function runOpenAICompatibleChat(options: {
  provider: ProviderConfig;
  messages: ChatMessageInput[];
  mcpServers: McpServerConfig[];
  emit: Emit;
  signal?: AbortSignal;
}): Promise<{ model: string }> {
  const { provider, messages, mcpServers, emit, signal } = options;

  const openaiMessages: OpenAIMessage[] = messages.map((message) => ({
    role: message.role,
    content: message.content,
  }));

  if (mcpServers.length === 0) {
    await streamText({
      provider,
      messages: openaiMessages,
      emit,
      signal,
    });
    return { model: `${provider.id}:${provider.model}` };
  }

  const { declarations, bindings, warnings } =
    await prepareBoundMcpTools(mcpServers);

  for (const warning of warnings) {
    emit({ type: "text", text: `\n\n> ⚠️ ${warning}\n` });
  }

  const tools = toOpenAITools(declarations);
  if (tools.length === 0) {
    await streamText({
      provider,
      messages: openaiMessages,
      emit,
      signal,
    });
    return { model: `${provider.id}:${provider.model}` };
  }

  for (let round = 0; round < MAX_TOOL_ROUNDS; round += 1) {
    if (signal?.aborted) break;

    const completion = await completeOnce({
      provider,
      messages: openaiMessages,
      tools,
      signal,
    });

    if (completion.toolCalls.length === 0) {
      if (completion.content) {
        emit({ type: "text", text: completion.content });
      } else {
        await streamText({
          provider,
          messages: openaiMessages,
          emit,
          signal,
        });
      }
      return { model: `${provider.id}:${provider.model}` };
    }

    openaiMessages.push({
      role: "assistant",
      content: completion.content || null,
      tool_calls: completion.toolCalls,
    });

    const toolMessages = await runToolRound({
      bindings,
      toolCalls: completion.toolCalls,
      emit,
      signal,
    });
    openaiMessages.push(...toolMessages);
  }

  await streamText({
    provider,
    messages: openaiMessages,
    emit,
    signal,
  });

  return { model: `${provider.id}:${provider.model}` };
}

export function getConfiguredOpenAIProviders(): ProviderConfig[] {
  const providers: ProviderConfig[] = [];

  const groqKey = process.env.GROQ_API_KEY?.trim();
  if (groqKey) {
    providers.push({
      id: "groq",
      label: "Groq",
      apiKey: groqKey,
      baseUrl:
        process.env.GROQ_BASE_URL?.trim() ||
        "https://api.groq.com/openai/v1",
      model: process.env.GROQ_MODEL?.trim() || "openai/gpt-oss-20b",
    });
  }

  const openRouterKey = process.env.OPENROUTER_API_KEY?.trim();
  if (openRouterKey) {
    providers.push({
      id: "openrouter",
      label: "OpenRouter",
      apiKey: openRouterKey,
      baseUrl:
        process.env.OPENROUTER_BASE_URL?.trim() ||
        "https://openrouter.ai/api/v1",
      model:
        process.env.OPENROUTER_MODEL?.trim() || "openrouter/free",
      extraHeaders: {
        "HTTP-Referer":
          process.env.OPENROUTER_SITE_URL?.trim() ||
          "http://localhost:3000",
        "X-Title":
          process.env.OPENROUTER_APP_NAME?.trim() || "ai-chat-app",
      },
    });
  }

  return providers;
}
