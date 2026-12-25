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
    getGeminiModel(),
    process.env.GEMINI_FALLBACK_MODEL ||
      "gemini-3.5-flash",
  ])];

  for (let i = 0; i < models.length; i++) {
    const model = models[i];

    try {
      const response = await ai.models.generateContent({
        ...params,
        model,
      });

      return { response, model };

    } catch (error) {
      if (
        !isTemporaryError(error) ||
        i === models.length - 1
      ) {
        throw error;
      }

      console.warn(
        "Gemini temporarily unavailable. Switching model."
      );

      await new Promise((resolve) =>
        setTimeout(resolve, 1000)
      );
    }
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