type ErrorLike = {
  message?: unknown;
  status?: unknown;
  code?: unknown;
  cause?: unknown;
  error?: {
    code?: unknown;
    status?: unknown;
    message?: unknown;
  };
};

function asNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

function asString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value : undefined;
}

export function getErrorPayload(error: unknown): {
  code?: number;
  status?: string;
  message: string;
} {
  if (!error) {
    return { message: "Unknown error" };
  }

  if (typeof error === "object") {
    const err = error as ErrorLike;
    const nested = err.error;

    const statusCode =
      asNumber(err.status) ??
      asNumber(err.code) ??
      asNumber(nested?.code) ??
      asNumber(nested?.status);

    const statusText =
      asString(nested?.status) ??
      (typeof err.status === "string" ? err.status : undefined);

    const directMessage =
      asString(err.message) ?? asString(nested?.message);

    if (directMessage) {
      try {
        const parsed = JSON.parse(directMessage) as {
          error?: { code?: number; status?: string; message?: string };
        };
        if (parsed.error) {
          return {
            code: parsed.error.code ?? statusCode,
            status: parsed.error.status ?? statusText,
            message: parsed.error.message ?? directMessage,
          };
        }
      } catch {
        // plain string message
      }

      return {
        code: statusCode,
        status: statusText,
        message: directMessage,
      };
    }

    if (statusCode !== undefined) {
      return {
        code: statusCode,
        status: statusText,
        message: `HTTP ${statusCode}`,
      };
    }

    if (err.cause) {
      return getErrorPayload(err.cause);
    }
  }

  const raw = error instanceof Error ? error.message : String(error);
  return { message: raw };
}

export function isQuotaError(error: unknown): boolean {
  const payload = getErrorPayload(error);
  const text =
    `${payload.code ?? ""} ${payload.status ?? ""} ${payload.message}`.toLowerCase();

  return (
    payload.code === 429 ||
    text.includes("resource_exhausted") ||
    text.includes("quota") ||
    text.includes("rate-limit") ||
    text.includes("rate limit")
  );
}

/** 서버 과부하/바쁨(503 UNAVAILABLE 등). 쿼터 초과(429)는 제외. */
export function isOverloadedError(error: unknown): boolean {
  if (isQuotaError(error)) return false;

  const payload = getErrorPayload(error);
  const text =
    `${payload.code ?? ""} ${payload.status ?? ""} ${payload.message}`.toLowerCase();

  return (
    payload.code === 503 ||
    payload.code === 502 ||
    payload.code === 504 ||
    text.includes("unavailable") ||
    text.includes("high demand") ||
    text.includes("overloaded") ||
    text.includes("too busy") ||
    text.includes("server busy") ||
    text.includes("capacity") ||
    text.includes("바쁨") ||
    text.includes("과부하") ||
    text.includes("일시적으로")
  );
}

export function formatGeminiError(error: unknown): string {
  const payload = getErrorPayload(error);

  if (isQuotaError(error)) {
    return "무료 할당량(쿼터)을 초과했습니다. 잠시 후 다시 시도하거나 다른 모델/플랜을 확인해 주세요.";
  }

  if (isOverloadedError(error)) {
    return "모델이 과부하 상태입니다. 잠시 후 다시 시도해 주세요.";
  }

  return payload.message || "Gemini 요청에 실패했습니다.";
}

export function buildGeminiModelFallbackChain(options: {
  primary: string;
  fallback?: string | null;
  extras?: string[] | null;
}): string[] {
  const defaults = ["gemini-3.8-flash", "gemini-2.0-flash"];
  const ordered = [
    options.primary,
    options.fallback?.trim() || "",
    ...(options.extras ?? []),
    ...defaults,
  ]
    .map((model) => model.trim())
    .filter(Boolean);

  const unique: string[] = [];
  for (const model of ordered) {
    if (!unique.includes(model)) unique.push(model);
  }
  return unique;
}
