import type { FunctionDeclaration } from "@google/genai";
import type { Client } from "@modelcontextprotocol/sdk/client/index.js";

const ALLOWED_TOOLS = new Set([
  "search_restaurants",
  "get_menu",
  "view_cart",
  "add_to_cart",
  "preview_order",
  "place_order",
  "track_order",
  "cancel_order",
]);

export async function getGeminiFunctions(
  client: Client
): Promise<FunctionDeclaration[]> {
  const result = await client.listTools();

  return result.tools
    .filter((tool) => ALLOWED_TOOLS.has(tool.name))
    .map((tool) => ({
      name: tool.name,
      description: tool.description || tool.name,
      parametersJsonSchema: tool.inputSchema,
    }));
}

export async function executeGenieTool(
  client: Client,
  name: string,
  args: Record<string, unknown>
) {
  if (!ALLOWED_TOOLS.has(name)) {
    return {
      success: false,
      error: "Unknown or unauthorized tool",
    };
  }

  // Final order actions must use the trusted UI.
  if (name === "place_order" || name === "cancel_order") {
    return {
      success: false,
      error: "Explicit confirmation through the application UI is required",
    };
  }

  try {
    const result = await client.callTool({
      name,
      arguments: args,
    });

    return {
      success: result.isError !== true,
      content: result.content,
    };
  } catch {
    return {
      success: false,
      error: "Tool execution failed",
    };
  }
}