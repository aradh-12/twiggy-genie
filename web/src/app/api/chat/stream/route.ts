import { getUserId } from "../../../../lib/auth";
import {
  runGenieAgent,
  type ChatMessage,
} from "../../../../lib/ai/agent";
import {
  getChatHistory,
  saveChatExchange,
} from "../../../../lib/ai/memory";

export async function POST(request: Request) {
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

  let body;

  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: "Invalid JSON" },
      { status: 400 }
    );
  }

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
      { error: "Invalid history" },
      { status: 400 }
    );
  }

  const encoder = new TextEncoder();

  let disconnected = false;

  const stream = new ReadableStream({
    async start(controller) {
      const send = (data: object) => {
        if (!disconnected) {
          controller.enqueue(
            encoder.encode(
              `data: ${JSON.stringify(data)}\n\n`
            )
          );
        }
      };

      try {
        send({
          type: "status",
          message: "Genie is processing your request...",
        });

        const savedHistory = await getChatHistory(userId);

const result = await runGenieAgent(
  token,
  message.trim(),
  savedHistory,
  send
);

await saveChatExchange(
  userId,
  message.trim(),
  result.reply
);

        send({
          type: "result",
          ...result,
        });

        send({ type: "done" });

      } catch {
        send({
          type: "error",
          message:
            "Genie is temporarily unavailable. Check your cart before retrying.",
        });

      } finally {
        if (!disconnected) {
          controller.close();
        }
      }
    },

    cancel() {
      disconnected = true;
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-store",
      "X-Accel-Buffering": "no",
    },
  });
}