const DEVICE_ID_KEY = "ai-chat-app-device-id";

/** 익명 디바이스 식별자. 데이터는 Supabase에 두고, 이 키만 로컬에 유지한다. */
export function getOrCreateDeviceId(): string {
  const existing = window.localStorage.getItem(DEVICE_ID_KEY);
  if (existing) return existing;
  const id = crypto.randomUUID();
  window.localStorage.setItem(DEVICE_ID_KEY, id);
  return id;
}
