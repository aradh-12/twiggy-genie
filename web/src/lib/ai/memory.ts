import { query } from "../db";
import type { ChatMessage } from "./agent";

export async function getChatHistory(
  userId: string
): Promise<ChatMessage[]> {
  const messages = await query<ChatMessage>(
    `SELECT role, content
     FROM chat_messages
     WHERE user_id = $1
     ORDER BY id DESC
     LIMIT 20`,
    [userId]
  );

  return messages.reverse();
}

export async function saveChatExchange(
  userId: string,
  message: string,
  reply: string
) {
  await query(
    `INSERT INTO chat_messages
      (user_id, role, content)
     VALUES
      ($1, 'user', $2),
      ($1, 'assistant', $3)`,
    [userId, message, reply]
  );
}

export async function clearChatHistory(
  userId: string
) {
  await query(
    `DELETE FROM chat_messages
     WHERE user_id = $1`,
    [userId]
  );
}