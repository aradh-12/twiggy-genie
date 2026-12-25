import { getUserId } from "../../../../lib/auth";
import {
  getChatHistory,
  clearChatHistory,
} from "../../../../lib/ai/memory";

export async function GET(request: Request) {
  try {
    const userId = await getUserId(request);

    if (!userId) {
      return Response.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    const messages = await getChatHistory(userId);

    return Response.json(
      { messages },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
  console.error("Chat history GET error:", error);
    return Response.json(
      { error: "Unable to retrieve chat history" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const userId = await getUserId(request);

    if (!userId) {
      return Response.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    await clearChatHistory(userId);

    return Response.json({
      success: true,
      message: "Conversation history cleared",
    });
  } catch (error) {
  console.error("Chat history DELETE error:", error);
    return Response.json(
      { error: "Unable to clear chat history" },
      { status: 500 }
    );
  }
}