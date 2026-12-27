import { getGeminiClient, getGeminiModel } from "./client";
import type { GenerateContentParameters, GenerateContentResponse, Part } from "@google/genai";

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
  params: GenerateContentParameters,
  onDraft?: (text: string) => void
) {
  const ai = getGeminiClient();

  const models = [...new Set([
    params.model || getGeminiModel(),
    getGeminiModel(),
    process.env.GEMINI_FALLBACK_MODEL ||
      "gemini-3.5-flash",
  ])];

  // Retry generation only; tool mutations are never retried here.
  const limited = new Set<string>();

  for (let attempt = 0; attempt < 2; attempt++) {
    for (const model of models) {
      if (limited.has(model)) continue;
      try {
        if (!onDraft) {
          const response = await ai.models.generateContent({ ...params, model });
          return { response, model };
        }
        const stream = await ai.models.generateContentStream({ ...params, model });
        const parts: Part[] = [];
        let text = "";
        let usageMetadata: GenerateContentResponse["usageMetadata"];
        let finishReason: string | undefined;
        let hasCalls = false;
        for await (const chunk of stream) {
          usageMetadata = chunk.usageMetadata ?? usageMetadata;
          const candidate = chunk.candidates?.[0];
          finishReason = candidate?.finishReason ?? finishReason;
          for (const part of candidate?.content?.parts ?? []) {
            parts.push(part);
            if (part.functionCall) {
              hasCalls = true;
              onDraft("");
            }
            if (part.text && !part.thought) {
              text += part.text;
              if (!hasCalls) onDraft(text);
            }
          }
        }
        if (finishReason !== "STOP") {
          console.warn("[Genie] Incomplete stream; trying non-streaming generation.");
          onDraft("");

          const response = await ai.models.generateContent({
            ...params,
            model
          });

          return { response, model };
        }
        const response = {
          text,
          usageMetadata,
          functionCalls: parts.flatMap(part => part.functionCall ? [part.functionCall] : []),
          candidates: [{ content: { role: "model", parts } }],
        };
        return { response, model };
      } catch (error) {
        onDraft?.("");
        if (!isTemporaryError(error)) throw error;
        const err = error as {
          status?: number;
          message?: string;
        };

        if (
          Number(err?.status) === 429 ||
          /\b429\b/.test(err?.message ?? "")
        ) {
          limited.add(model);
        }

        const remaining = models.slice(
          models.indexOf(model) + 1
        );

        if (
          limited.size === models.length ||
          (attempt === 1 &&
            remaining.every(m => limited.has(m)))
        ) {
          throw error;
        }
        const info = error as {
          status?: number;
          code?: string | number;
          name?: string;
        } | null;

        console.warn(JSON.stringify({
          event: "gemini_retry",
          model,
          attempt: attempt + 1,
          status: info?.status ?? "unknown",
          code: info?.code ?? "unknown",
          name: info?.name ?? "unknown"
        }));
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