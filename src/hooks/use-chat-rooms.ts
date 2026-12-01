"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  createChatRoomInSupabase,
  deleteChatRoomInSupabase,
  loadChatStoreFromSupabase,
  replaceRoomMessagesInSupabase,
  setActiveRoomIdInSupabase,
} from "@/lib/chat/supabase-chat-repository";
import {
  createDefaultStore,
  createRoom,
  deriveRoomTitle,
} from "@/lib/chat-storage";
import type { ChatMessage, ChatRoom, ChatStore } from "@/types/chat";

export function useChatRooms() {
  const [store, setStore] = useState<ChatStore>(() => createDefaultStore());
  const [hydrated, setHydrated] = useState(false);
  const [persistError, setPersistError] = useState<string | null>(null);
  const storeRef = useRef(store);
  storeRef.current = store;

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const loaded = await loadChatStoreFromSupabase();
        if (cancelled) return;
        setStore(loaded);
        setPersistError(null);
      } catch (error) {
        if (cancelled) return;
        const room = createRoom();
        setStore({ rooms: [room], activeRoomId: room.id });
        setPersistError(
          error instanceof Error
            ? error.message
            : "Supabase에서 채팅 기록을 불러오지 못했습니다."
        );
      } finally {
        if (!cancelled) setHydrated(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const activeRoom = useMemo(() => {
    return (
      store.rooms.find((room) => room.id === store.activeRoomId) ??
      store.rooms[0]
    );
  }, [store]);

  const persistRoom = async (room: ChatRoom) => {
    try {
      await replaceRoomMessagesInSupabase(room);
      setPersistError(null);
    } catch (error) {
      setPersistError(
        error instanceof Error
          ? error.message
          : "채팅 저장에 실패했습니다."
      );
    }
  };

  const setActiveRoomId = (roomId: string) => {
    setStore((prev) => {
      if (!prev.rooms.some((room) => room.id === roomId)) return prev;
      return { ...prev, activeRoomId: roomId };
    });
    void setActiveRoomIdInSupabase(roomId).catch((error: unknown) => {
      setPersistError(
        error instanceof Error
          ? error.message
          : "활성 채팅방 저장에 실패했습니다."
      );
    });
  };

  const createChatRoom = () => {
    const room = createRoom();
    setStore((prev) => ({
      rooms: [room, ...prev.rooms],
      activeRoomId: room.id,
    }));
    void (async () => {
      try {
        await createChatRoomInSupabase(room);
        await setActiveRoomIdInSupabase(room.id);
        setPersistError(null);
      } catch (error) {
        setPersistError(
          error instanceof Error
            ? error.message
            : "채팅방 생성에 실패했습니다."
        );
      }
    })();
    return room.id;
  };

  const deleteChatRoom = (roomId: string) => {
    let nextActiveId = "";
    setStore((prev) => {
      const remaining = prev.rooms.filter((room) => room.id !== roomId);
      if (remaining.length === 0) {
        const room = createRoom();
        nextActiveId = room.id;
        void (async () => {
          try {
            await deleteChatRoomInSupabase(roomId);
            await createChatRoomInSupabase(room);
            await setActiveRoomIdInSupabase(room.id);
            setPersistError(null);
          } catch (error) {
            setPersistError(
              error instanceof Error
                ? error.message
                : "채팅방 삭제에 실패했습니다."
            );
          }
        })();
        return { rooms: [room], activeRoomId: room.id };
      }

      nextActiveId =
        prev.activeRoomId === roomId ? remaining[0].id : prev.activeRoomId;

      void (async () => {
        try {
          await deleteChatRoomInSupabase(roomId);
          if (prev.activeRoomId === roomId) {
            await setActiveRoomIdInSupabase(nextActiveId);
          }
          setPersistError(null);
        } catch (error) {
          setPersistError(
            error instanceof Error
              ? error.message
              : "채팅방 삭제에 실패했습니다."
          );
        }
      })();

      return {
        rooms: remaining,
        activeRoomId: nextActiveId,
      };
    });
  };

  const setMessages = (
    updater: ChatMessage[] | ((prev: ChatMessage[]) => ChatMessage[])
  ) => {
    setStore((prev) => {
      const current =
        prev.rooms.find((room) => room.id === prev.activeRoomId) ??
        prev.rooms[0];
      if (!current) return prev;

      const nextMessages =
        typeof updater === "function" ? updater(current.messages) : updater;

      const previousAutoTitle = deriveRoomTitle(current.messages);
      const shouldRetitle =
        current.messages.length === 0 || current.title === previousAutoTitle;

      const nextRoom: ChatRoom = {
        ...current,
        messages: nextMessages,
        updatedAt: Date.now(),
        title: shouldRetitle ? deriveRoomTitle(nextMessages) : current.title,
      };

      return {
        ...prev,
        rooms: prev.rooms
          .map((room) => (room.id === current.id ? nextRoom : room))
          .sort((a, b) => b.updatedAt - a.updatedAt),
      };
    });
  };

  const persistActiveRoom = async (messagesOverride?: ChatMessage[]) => {
    const current = storeRef.current;
    const room =
      current.rooms.find((item) => item.id === current.activeRoomId) ??
      current.rooms[0];
    if (!room) return;

    const messages = messagesOverride ?? room.messages;
    const previousAutoTitle = deriveRoomTitle(room.messages);
    const shouldRetitle =
      room.messages.length === 0 || room.title === previousAutoTitle;

    await persistRoom({
      ...room,
      messages,
      updatedAt: Date.now(),
      title: shouldRetitle ? deriveRoomTitle(messages) : room.title,
    });
  };

  const clearMessages = () => {
    setMessages([]);
    void persistActiveRoom([]);
  };

  return {
    rooms: store.rooms,
    activeRoom,
    activeRoomId: store.activeRoomId,
    messages: activeRoom?.messages ?? [],
    hydrated,
    persistError,
    setActiveRoomId,
    createChatRoom,
    deleteChatRoom,
    setMessages,
    persistActiveRoom,
    clearMessages,
  };
}
