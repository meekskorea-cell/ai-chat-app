"use client";

import { cn } from "cn";
import { MarkdownContent } from "@/components/chat/markdown-content";
import { McpToolCard } from "@/components/chat/mcp-tool-card";
import type { ChatMessage as ChatMessageType } from "@/types/chat";

type ChatMessageProps = {
  message: ChatMessageType;
  isStreaming?: boolean;
};

export function ChatMessage({ message, isStreaming = false }: ChatMessageProps) {
  const isUser = message.role === "user";
  const toolInvocations = message.toolInvocations ?? [];

  return (
    <div
      className={cn("flex w-full", isUser ? "justify-end" : "justify-start")}
    >
      <div
        className={cn(
          "flex max-w-[85%] flex-col gap-2",
          isUser ? "items-end" : "items-stretch"
        )}
      >
        {toolInvocations.length > 0 ? (
          <div className="flex w-full flex-col gap-2">
            {toolInvocations.map((invocation) => (
              <McpToolCard key={invocation.id} invocation={invocation} />
            ))}
          </div>
        ) : null}

        {isUser || message.content || isStreaming ? (
          <div
            className={cn(
              "rounded-2xl px-4 py-3 text-sm leading-relaxed break-words",
              isUser
                ? "bg-primary text-primary-foreground whitespace-pre-wrap"
                : "bg-muted text-foreground"
            )}
          >
            {isUser ? (
              message.content
            ) : message.content ? (
              <MarkdownContent content={message.content} />
            ) : isStreaming ? (
              toolInvocations.length > 0 ? (
                <span className="text-muted-foreground">
                  도구 결과를 바탕으로 답변을 작성하는 중…
                </span>
              ) : (
                "…"
              )
            ) : null}
            {isStreaming && message.content ? (
              <span className="ml-0.5 inline-block h-4 w-1 animate-pulse bg-foreground/60 align-middle" />
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
