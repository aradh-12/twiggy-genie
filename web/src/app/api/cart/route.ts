import { randomUUID } from "node:crypto";
import { transaction } from "../../../lib/db";
import { getUserId } from "../../../lib/auth";
import { checkFoodSafety } from "../../../lib/foodSafety";
import { effectiveRequestBudget } from "../../../lib/requestBudget";

type Cart = {
  id: string;
  version: number;
};

type CartItem = {
  dish_id: string;
  name: string;
  price: number;
  quantity: number;
};

export async function GET(request: Request) {
  try {
    const userId = await getUserId(request);

    if (!userId) {
      return Response.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    return await transaction(async query => {
      await query(
        "SELECT id FROM users WHERE id = $1 FOR UPDATE",
        [userId]
      );


    await query(
      `INSERT INTO carts (id, user_id)
       VALUES ($1, $2)
       ON CONFLICT (user_id) DO NOTHING`,
      [randomUUID(), userId]
    );

    const carts = await query<Cart>(
      `SELECT id, version FROM carts
       WHERE user_id = $1`,
      [userId]
    );

    const cart = carts[0];

    const items = await query<CartItem>(
      `SELECT ci.dish_id, d.name,
              d.price, ci.quantity
       FROM cart_items ci
       JOIN dishes d ON d.id = ci.dish_id
       WHERE ci.cart_id = $1`,
      [cart.id]
    );

    const total = items.reduce(
      (sum, item) =>
        sum + item.price * item.quantity,
      0
    );

    return Response.json(
      {
        cart_id: cart.id,
        version: cart.version,
        items,
        total
      },
      { headers: { "Cache-Control": "no-store" } }
    );

    });
  } catch {
    return Response.json(
      { error: "Failed to retrieve cart" },
      { status: 500 }
    );
  }
}
type DishDetails = {
  id: string;
  name: string;
  price: number;
  veg_type: string;
  jain_friendly: boolean;
  allergens: string[];
  city: string;
  is_open: boolean;
};

type UserPreferences = {
  city: string;
  diet: string;
  allergens: string[];
  budget: number | null;
};

export async function POST(request: Request) {
  try {
    const userId = await getUserId(request);

    if (!userId) {
      return Response.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    return await transaction(async query => {
      await query(
        "SELECT id FROM users WHERE id = $1 FOR UPDATE",
        [userId]
      );


    const body = await request.json();
    const { dish_id, quantity = 1 } = body ?? {};

    if (
      typeof dish_id !== "string" ||
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > 20
    ) {
      return Response.json(
        { error: "Invalid dish or quantity" },
        { status: 400 }
      );
    }

    const users = await query<UserPreferences>(
      `SELECT city, diet, allergens, budget
       FROM users WHERE id = $1`,
      [userId]
    );

    const user = users[0];

    const dishes = await query<DishDetails>(
      `SELECT d.id, d.name, d.price,
              d.veg_type, d.jain_friendly,
              d.allergens, r.city, r.is_open
       FROM dishes d
       JOIN restaurants r ON r.id = d.restaurant_id
       WHERE d.id = $1`,
      [dish_id]
    );

    const dish = dishes[0];

    if (!dish) {
      return Response.json(
        { error: "Dish not found" },
        { status: 404 }
      );
    }

    if (!dish.is_open || dish.city !== user.city) {
      return Response.json(
        { error: "Dish unavailable in your location" },
        { status: 400 }
      );
    }

    const safetyError = checkFoodSafety(
      dish, user.diet, user.allergens
    );

    if (safetyError) {
      return Response.json(
        { error: safetyError },
        { status: 400 }
      );
    }

    await query(
      `INSERT INTO carts (id, user_id)
       VALUES ($1, $2)
       ON CONFLICT (user_id) DO NOTHING`,
      [randomUUID(), userId]
    );

    const carts = await query<Cart>(
      `SELECT id, version FROM carts
       WHERE user_id = $1`,
      [userId]
    );

    const cart = carts[0];

    const items = await query<CartItem>(
      `SELECT ci.dish_id, d.name,
              d.price, ci.quantity
       FROM cart_items ci
       JOIN dishes d ON d.id = ci.dish_id
       WHERE ci.cart_id = $1`,
      [cart.id]
    );

    const currentTotal = items.reduce(
      (sum, item) =>
        sum + item.price * item.quantity,
      0
    );

    const newTotal =
      currentTotal + dish.price * quantity;

    if (
      effectiveRequestBudget(request, user.budget) !== null &&
      newTotal > (effectiveRequestBudget(request, user.budget) ?? Infinity)
    ) {
      return Response.json(
        {
          error: "Budget exceeded",
          budget: effectiveRequestBudget(request, user.budget),
          attempted_total: newTotal
        },
        { status: 400 }
      );
    }

    const existing = items.find(
      item => item.dish_id === dish_id
    );

    if ((existing?.quantity ?? 0) + quantity > 20) {
      return Response.json(
        { error: "Maximum quantity exceeded" },
        { status: 400 }
      );
    }

    await query(
      `INSERT INTO cart_items
       (cart_id, dish_id, quantity)
       VALUES ($1, $2, $3)
       ON CONFLICT (cart_id, dish_id)
       DO UPDATE SET quantity =
         cart_items.quantity + EXCLUDED.quantity`,
      [cart.id, dish_id, quantity]
    );

    await query(
      `UPDATE carts SET version = version + 1
       WHERE id = $1`,
      [cart.id]
    );

    return Response.json({
      message: "Dish added to cart",
      dish_id,
      added_quantity: quantity,
      total: newTotal
    });

    });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return Response.json(
        { error: "Invalid JSON" },
        { status: 400 }
      );
    }

    return Response.json(
      { error: "Failed to add dish" },
      { status: 500 }
    );
  }
}
export async function PATCH(request: Request) {
  try {
    const userId = await getUserId(request);

    if (!userId) {
      return Response.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    return await transaction(async query => {
      await query(
        "SELECT id FROM users WHERE id = $1 FOR UPDATE",
        [userId]
      );


    const body = await request.json();
    const { dish_id, quantity } = body ?? {};

    if (
      typeof dish_id !== "string" ||
      !Number.isInteger(quantity) ||
      quantity < 0 ||
      quantity > 20
    ) {
      return Response.json(
        { error: "Invalid dish or quantity" },
        { status: 400 }
      );
    }

    const carts = await query<Cart>(
      `SELECT id, version FROM carts
       WHERE user_id = $1`,
      [userId]
    );

    const cart = carts[0];

    if (!cart) {
      return Response.json(
        { error: "Cart not found" },
        { status: 404 }
      );
    }

    const items = await query<CartItem>(
      `SELECT ci.dish_id, d.name,
              d.price, ci.quantity
       FROM cart_items ci
       JOIN dishes d ON d.id = ci.dish_id
       WHERE ci.cart_id = $1`,
      [cart.id]
    );

    const existing = items.find(
      item => item.dish_id === dish_id
    );

    if (!existing) {
      return Response.json(
        { error: "Dish not found in cart" },
        { status: 404 }
      );
    }

    const newTotal = items.reduce(
      (sum, item) =>
        sum + item.price *
        (item.dish_id === dish_id
          ? quantity
          : item.quantity),
      0
    );

    if (quantity > existing.quantity) {
      const users = await query<UserPreferences>(
        `SELECT city, diet, allergens, budget
         FROM users WHERE id = $1`,
        [userId]
      );

      const user = users[0];

      const dishes = await query<DishDetails>(
        `SELECT d.id, d.name, d.price,
                d.veg_type, d.jain_friendly,
                d.allergens, r.city, r.is_open
         FROM dishes d
         JOIN restaurants r
         ON r.id = d.restaurant_id
         WHERE d.id = $1`,
        [dish_id]
      );

      const dish = dishes[0];

      if (!dish || !dish.is_open ||
          dish.city !== user.city) {
        return Response.json(
          { error: "Dish unavailable" },
          { status: 400 }
        );
      }

      const safetyError = checkFoodSafety(
        dish, user.diet, user.allergens
      );

      if (safetyError) {
        return Response.json(
          { error: safetyError },
          { status: 400 }
        );
      }

      if (
        effectiveRequestBudget(request, user.budget) !== null &&
        newTotal > (effectiveRequestBudget(request, user.budget) ?? Infinity)
      ) {
        return Response.json(
          {
            error: "Budget exceeded",
            budget: effectiveRequestBudget(request, user.budget),
            attempted_total: newTotal
          },
          { status: 400 }
        );
      }
    }

    if (quantity === 0) {
      await query(
        `DELETE FROM cart_items
         WHERE cart_id = $1 AND dish_id = $2`,
        [cart.id, dish_id]
      );
    } else {
      await query(
        `UPDATE cart_items SET quantity = $1
         WHERE cart_id = $2 AND dish_id = $3`,
        [quantity, cart.id, dish_id]
      );
    }

    await query(
      `UPDATE carts SET version = version + 1
       WHERE id = $1`,
      [cart.id]
    );

    return Response.json({
      message: quantity === 0
        ? "Dish removed from cart"
        : "Quantity updated",
      dish_id,
      quantity,
      total: newTotal
    });

    });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return Response.json(
        { error: "Invalid JSON" },
        { status: 400 }
      );
    }

    return Response.json(
      { error: "Failed to update cart" },
      { status: 500 }
    );
  }
}