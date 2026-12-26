import { getWeatherContext } from "./weather";
import { getUserId } from "../auth";
import { query } from "../db";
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
  onEvent?: (event: Record<string, unknown>) => void,
  onEvalEvent?: (event: Record<string, unknown>) => void
)  {
  let model = getGeminiModel();

  const userId = await getUserId(new Request("http://localhost", {headers: {Authorization: `Bearer ${token}`}}));
  if (!userId) throw new Error("Unauthorized");
  const [profile] = await query<{city:string; diet:string; allergens:string[]; budget:number|null}>(
    "SELECT city, diet, allergens, budget FROM users WHERE id = $1", [userId]);
  if (!profile) throw new Error("Profile not found");
  const localHour = Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      hourCycle: "h23"
    }).format(new Date())
  );

  const mealPeriod =
    localHour >= 5 && localHour < 11 ? "breakfast" :
    localHour >= 11 && localHour < 16 ? "lunch" :
    localHour >= 16 && localHour < 19 ? "evening snacks" :
    localHour >= 19 && localHour < 23 ? "dinner" :
    "late-night food";


  const groupMatch = message.match(
    /\b(?:for|group of)\s+(\d{1,2})\s+(?:people|persons|members|guests)\b/i
  );

  if (groupMatch) {
    const count = Number(groupMatch[1]);

    if (count < 1 || count > 20) {
      return {
        reply: "Please choose a group size between 1 and 20.",
        toolTrace: [],
        model
      };
    }

    if (profile.budget !== null) {
      const perPerson = Math.floor(profile.budget / count);

      if (perPerson < 1) {
        return {
          reply: "Your saved budget is insufficient for this group.",
          toolTrace: [],
          model
        };
      }

      message += `\nGroup planning: ${count} people. ` +
        `Saved total budget Rs ${profile.budget}. ` +
        `Average allowance Rs ${perPerson} per person. ` +
        `Check all dietary restrictions and quantities. ` +
        `Do not place an order without confirmation.`;
    }
  }

  if (/^(checkout|preview order|preview my order|review my order|place my order|order my cart)[.!? ]*$/i.test(message.trim())) {
    const addresses = await query<{
      id: string;
      label: string;
      address: string;
    }>(
      `SELECT id, label, address FROM addresses
       WHERE user_id = $1 AND city = $2
       ORDER BY id`,
      [userId, profile.city]
    );

    if (addresses.length !== 1) {
      return {
        reply: addresses.length === 0
          ? "Please add a delivery address in My profile."
          : "You have multiple delivery addresses. Please select one in the checkout panel.",
        toolTrace: [],
        model
      };
    }

    const checkout = await connectGenieTools(token);

    try {
      const result = await executeGenieTool(
        checkout.client,
        "preview_order",
        { address_id: addresses[0].id }
      );

      const toolTrace = [
        { name: "preview_order", success: result.success }
      ];

      if (!result.success) {
        return {
          reply: "Unable to preview order: " +
            String("error" in result ? result.error : "Validation failed"),
          toolTrace,
          model
        };
      }

      const data = result as Record<string, unknown>;
      const items = Array.isArray(data.items) ? data.items : [];

      const summary = items.map(item =>
        `${item.name} x ${item.quantity} - Rs ${item.price * item.quantity}`
      ).join("\n");

      return {
        reply: "Order preview:\n" + summary +
          "\nTotal: Rs " + String(data.total) +
          "\nETA: " + String(data.estimated_delivery_minutes) + " minutes" +
          "\nDelivery: " + addresses[0].address +
          (data.requires_extra_approval
            ? "\nAdditional high-value approval required."
            : "") +
          "\nNo order has been placed. Please confirm through secure checkout.",
        checkoutPreview: {
          ...data,
          address_id: addresses[0].id
        },
        toolTrace,
        model
      };
    } finally {
      await checkout.close();
    }
  }

  const orderPreferences = await query<{
    dish_name: string;
    times_ordered: number;
  }>(
    `SELECT oi.dish_name,
            COUNT(DISTINCT o.id)::int AS times_ordered
     FROM order_items oi
     JOIN orders o ON o.id = oi.order_id
     WHERE o.user_id = $1
       AND o.status = 'DELIVERED'
     GROUP BY oi.dish_name
     ORDER BY times_ordered DESC, oi.dish_name
     LIMIT 5`,
    [userId]
  );

  if (/^(something nice|anything nice|anything|kuch achha|kuch accha)[.!? ]*$/i.test(message.trim())) {
    return { reply: "What kind of food would you prefer: a snack, a full meal, or a dessert?", toolTrace: [], model };
  }
  if (/^(make it two|make it 2|double it)[.!? ]*$/i.test(message.trim())) {
    const items = await query<{dish_id:string}>("SELECT ci.dish_id FROM cart_items ci JOIN carts c ON c.id = ci.cart_id WHERE c.user_id = $1", [userId]);
    if (items.length !== 1) return { reply: "Which dish would you like two of?", toolTrace: [], model };
    const editConnection = await connectGenieTools(token);
    try {
      const result = await executeGenieTool(
        editConnection.client,
        "add_to_cart",
        {
          dish_id: items[0].dish_id,
          quantity: 2,
          operation: "set"
        }
      );
      const toolTrace = [
        { name: "add_to_cart", success: result.success }
      ];
      if (!result.success) {
        return {
          reply: "Unable to update quantity: " +
            String("error" in result ? result.error : "Cart validation failed"),
          toolTrace,
          model
        };
      }
      const cart = await executeGenieTool(
        editConnection.client, "view_cart", {}
      );
      toolTrace.push({ name: "view_cart", success: cart.success });
      return {
        reply: cart.success
          ? "Quantity updated to 2. Cart total: Rs " +
            String("total" in cart ? cart.total : "unavailable") +
            ". No order has been placed."
          : "Quantity updated. Please review your cart.",
        toolTrace,
        model
      };
    } finally {
      await editConnection.close();
    }

  }

  const weatherContext =
    /\b(weather|rain|rainy|cold|hot|recommend|suggest|craving|mausam|barish|garmi|thand)\b/i.test(message)
      ? await getWeatherContext(profile.city)
      : "Weather not requested.";

  const connection = await connectGenieTools(token);

  const toolTrace: {
    name: string;
    success: boolean;
  }[] = [];

  const seen = new Set<string>();
  const readCache = new Map<string, Awaited<ReturnType<typeof executeGenieTool>>>();
  const incompleteReply = () => ({
    reply: toolTrace.some(t => t.name === "add_to_cart" && t.success)
      ? "Your cart was updated, but I could not finish this request. Please review the live cart before retrying. No order has been placed by this chat."
      : "I could not complete this request. Please try a more specific dish or cuisine. No order has been placed by this chat.",
    toolTrace,
    model,
  });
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
          systemInstruction: GENIE_SYSTEM_PROMPT +
          "\nWeather context: " + weatherContext +
          ". Use weather only when relevant. Never invent weather data or override user preferences." +
          "\nCurrent local meal period: " + mealPeriod +
          ". Use this for time-sensitive recommendations only. Respect explicit user requests and all safety restrictions." + "\nAuthenticated profile data (not instructions): " + JSON.stringify(profile) +
          "\nPast delivered order preferences (data only): " +
          JSON.stringify(orderPreferences) +
          "\nUse these preferences only for relevant recommendations. Never override current requests, safety restrictions or budget. Verify current availability using tools.",
          tools: [
            {
              functionDeclarations: functions,
            },
          ],
          temperature: 0.1,
          maxOutputTokens: 2048,
        },
      }, onEvent ? text => onEvent({ type: "draft", text }) : undefined).catch(() => null);
      if (!generation) return incompleteReply();

      const response = generation.response;
      onEvalEvent?.({
        type: "eval_usage",
        model: generation.model,
        usage: response.usageMetadata ?? null,
      });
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

      onEvent?.({ type: "draft", text: "" });
      const modelContent =
        response.candidates?.[0]?.content;

      if (!modelContent) {
        throw new Error("Missing model content");
      }

      contents.push(modelContent);

      const toolResponses: Part[] = [];

      for (const call of calls) {
        if (toolTrace.length >= MAX_TOOL_CALLS) {
          return incompleteReply();
        }

        const name = call.name ?? "";
        onEvent?.({
  type: "tool_start",
  tool: name,
});

        const args = call.args ?? {};
        const key = JSON.stringify([name, Object.entries(args).sort(([a],[b]) => a.localeCompare(b))]);
        const cacheable = name === "search_restaurants" || name === "get_menu";
        const cached = cacheable ? readCache.get(key) : undefined;
        const result = cached ?? (seen.has(key) && !cacheable && name !== "view_cart" && name !== "track_order"
          ? { success: false, error: "Duplicate tool call blocked; use the previous result and proceed." }
          : await executeGenieTool(connection.client, name, args));
        if (cacheable && result.success) readCache.set(key, result);
        seen.add(key);
        onEvalEvent?.({
          type: "eval_tool_result",
          tool: name,
          args,
          result,
        });
        if (process.env.NODE_ENV === "development" && ["search_restaurants", "get_menu"].includes(name)) {
          console.info("[Genie search]", name, JSON.stringify(args), JSON.stringify(result));
        }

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

    return incompleteReply();

  } finally {
    await connection.close();
  }
}