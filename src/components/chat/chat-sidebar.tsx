"use client";

import { MessageSquarePlus, MessagesSquare, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "cn";
import type { ChatRoom } from "@/types/chat";

type ChatSidebarProps = {
  rooms: ChatRoom[];
  activeRoomId: string;
  open: boolean;
  onClose: () => void;
  onSelectRoom: (roomId: string) => void;
  onCreateRoom: () => void;
  onDeleteRoom: (roomId: string) => void;
  disabled?: boolean;
};

function formatUpdatedAt(timestamp: number) {
  return new Intl.DateTimeFormat("ko-KR", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(timestamp));
}

export function ChatSidebar({
  rooms,
  activeRoomId,
  open,
  onClose,
  onSelectRoom,
  onCreateRoom,
  onDeleteRoom,
  disabled = false,
}: ChatSidebarProps) {
  return (
    <>
      <button
        type="button"
        aria-label="사이드바 닫기"
        className={cn(
          "fixed inset-0 z-30 bg-black/30 transition-opacity md:hidden",
          open ? "opacity-100" : "pointer-events-none opacity-0"
        )}
        onClick={onClose}
      />

      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex w-72 flex-col border-r border-border bg-background transition-transform md:static md:z-auto md:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full"
        )}
      >
        <div className="flex items-center justify-between border-b border-border px-3 py-3">
          <div className="flex items-center gap-2">
            <div className="flex size-8 items-center justify-center rounded-lg bg-foreground text-background">
              <MessagesSquare className="size-4" />
            </div>
            <div>
              <p className="text-sm font-semibold tracking-tight">AI Chat</p>
              <p className="text-xs text-muted-foreground">채팅방 목록</p>
            </div>
          </div>
          <Button
            variant="ghost"
            size="icon-sm"
            className="md:hidden"
            onClick={onClose}
            aria-label="닫기"
          >
            <X />
          </Button>
        </div>

        <div className="p-3">
          <Button
            className="w-full justify-start"
            onClick={onCreateRoom}
            disabled={disabled}
          >
            <MessageSquarePlus />
            새 채팅
          </Button>
        </div>

        <ScrollArea className="min-h-0 flex-1 px-2 pb-3">
          <div className="flex flex-col gap-1">
            {rooms.map((room) => {
              const isActive = room.id === activeRoomId;
              return (
                <div
                  key={room.id}
                  className={cn(
                    "group flex items-start gap-1 rounded-xl border border-transparent px-2 py-2 transition-colors",
                    isActive
                      ? "border-border bg-muted"
                      : "hover:bg-muted/60"
                  )}
                >
                  <button
                    type="button"
                    className="min-w-0 flex-1 text-left"
                    onClick={() => onSelectRoom(room.id)}
                    disabled={disabled}
                  >
                    <p className="truncate text-sm font-medium">{room.title}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {room.messages.length}개 메시지 ·{" "}
                      {formatUpdatedAt(room.updatedAt)}
                    </p>
                  </button>
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    className="shrink-0 opacity-70 hover:opacity-100 md:opacity-0 md:group-hover:opacity-100"
                    onClick={() => onDeleteRoom(room.id)}
                    disabled={disabled}
                    aria-label={`${room.title} 삭제`}
                  >
                    <Trash2 />
                  </Button>
                </div>
              );
            })}
          </div>
        </ScrollArea>
      </aside>
    </>
  );
}
