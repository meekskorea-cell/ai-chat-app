"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Eraser, Menu, MessagesSquare, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ChatInput } from "@/components/chat/chat-input";
import { ChatMessage } from "@/components/chat/chat-message";
import { ChatSidebar } from "@/components/chat/chat-sidebar";
import { McpServerPicker } from "@/components/chat/mcp-server-picker";
import { useChatRooms } from "@/hooks/use-chat-rooms";
import { parseSseChunk } from "@/lib/chat/sse";
import {
  loadEnabledMcpServerIds,
  saveEnabledMcpServerIds,
} from "@/lib/mcp/enabled-storage";
import { loadMcpServers } from "@/lib/mcp/server-storage";
import type {
  ChatMessage as ChatMessageType,
  McpToolInvocation,
} from "@/types/chat";
import type { McpServerConfig } from "@/types/mcp";

function createMessage(
  role: ChatMessageType["role"],
  content: string,
  toolInvocations?: McpToolInvocation[]
): ChatMessageType {
  return {
    id: crypto.randomUUID(),
    role,
    content,
    createdAt: Date.now(),
    ...(toolInvocations ? { toolInvocations } : {}),
  };
}

export function ChatApp() {
  const {
    rooms,
    activeRoom,
    activeRoomId,
    messages,
    setMessages,
    persistActiveRoom,
    clearMessages,
    hydrated,
    persistError,
    setActiveRoomId,
    createChatRoom,
    deleteChatRoom,
  } = useChatRooms();

  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingMessageId, setStreamingMessageId] = useState<string | null>(
    null
  );
  const [error, setError] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [mcpServers, setMcpServers] = useState<McpServerConfig[]>([]);
  const [enabledMcpIds, setEnabledMcpIds] = useState<string[]>([]);
  const bottomRef = useRef<HTMLDivElement>(null);
  const draftMessagesRef = useRef<ChatMessageType[]>(messages);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [servers, enabled] = await Promise.all([
          loadMcpServers(),
          loadEnabledMcpServerIds(),
        ]);
        if (cancelled) return;
        setMcpServers(servers);
        setEnabledMcpIds(enabled);
      } catch (err) {
        if (cancelled) return;
        setError(
          err instanceof Error
            ? err.message
            : "MCP 설정을 Supabase에서 불러오지 못했습니다."
        );
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isStreaming]);

  const toggleMcpServer = (serverId: string) => {
    setEnabledMcpIds((prev) => {
      const next = prev.includes(serverId)
        ? prev.filter((id) => id !== serverId)
        : [...prev, serverId];
      void saveEnabledMcpServerIds(next).catch((err: unknown) => {
        setError(
          err instanceof Error
            ? err.message
            : "MCP 활성 서버 저장에 실패했습니다."
        );
      });
      return next;
    });
  };

  const updateAssistant = (
    assistantId: string,
    updater: (message: ChatMessageType) => ChatMessageType
  ) => {
    setMessages((prev) => {
      const next = prev.map((message) =>
        message.id === assistantId ? updater(message) : message
      );
      draftMessagesRef.current = next;
      return next;
    });
  };

  const sendMessage = async (content: string) => {
    if (isStreaming) return;

    setError(null);

    const userMessage = createMessage("user", content);
    const assistantMessage = createMessage("assistant", "", []);

    const nextMessages = [...messages, userMessage, assistantMessage];
    draftMessagesRef.current = nextMessages;
    setMessages(nextMessages);
    setStreamingMessageId(assistantMessage.id);
    setIsStreaming(true);

    const enabledServers = mcpServers.filter((server) =>
      enabledMcpIds.includes(server.id)
    );

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: nextMessages
            .filter((message) => message.id !== assistantMessage.id)
            .map(({ role, content: text }) => ({ role, content: text })),
          mcpServers: enabledServers,
        }),
      });

      if (!response.ok) {
        let message = "요청에 실패했습니다.";
        try {
          const data = (await response.json()) as { error?: string };
          if (data.error) message = data.error;
        } catch {
          // ignore parse errors
        }
        throw new Error(message);
      }

      if (!response.body) {
        throw new Error("스트리밍 응답을 받지 못했습니다.");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let assistantText = "";
      let streamError: string | null = null;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const parsed = parseSseChunk(buffer);
        buffer = parsed.rest;

        for (const event of parsed.events) {
          if (event.type === "text") {
            assistantText += event.text;
            const snapshot = assistantText;
            updateAssistant(assistantMessage.id, (message) => ({
              ...message,
              content: snapshot,
            }));
          } else if (event.type === "tool_call") {
            const invocation: McpToolInvocation = {
              id: event.id,
              serverId: event.serverId,
              serverName: event.serverName,
              toolName: event.toolName,
              arguments: event.arguments,
              status: "running",
            };
            updateAssistant(assistantMessage.id, (message) => ({
              ...message,
              toolInvocations: [...(message.toolInvocations ?? []), invocation],
            }));
          } else if (event.type === "tool_result") {
            updateAssistant(assistantMessage.id, (message) => ({
              ...message,
              toolInvocations: (message.toolInvocations ?? []).map((item) =>
                item.id === event.id
                  ? {
                      ...item,
                      status: event.error ? "error" : "done",
                      result: event.result,
                      error: event.error,
                    }
                  : item
              ),
            }));
          } else if (event.type === "error") {
            streamError = event.error;
          }
        }
      }

      // flush remaining buffer
      if (buffer.trim()) {
        const parsed = parseSseChunk(`${buffer}\n\n`);
        for (const event of parsed.events) {
          if (event.type === "text") {
            assistantText += event.text;
          } else if (event.type === "error") {
            streamError = event.error;
          }
        }
        if (assistantText) {
          updateAssistant(assistantMessage.id, (message) => ({
            ...message,
            content: assistantText,
          }));
        }
      }

      if (streamError) {
        throw new Error(streamError);
      }

      if (!assistantText.trim()) {
        updateAssistant(assistantMessage.id, (message) => ({
          ...message,
          content:
            message.toolInvocations && message.toolInvocations.length > 0
              ? "도구는 실행되었지만 최종 응답 텍스트가 비어 있습니다."
              : message.content,
        }));
      }
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "알 수 없는 오류가 발생했습니다.";
      setError(message);
      setMessages((prev) => {
        const target = prev.find((item) => item.id === assistantMessage.id);
        if (target && (target.content || (target.toolInvocations?.length ?? 0) > 0)) {
          return prev;
        }
        return prev.filter((item) => item.id !== assistantMessage.id);
      });
    } finally {
      setStreamingMessageId(null);
      setIsStreaming(false);
      // 스트리밍 중 토큰 단위 저장은 하지 않고, 종료 시점 draft로 한 번만 저장
      void persistActiveRoom(draftMessagesRef.current);
    }
  };

  return (
    <div className="flex h-dvh bg-background">
      <ChatSidebar
        rooms={rooms}
        activeRoomId={activeRoomId}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onSelectRoom={(roomId) => {
          if (isStreaming) return;
          setActiveRoomId(roomId);
          setError(null);
          setSidebarOpen(false);
        }}
        onCreateRoom={() => {
          if (isStreaming) return;
          createChatRoom();
          setError(null);
          setSidebarOpen(false);
        }}
        onDeleteRoom={(roomId) => {
          if (isStreaming) return;
          deleteChatRoom(roomId);
          setError(null);
        }}
        disabled={!hydrated || isStreaming}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              className="md:hidden"
              onClick={() => setSidebarOpen(true)}
              aria-label="채팅방 목록 열기"
            >
              <Menu />
            </Button>
            <div className="flex size-8 items-center justify-center rounded-lg bg-foreground text-background">
              <MessagesSquare className="size-4" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-semibold tracking-tight">
                {activeRoom?.title ?? "AI Chat"}
              </h1>
              <p className="text-xs text-muted-foreground">
                Gemini · Supabase
                {enabledMcpIds.length > 0
                  ? ` · MCP ${enabledMcpIds.length}`
                  : ""}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Link href="/inspector">
              <Button variant="outline" size="sm">
                <Wrench />
                Inspector
              </Button>
            </Link>
            <Button
              variant="outline"
              size="sm"
              onClick={clearMessages}
              disabled={!hydrated || messages.length === 0 || isStreaming}
            >
              <Eraser />
              기록 삭제
            </Button>
          </div>
        </header>

        <ScrollArea className="min-h-0 flex-1">
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6">
            {!hydrated ? (
              <p className="text-center text-sm text-muted-foreground">
                대화 기록을 불러오는 중…
              </p>
            ) : messages.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 py-24 text-center">
                <h2 className="text-lg font-medium">대화를 시작해 보세요</h2>
                <p className="max-w-sm text-sm text-muted-foreground">
                  하단에서 MCP 서버를 활성화하면 채팅 중 도구를 자동으로
                  사용할 수 있습니다. 기록은 Supabase에 저장됩니다.
                </p>
              </div>
            ) : (
              messages.map((message) => (
                <ChatMessage
                  key={message.id}
                  message={message}
                  isStreaming={
                    isStreaming && message.id === streamingMessageId
                  }
                />
              ))
            )}
            {persistError ? (
              <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {persistError}
              </p>
            ) : null}
            {error ? (
              <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {error}
              </p>
            ) : null}
            <div ref={bottomRef} />
          </div>
        </ScrollArea>

        <div className="mx-auto w-full max-w-3xl">
          <McpServerPicker
            servers={mcpServers}
            enabledIds={enabledMcpIds}
            onToggle={toggleMcpServer}
            disabled={!hydrated || isStreaming}
          />
          <ChatInput onSend={sendMessage} disabled={!hydrated || isStreaming} />
        </div>
      </div>
    </div>
  );
}
