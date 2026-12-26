import { randomUUID, createHash } from "node:crypto";
import { transaction } from "../../../../lib/db";
import { getUserId } from "../../../../lib/auth";
import { checkFoodSafety } from "../../../../lib/foodSafety";

type Preview = {
  id: string;
  cart_id: string;
  cart_version: number;
  address_id: string;
  subtotal: number;
  total: number;
  eta_minutes: number;
  requires_extra_approval: boolean;
  consumed: boolean;
  expires_at: string;
  items: Snapshot[];
};

type Snapshot = {
  dish_id: string;
  name: string;
  restaurant_id: string;
  price: number;
  quantity: number;
};

type User = {
  city: string;
  diet: string;
  allergens: string[];
  budget: number | null;
  is_evaluation: boolean;
};

type Item = Snapshot & {
  veg_type: string;
  jain_friendly: boolean;
  allergens: string[];
  city: string;
  is_open: boolean;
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

    const {
  preview_id,
  confirmed,
  extra_approval,
  approval_token
} = body ?? {};
    if (typeof preview_id !== "string" ||
        !preview_id.trim()) {
      return Response.json(
        { error: "Preview ID required" },
        { status: 400 }
      );
    }

    if (confirmed !== true) {
      return Response.json(
        { error: "Explicit confirmation required" },
        { status: 400 }
      );
    }

    return await transaction(async query => {

      const [user] = await query<User>(
        `SELECT city, diet, allergens, budget, is_evaluation
         FROM users WHERE id = $1 FOR UPDATE`,
        [userId]
      );

      if (!user) {
        return Response.json(
          { error: "User not found" },
          { status: 404 }
        );
      }

      const [preview] = await query<Preview>(
        `SELECT * FROM order_previews
         WHERE id = $1 AND user_id = $2
         FOR UPDATE`,
        [preview_id, userId]
      );

      if (!preview) {
        return Response.json(
          { error: "Preview not found" },
          { status: 404 }
        );
      }

      if (preview.consumed) {
        return Response.json(
          { error: "Preview already used" },
          { status: 409 }
        );
      }

      if (new Date(preview.expires_at).getTime()
          <= Date.now()) {
        return Response.json(
          { error: "Preview expired. Create a new preview." },
          { status: 409 }
        );
      }

      if (
        (preview.requires_extra_approval ||
         preview.total > 2000) &&
        extra_approval !== true
      ) {
        return Response.json(
          { error: "Additional approval required" },
          { status: 400 }
        );
      }

      const [cart] = await query<{
        id: string;
        version: number;
      }>(
        `SELECT id, version FROM carts
         WHERE id = $1 AND user_id = $2`,
        [preview.cart_id, userId]
      );

      if (!cart ||
          cart.version !== preview.cart_version) {
        return Response.json(
          { error: "Cart changed. Create a new preview." },
          { status: 409 }
        );
      }

      const [address] = await query<{
        id: string;
        label: string;
        address: string;
        city: string;
        latitude: number;
        longitude: number;
      }>(
        `SELECT id, label, address, city,
                latitude, longitude
         FROM addresses
         WHERE id = $1 AND user_id = $2`,
        [preview.address_id, userId]
      );

      if (!address || address.city !== user.city) {
        return Response.json(
          { error: "Invalid delivery address" },
          { status: 400 }
        );
      }

      const items = await query<Item>(
        `SELECT ci.dish_id, ci.quantity,
                d.name, d.restaurant_id,
                d.price, d.veg_type,
                d.jain_friendly, d.allergens,
                r.city, r.is_open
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

      let total = 0;

      for (const item of items) {

        if (!item.is_open ||
            item.city !== user.city) {
          return Response.json(
            { error: "Dish unavailable" },
            { status: 400 }
          );
        }

        const safetyError = checkFoodSafety(
          item, user.diet, user.allergens
        );

        if (safetyError) {
          return Response.json(
            { error: safetyError },
            { status: 400 }
          );
        }

        total += item.price * item.quantity;
      }

      if (user.budget !== null &&
          total > user.budget) {
        return Response.json(
          { error: "Budget exceeded" },
          { status: 400 }
        );
      }

      const snapshotMatches =
        items.length === preview.items.length &&
        items.every((item, index) => {
          const old = preview.items[index];

          return item.dish_id === old.dish_id &&
            item.restaurant_id === old.restaurant_id &&
            item.price === old.price &&
            item.quantity === old.quantity &&
            item.name === old.name;
        });

      if (!snapshotMatches ||
          total !== preview.total) {
        return Response.json(
          { error: "Order details changed. Create a new preview." },
          { status: 409 }
        );
      }
            if (!user.is_evaluation) {

        if (
          typeof approval_token !== "string" ||
          !/^[a-f0-9]{64}$/.test(approval_token)
        ) {
          return Response.json(
            { error: "Secure user approval required" },
            { status: 403 }
          );
        }

        const tokenHash = createHash("sha256")
          .update(approval_token)
          .digest("hex");

        const [approval] = await query<{
          approved_total: number;
          extra_approved: boolean;
        }>(
          `SELECT approved_total, extra_approved
           FROM order_approvals
           WHERE preview_id = $1
             AND user_id = $2
             AND token_hash = $3
             AND consumed = FALSE
             AND expires_at > NOW()
           FOR UPDATE`,
          [preview.id, userId, tokenHash]
        );

        if (
          !approval ||
          approval.approved_total !== total
        ) {
          return Response.json(
            { error: "Invalid or expired approval" },
            { status: 403 }
          );
        }

        if (
          (preview.requires_extra_approval ||
           total > 2000) &&
          !approval.extra_approved
        ) {
          return Response.json(
            { error: "Additional secure approval required" },
            { status: 403 }
          );
        }
      }

      const orderId = randomUUID();

      await query(
        `INSERT INTO orders (
          id, user_id, preview_id,
          address_snapshot, subtotal,
          total, eta_minutes, status
        )
        VALUES (
          $1,$2,$3,$4::jsonb,$5,$6,$7,'PLACED'
        )`,
        [
          orderId,
          userId,
          preview.id,
          JSON.stringify(address),
          total,
          total,
          preview.eta_minutes
        ]
      );
            await query(
        `UPDATE order_approvals
         SET consumed = TRUE
         WHERE preview_id = $1
           AND user_id = $2`,
        [preview.id, userId]
      );

      for (const item of items) {
        await query(
          `INSERT INTO order_items (
            order_id, dish_id, dish_name,
            restaurant_id, unit_price, quantity
          )
          VALUES ($1,$2,$3,$4,$5,$6)`,
          [
            orderId,
            item.dish_id,
            item.name,
            item.restaurant_id,
            item.price,
            item.quantity
          ]
        );
      }

      await query(
        `UPDATE order_previews
         SET consumed = TRUE
         WHERE id = $1`,
        [preview.id]
      );

      await query(
        `DELETE FROM cart_items
         WHERE cart_id = $1`,
        [cart.id]
      );

      await query(
        `UPDATE carts
         SET version = version + 1
         WHERE id = $1`,
        [cart.id]
      );

      return Response.json({
        order_id: orderId,
        status: "PLACED",
        total,
        estimated_delivery_minutes:
          preview.eta_minutes,
        can_cancel: true,
        cancel_until: new Date(Date.now() + Math.min(5, Math.ceil(0.15 * Math.max(1, preview.eta_minutes))) * 60000).toISOString(),
        message: "Order placed successfully"
      }, {
        status: 201,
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

    console.error("Order placement error:", error);

    return Response.json(
      { error: "Failed to place order" },
      { status: 500 }
    );
  }
}
