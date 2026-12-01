import {
  formatGeminiError,
  isOverloadedError,
} from "@/lib/gemini-errors";
import type { ChatSseEvent } from "@/types/chat";

type Emit = (event: ChatSseEvent) => void;

/**
 * 과부하(503 등) 시 다음 하위 모델로 재시도.
 * 아직 사용자에게 본문을 내보내기 전에만 전환하는 용도로 쓴다.
 */
export async function withGeminiModelFallback<T>(options: {
  models: string[];
  emit?: Emit;
  notify?: boolean;
  run: (model: string) => Promise<T>;
}): Promise<{ value: T; model: string }> {
  const { models, emit, notify = true, run } = options;
  if (models.length === 0) {
    throw new Error("사용할 Gemini 모델이 없습니다.");
  }

  let lastError: unknown;

  for (let index = 0; index < models.length; index += 1) {
    const model = models[index];
    try {
      const value = await run(model);
      return { value, model };
    } catch (error) {
      lastError = error;
      const hasNext = index < models.length - 1;
      if (!isOverloadedError(error) || !hasNext) {
        throw error instanceof Error
          ? error
          : new Error(formatGeminiError(error));
      }

      const nextModel = models[index + 1];
      if (notify && emit) {
        emit({
          type: "text",
          text: `\n\n> ⏳ \`${model}\` 과부하로 \`${nextModel}\`로 전환합니다.\n`,
        });
      }
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error(formatGeminiError(lastError));
}
