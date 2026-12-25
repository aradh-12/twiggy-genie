import { getUserId } from "../../../lib/auth";
import {
  runGenieAgent,
  type ChatMessage,
} 
from "../../../lib/ai/agent";
import {
  getChatHistory,
  saveChatExchange,
} from "../../../lib/ai/memory";

export async function POST(request: Request) {
  try {
    const userId = await getUserId(request);

    if (!userId) {
      return Response.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    const token = request.headers
      .get("Authorization")!
      .slice(7)
      .trim();

    const body = await request.json();

    const { message, history = [] } = body ?? {};

    if (
      typeof message !== "string" ||
      !message.trim() ||
      message.length > 2000
    ) {
      return Response.json(
        { error: "Invalid message" },
        { status: 400 }
      );
    }

    if (
      !Array.isArray(history) ||
      history.length > 20 ||
      !history.every(
        (item: ChatMessage) =>
          item &&
          ["user", "assistant"].includes(item.role) &&
          typeof item.content === "string" &&
          item.content.length <= 4000
      )
    ) {
      return Response.json(
        { error: "Invalid conversation history" },
        { status: 400 }
      );
    }

    const savedHistory = await getChatHistory(userId);

const result = await runGenieAgent(
  token,
  message.trim(),
  savedHistory
);

await saveChatExchange(
  userId,
  message.trim(),
  result.reply
);

    return Response.json(result, {
      headers: {
        "Cache-Control": "no-store",
      },
    });

  } catch (error) {
    if (error instanceof SyntaxError) {
      return Response.json(
        { error: "Invalid JSON" },
        { status: 400 }
      );
    }

    const err = error instanceof Error
      ? error as Error & {
          cause?: {
            code?: string;
            message?: string;
          };
        }
      : new Error("Unknown error");

    const cause = err.cause as {
      code?: string;
      message?: string;
    } | undefined;

    const detail = JSON.stringify({
      name: err.name,
      message: err.message,
      causeCode: cause?.code,
      causeMessage: cause?.message,
      stack: err.stack,
    });

    console.error(
      "Genie chat failed:",
      detail
        .replace(/AIza[A-Za-z0-9_-]+/g, "[REDACTED]")
        .replace(/\b[a-f0-9]{64}\b/gi, "[REDACTED]")
    );

    return Response.json(
      {
        error:
          "Genie is temporarily unavailable. Check your cart before retrying.",
      },
      { status: 500 }
    );
  }
}