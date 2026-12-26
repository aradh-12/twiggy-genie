import { effectiveRequestBudget } from "../../../../lib/requestBudget";
import { randomUUID } from "node:crypto";
import { transaction } from "../../../../lib/db";
import { getUserId } from "../../../../lib/auth";
import { checkFoodSafety } from "../../../../lib/foodSafety";
import {
  calculateDistance,
  calculateETA
} from "../../../../lib/eta";

type User = {
  city: string;
  diet: string;
  allergens: string[];
  budget: number | null;
};

type Address = {
  id: string;
  city: string;
  latitude: number;
  longitude: number;
};

type Cart = {
  id: string;
  version: number;
};

type Item = {
  dish_id: string;
  name: string;
  restaurant_id: string;
  price: number;
  quantity: number;
  veg_type: string;
  jain_friendly: boolean;
  allergens: string[];
  prep_minutes: number;
  city: string;
  is_open: boolean;
  latitude: number | null;
  longitude: number | null;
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

    const body = await request.json();
    const { address_id } = body ?? {};

        if (
      address_id !== undefined &&
      (typeof address_id !== "string" || !address_id.trim())
    ) {
      return Response.json(
        { error: "Invalid delivery address" },
        { status: 400 }
      );
    }

    return await transaction(async query => {

      const [user] = await query<User>(
        `SELECT city, diet, allergens, budget
         FROM users WHERE id = $1 FOR UPDATE`,
        [userId]
      );

      if (!user) {
        return Response.json(
          { error: "User not found" },
          { status: 404 }
        );
      }

            const [address] = address_id
        ? await query<Address>(
            `SELECT id, city, latitude, longitude
             FROM addresses
             WHERE id = $1 AND user_id = $2`,
            [address_id, userId]
          )
        : await query<Address>(
            `SELECT a.id, a.city, a.latitude, a.longitude
             FROM addresses a
             JOIN users u ON u.id = a.user_id
             WHERE a.user_id = $1
               AND u.is_evaluation = TRUE
               AND a.label = 'Evaluation Demo'
               AND a.city = u.city
             ORDER BY a.id
             LIMIT 1`,
            [userId]
          );

      if (!address) {
        return Response.json(
          { error: "Address not found" },
          { status: 404 }
        );
      }

      if (address.city !== user.city) {
        return Response.json(
          { error: "Address city mismatch" },
          { status: 400 }
        );
      }

      const [cart] = await query<Cart>(
        `SELECT id, version FROM carts
         WHERE user_id = $1`,
        [userId]
      );

      if (!cart) {
        return Response.json(
          { error: "Cart is empty" },
          { status: 400 }
        );
      }

      const items = await query<Item>(
        `SELECT ci.dish_id, ci.quantity,
                d.name, d.restaurant_id,
                d.price, d.veg_type,
                d.jain_friendly, d.allergens,
                d.prep_minutes,
                r.city, r.is_open,
                r.latitude, r.longitude
         FROM cart_items ci
         JOIN dishes d ON d.id = ci.dish_id
         JOIN restaurants r ON r.id = d.restaurant_id
         WHERE ci.cart_id = $1
         ORDER BY ci.dish_id`,
        [cart.id]
      );

      if (!items.length) {
        return Response.json(
          { error: "Cart is empty" },
          { status: 400 }
        );
      }

      let subtotal = 0;
      let etaMinutes = 0;

      for (const item of items) {

        if (!item.is_open || item.city !== user.city) {
          return Response.json(
            { error: "Dish unavailable", dish_id: item.dish_id },
            { status: 400 }
          );
        }

        const safetyError = checkFoodSafety(
          item, user.diet, user.allergens
        );

        if (safetyError) {
          return Response.json(
            { error: safetyError, dish_id: item.dish_id },
            { status: 400 }
          );
        }

        subtotal += item.price * item.quantity;

        if (item.latitude === null ||
            item.longitude === null) {
          return Response.json(
            { error: "Delivery ETA unavailable" },
            { status: 400 }
          );
        }

        const distance = calculateDistance(
          item.latitude,
          item.longitude,
          address.latitude,
          address.longitude
        );

        const eta = calculateETA(
          distance, item.prep_minutes
        );

        etaMinutes = Math.max(
          etaMinutes,
          eta.estimated_delivery_minutes
        );
      }

      const total = subtotal;

      if (total > (effectiveRequestBudget(request, user.budget) ?? Infinity)) {
        return Response.json(
          {
            error: "Budget exceeded",
            budget: effectiveRequestBudget(request, user.budget),
            attempted_total: total
          },
          { status: 400 }
        );
      }

      const previewId = randomUUID();
      const requiresExtraApproval = total > 2000;

      const expiresAt = new Date(
        Date.now() + 10 * 60 * 1000
      ).toISOString();

      const snapshot = items.map(item => ({
        dish_id: item.dish_id,
        name: item.name,
        restaurant_id: item.restaurant_id,
        price: item.price,
        quantity: item.quantity
      }));

      await query(
        `INSERT INTO order_previews (
          id, user_id, cart_id, cart_version,
          address_id, items, subtotal, total,
          eta_minutes, requires_extra_approval,
          expires_at
        )
        VALUES (
          $1,$2,$3,$4,$5,$6::jsonb,
          $7,$8,$9,$10,$11
        )`,
        [
          previewId,
          userId,
          cart.id,
          cart.version,
          address.id,
          JSON.stringify(snapshot),
          subtotal,
          total,
          etaMinutes,
          requiresExtraApproval,
          expiresAt
        ]
      );

      return Response.json({
        preview_id: previewId,
        cart_version: cart.version,
        items: snapshot,
        subtotal,
        total,
        estimated_delivery_minutes: etaMinutes,
        requires_confirmation: true,
        requires_extra_approval: requiresExtraApproval,
        expires_at: expiresAt,
        message: "Order preview created. Confirmation required."
      }, {
        headers: { "Cache-Control": "no-store" }
      });
    });

  } catch (error) {
    if (error instanceof SyntaxError) {
      return Response.json(
        { error: "Invalid JSON" },
        { status: 400 }
      );
    }

    console.error("Order preview error:", error);

    return Response.json(
      { error: "Failed to create order preview" },
      { status: 500 }
    );
  }
}