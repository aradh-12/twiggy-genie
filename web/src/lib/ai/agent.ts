import type { Content, Part } from "@google/genai";
import { getGeminiModel } from "./client";
import { GENIE_SYSTEM_PROMPT } from "./prompt";
import { connectGenieTools } from "./tools";
import {
  getGeminiFunctions,
  executeGenieTool,
} from "./functions";
import { generateWithFallback } from "./reliability";
export type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

const MAX_TOOL_ROUNDS = 8;
const MAX_TOOL_CALLS = 16;

export async function runGenieAgent(
  token: string,
  message: string,
  history: ChatMessage[] = [],
  onEvent?: (event: Record<string, unknown>) => void
)  {
  let model = getGeminiModel();

  const connection = await connectGenieTools(token);

  const toolTrace: {
    name: string;
    success: boolean;
  }[] = [];

  try {
    const functions = await getGeminiFunctions(
      connection.client
    );

    const contents: Content[] = history
      .slice(-20)
      .map((item) => ({
        role: item.role === "assistant" ? "model" : "user",
        parts: [{ text: item.content }],
      }));

    contents.push({
      role: "user",
      parts: [{ text: message }],
    });

    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      const generation = await generateWithFallback({
        model,
        contents,
        config: {
          systemInstruction: GENIE_SYSTEM_PROMPT,
          tools: [
            {
              functionDeclarations: functions,
            },
          ],
          temperature: 0.3,
          maxOutputTokens: 2048,
        },
      });

      const response = generation.response;
      model = generation.model;

      const calls = response.functionCalls ?? [];

      if (calls.length === 0) {
        return {
          reply:
            response.text ||
            "I could not generate a response. Please try again.",
          toolTrace,
          model,
        };
      }

      const modelContent =
        response.candidates?.[0]?.content;

      if (!modelContent) {
        throw new Error("Missing model content");
      }

      contents.push(modelContent);

      const toolResponses: Part[] = [];

      for (const call of calls) {
        if (toolTrace.length >= MAX_TOOL_CALLS) {
          return {
            reply:
              "I reached the action limit. Please review your cart before continuing.",
            toolTrace,
            model,
          };
        }

        const name = call.name ?? "";
        onEvent?.({
  type: "tool_start",
  tool: name,
});

        const result = await executeGenieTool(
          connection.client,
          name,
          call.args ?? {}
        );

        toolTrace.push({
          name,
          success: result.success,
        });
        onEvent?.({
  type: "tool_end",
  tool: name,
  success: result.success,
});

        toolResponses.push({
          functionResponse: {
            name,
            ...(call.id ? { id: call.id } : {}),
            response: result,
          },
        });
      }

      contents.push({
        role: "user",
        parts: toolResponses,
      });
    }

    return {
      reply:
        "I need another message to complete this request. Please review your cart before continuing.",
      toolTrace,
      model,
    };

  } finally {
    await connection.close();
  }
}