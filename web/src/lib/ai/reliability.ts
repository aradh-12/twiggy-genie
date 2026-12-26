import { getGeminiClient, getGeminiModel } from "./client";
import type { GenerateContentParameters } from "@google/genai";

function isTemporaryError(error: unknown): boolean {
  const err = error as {
    status?: number;
    message?: string;
  };

  return (
    [429, 500, 502, 503, 504].includes(Number(err?.status)) ||
    /\b(429|500|502|503|504)\b|fetch failed|high demand/i.test(
      err?.message ?? ""
    )
  );
}

export async function generateWithFallback(
  params: GenerateContentParameters
) {
  const ai = getGeminiClient();

  const models = [...new Set([
    params.model || getGeminiModel(),
    getGeminiModel(),
    process.env.GEMINI_FALLBACK_MODEL ||
      "gemini-3.5-flash",
  ])];

  // Retry generation only; tool mutations are never retried here.
  for (let attempt = 0; attempt < 2; attempt++) {
    for (const model of models) {
      try {
        const response = await ai.models.generateContent({ ...params, model });
        return { response, model };
      } catch (error) {
        if (!isTemporaryError(error)) throw error;
        if (attempt === 1 && model === models[models.length - 1]) throw error;
        console.warn(`Gemini temporarily unavailable (${model}), attempt ${attempt + 1}.`);
      }
    }
    if (attempt < 1) await new Promise(resolve => setTimeout(resolve, 2000 * 2 ** attempt));
  }
  throw new Error("No Gemini model available");
}
export async function generateTextStream(
  params: GenerateContentParameters,
  onText: (text: string) => void
) {
  const ai = getGeminiClient();

  const stream = await ai.models.generateContentStream({
    ...params,
    config: {
      ...params.config,
      tools: [],
    },
  });

  let reply = "";

  for await (const chunk of stream) {
    const text = chunk.text ?? "";

    if (text) {
      reply += text;
      onText(text);
    }
  }

  return reply;
}