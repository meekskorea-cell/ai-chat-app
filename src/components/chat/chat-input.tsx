"use client";

import { FormEvent, KeyboardEvent, useRef } from "react";
import { SendHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

type ChatInputProps = {
  onSend: (message: string) => void;
  disabled?: boolean;
};

export function ChatInput({ onSend, disabled = false }: ChatInputProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    const value = textareaRef.current?.value.trim() ?? "";
    if (!value || disabled) return;
    onSend(value);
    if (textareaRef.current) {
      textareaRef.current.value = "";
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      submit();
    }
  };

  return (
    <form
      ref={formRef}
      onSubmit={submit}
      className="flex items-end gap-2 border-t border-border bg-background p-4"
    >
      <Textarea
        ref={textareaRef}
        rows={1}
        placeholder="메시지를 입력하세요… (Enter 전송, Shift+Enter 줄바꿈)"
        disabled={disabled}
        onKeyDown={onKeyDown}
        className="max-h-40 min-h-11 resize-none"
      />
      <Button
        type="submit"
        size="icon"
        disabled={disabled}
        aria-label="메시지 보내기"
        className="shrink-0"
      >
        <SendHorizontal />
      </Button>
    </form>
  );
}
