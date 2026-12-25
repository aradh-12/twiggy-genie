import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { searchCatalogue } from "./catalogue";

import {
  GET as viewCart,
  POST as addToCart,
  PATCH as updateCart
} from "../../app/api/cart/route";

import { POST as previewOrder } from "../../app/api/orders/preview/route";
import { POST as placeOrder } from "../../app/api/orders/place/route";
import { GET as trackOrder } from "../../app/api/orders/track/route";
import { POST as cancelOrder } from "../../app/api/orders/cancel/route";

export function createMcpServer(token: string) {
  const server = new McpServer({
    name: "twiggy-genie",
    version: "1.0.0"
  });

  function makeRequest(
    path: string,
    method = "GET",
    body?: unknown
  ) {
    return new Request(
      `http://localhost${path}`,
      {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json"
        },
        ...(body !== undefined
          ? { body: JSON.stringify(body) }
          : {})
      }
    );
  }

  async function toolResult(response: Response) {
    const data = await response.json();

    return {
      content: [
        {
          type: "text" as const,
          text: JSON.stringify(data)
        }
      ],
      isError: !response.ok
    };
  }

  // TOOL 1: View Cart

  server.registerTool(
    "view_cart",
    {
      description:
        "View the authenticated user's cart, quantities and total.",
      inputSchema: z.object({})
    },
    async () => {
      return toolResult(
        await viewCart(makeRequest("/api/cart"))
      );
    }
  );

  // TOOL 2: Add or Update Cart

  server.registerTool(
    "add_to_cart",
    {
      description:
        "Add a dish or update its quantity. Diet, allergens and budget are enforced by the server.",
      inputSchema: z.object({
        dish_id: z.string().min(1),
        quantity: z.number().int().min(0).max(20),
        operation: z.enum(["add", "set"]).default("add")
      })
    },
    async ({ dish_id, quantity, operation }) => {
      const body = { dish_id, quantity };

      if (operation === "set") {
        return toolResult(
          await updateCart(
            makeRequest("/api/cart", "PATCH", body)
          )
        );
      }

      return toolResult(
        await addToCart(
          makeRequest("/api/cart", "POST", body)
        )
      );
    }
  );

  // TOOL 3: Preview Order

  server.registerTool(
    "preview_order",
    {
      description:
        "Validate the cart and generate an order preview. Does not place an order.",
      inputSchema: z.object({
      address_id: z.string().min(1).optional()
      })
    },
    async ({ address_id }) => {
      return toolResult(
        await previewOrder(
          makeRequest("/api/orders/preview", "POST", {
            address_id
          })
        )
      );
    }
  );

  // TOOL 4: Place Order

  server.registerTool(
    "place_order",
    {
      description:
        "Place an order only after explicit user confirmation of the exact preview. Orders above Rs 2000 require additional approval.",
      inputSchema: z.object({
  preview_id: z.string().min(1),
  confirmed: z.boolean(),
  extra_approval: z.boolean().default(false),
  approval_token: z.string().regex(/^[a-f0-9]{64}$/).optional()
})
    },
    async (args) => {
      return toolResult(
        await placeOrder(
          makeRequest("/api/orders/place", "POST", args)
        )
      );
    }
  );

  // TOOL 5: Track Order

  server.registerTool(
    "track_order",
    {
      description:
        "Track an authenticated user's order and simulated delivery status.",
      inputSchema: z.object({
        order_id: z.string().min(1)
      })
    },
    async ({ order_id }) => {
      return toolResult(
        await trackOrder(
          makeRequest(
            `/api/orders/track?order_id=${encodeURIComponent(order_id)}`
          )
        )
      );
    }
  );

  // TOOL 6: Cancel Order

  server.registerTool(
    "cancel_order",
    {
      description:
        "Cancel an eligible order after explicit user confirmation.",
      inputSchema: z.object({
        order_id: z.string().min(1),
        confirmed: z.boolean(),
        reason: z.string().max(500)
          .default("Cancelled by user")
      })
    },
    async (args) => {
      return toolResult(
        await cancelOrder(
          makeRequest("/api/orders/cancel", "POST", args)
        )
      );
    }
  );

    // TOOL 7: Search Restaurants

  server.registerTool(
    "search_restaurants",
    {
      description:
        "Find open restaurants matching dietary, allergen, budget, rating and ETA requirements.",
      inputSchema: z.object({
        city: z.string().optional(),
        cuisine: z.string().optional(),
        q: z.string().optional(),
        diet: z.enum([
          "veg", "jain", "eggetarian", "nonveg"
        ]).optional(),
        max_price: z.number().nonnegative().optional(),
        min_rating: z.number().min(0).max(5).optional(),
        max_eta_minutes: z.number().positive().optional(),
        limit: z.number().int().min(1).max(50).default(10)
      })
    },
    async ({ limit, ...filters }) => {
      const dishes = await searchCatalogue(token, filters);

      const restaurants = new Map<string, {
        restaurant_id: string;
        name: string;
        city: string;
        cuisine: string;
        rating: number;
        matching_dishes: number;
        lowest_price: number;
        fastest_eta_minutes: number | null;
      }>();

      for (const dish of dishes) {
        const existing = restaurants.get(
          dish.restaurant_id
        );

        if (existing) {
          existing.matching_dishes++;

          existing.lowest_price = Math.min(
            existing.lowest_price, dish.price
          );

          if (dish.estimated_delivery_minutes !== null) {
            existing.fastest_eta_minutes =
              existing.fastest_eta_minutes === null
                ? dish.estimated_delivery_minutes
                : Math.min(
                    existing.fastest_eta_minutes,
                    dish.estimated_delivery_minutes
                  );
          }
        } else {
          restaurants.set(dish.restaurant_id, {
            restaurant_id: dish.restaurant_id,
            name: dish.restaurant_name,
            city: dish.city,
            cuisine: dish.cuisine,
            rating: dish.restaurant_rating,
            matching_dishes: 1,
            lowest_price: dish.price,
            fastest_eta_minutes:
              dish.estimated_delivery_minutes
          });
        }
      }

      return {
        content: [{
          type: "text" as const,
          text: JSON.stringify({
            total: restaurants.size,
            restaurants: Array.from(
              restaurants.values()
            ).slice(0, limit)
          })
        }]
      };
    }
  );

  // TOOL 8: Get Menu

  server.registerTool(
    "get_menu",
    {
      description:
        "Get compatible dishes from a restaurant using its restaurant ID.",
      inputSchema: z.object({
        restaurant_id: z.string().min(1),
        q: z.string().optional(),
        max_price: z.number().nonnegative().optional()
      })
    },
    async (filters) => {
      const dishes = await searchCatalogue(token, filters);

      return {
        content: [{
          type: "text" as const,
          text: JSON.stringify({
            restaurant_id: filters.restaurant_id,
            total: dishes.length,
            dishes
          })
        }]
      };
    }
  );

  return server;
}