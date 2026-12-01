import type { ChatMessage, ChatRoom, ChatStore } from "@/types/chat";

export const LEGACY_MESSAGES_KEY = "ai-chat-app-messages";
export const CHAT_STORE_KEY = "ai-chat-app-rooms";

export function createRoom(title = "새 채팅"): ChatRoom {
  const now = Date.now();
  return {
    id: crypto.randomUUID(),
    title,
    createdAt: now,
    updatedAt: now,
    messages: [],
  };
}

export function createDefaultStore(): ChatStore {
  // prerender에서 crypto.randomUUID()를 쓰지 않도록 고정 placeholder 사용
  const room: ChatRoom = {
    id: "pending",
    title: "새 채팅",
    createdAt: 0,
    updatedAt: 0,
    messages: [],
  };
  return {
    rooms: [room],
    activeRoomId: room.id,
  };
}

function isChatMessage(value: unknown): value is ChatMessage {
  if (!value || typeof value !== "object") return false;
  const message = value as ChatMessage;
  return (
    typeof message.id === "string" &&
    (message.role === "user" || message.role === "assistant") &&
    typeof message.content === "string" &&
    typeof message.createdAt === "number"
  );
}

function isChatRoom(value: unknown): value is ChatRoom {
  if (!value || typeof value !== "object") return false;
  const room = value as ChatRoom;
  return (
    typeof room.id === "string" &&
    typeof room.title === "string" &&
    typeof room.createdAt === "number" &&
    typeof room.updatedAt === "number" &&
    Array.isArray(room.messages) &&
    room.messages.every(isChatMessage)
  );
}

export function loadChatStore(): ChatStore {
  try {
    const rawStore = window.localStorage.getItem(CHAT_STORE_KEY);
    if (rawStore) {
      const parsed = JSON.parse(rawStore) as ChatStore;
      if (
        parsed &&
        Array.isArray(parsed.rooms) &&
        parsed.rooms.length > 0 &&
        parsed.rooms.every(isChatRoom) &&
        typeof parsed.activeRoomId === "string"
      ) {
        const activeExists = parsed.rooms.some(
          (room) => room.id === parsed.activeRoomId
        );
        return {
          rooms: parsed.rooms,
          activeRoomId: activeExists
            ? parsed.activeRoomId
            : parsed.rooms[0].id,
        };
      }
    }

    const legacyRaw = window.localStorage.getItem(LEGACY_MESSAGES_KEY);
    if (legacyRaw) {
      const legacyMessages = JSON.parse(legacyRaw) as ChatMessage[];
      if (Array.isArray(legacyMessages) && legacyMessages.every(isChatMessage)) {
        const room = createRoom(
          legacyMessages.find((message) => message.role === "user")?.content.slice(
            0,
            30
          ) || "이전 대화"
        );
        room.messages = legacyMessages;
        const store = { rooms: [room], activeRoomId: room.id };
        window.localStorage.setItem(CHAT_STORE_KEY, JSON.stringify(store));
        window.localStorage.removeItem(LEGACY_MESSAGES_KEY);
        return store;
      }
    }
  } catch {
    // fall through to default store
  }

  return createDefaultStore();
}

export function saveChatStore(store: ChatStore) {
  window.localStorage.setItem(CHAT_STORE_KEY, JSON.stringify(store));
}

export function deriveRoomTitle(messages: ChatMessage[]): string {
  const firstUserMessage = messages.find(
    (message) => message.role === "user" && message.content.trim()
  );
  if (!firstUserMessage) return "새 채팅";
  const title = firstUserMessage.content.trim().replace(/\s+/g, " ");
  return title.length > 28 ? `${title.slice(0, 28)}…` : title;
}
