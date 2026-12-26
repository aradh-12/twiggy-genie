import { transaction } from "../../../../lib/db";
import { getUserId } from "../../../../lib/auth";
import { unstable_rethrow } from "next/navigation";
type Order = {
  id: string;
  status: string;
  subtotal: number;
  total: number;
  eta_minutes: number;
  created_at: string;
  cancelled_at: string | null;
  address_snapshot: unknown;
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

    const orderId = new URL(request.url)
      .searchParams.get("order_id");

    if (!orderId) {
      return Response.json(
        { error: "Order ID required" },
        { status: 400 }
      );
    }

    return await transaction(async query => {

      const [order] = await query<Order>(
        `SELECT id, status, subtotal, total,
                eta_minutes, created_at,
                cancelled_at, address_snapshot
         FROM orders
         WHERE id = $1 AND user_id = $2
         FOR UPDATE`,
        [orderId, userId]
      );

      if (!order) {
        return Response.json(
          { error: "Order not found" },
          { status: 404 }
        );
      }

      const elapsedMinutes = Math.max(
        0,
        Math.floor(
          (Date.now() -
            new Date(order.created_at).getTime()) / 60000
        )
      );

      let status = order.status;

      if (status !== "CANCELLED" &&
          status !== "DELIVERED") {

        const progress = elapsedMinutes /
          Math.max(1, order.eta_minutes);

        let nextStatus = "PLACED";

        if (progress >= 1) {
          nextStatus = "DELIVERED";
        } else if (progress >= 0.6) {
          nextStatus = "OUT_FOR_DELIVERY";
        } else if (progress >= 0.15) {
          nextStatus = "PREPARING";
        } else if (elapsedMinutes >= 1) {
          nextStatus = "ACCEPTED";
        }

        const stages = [
          "PLACED",
          "ACCEPTED",
          "PREPARING",
          "OUT_FOR_DELIVERY",
          "DELIVERED"
        ];

        if (stages.indexOf(nextStatus) >
            stages.indexOf(status)) {

          status = nextStatus;

          await query(
            `UPDATE orders SET status = $1
             WHERE id = $2`,
            [status, order.id]
          );
        }
      }

      const items = await query(
        `SELECT dish_id, dish_name,
                restaurant_id, unit_price, quantity
         FROM order_items
         WHERE order_id = $1
         ORDER BY dish_id`,
        [order.id]
      );

      const remainingMinutes =
        status === "CANCELLED" ? null :
        status === "DELIVERED" ? 0 :
        Math.max(0, order.eta_minutes - elapsedMinutes);

      return Response.json({
        order_id: order.id,
        status,
        items,
        subtotal: order.subtotal,
        total: order.total,
        delivery_address: order.address_snapshot,
        estimated_delivery_minutes: order.eta_minutes,
        remaining_delivery_minutes: remainingMinutes,
        created_at: order.created_at,
        cancelled_at: order.cancelled_at,
        can_cancel: ["PLACED", "ACCEPTED"].includes(status) && Date.now() < new Date(order.created_at).getTime() + Math.min(5, Math.ceil(0.15 * Math.max(1, order.eta_minutes))) * 60000,
        cancel_until: new Date(new Date(order.created_at).getTime() + Math.min(5, Math.ceil(0.15 * Math.max(1, order.eta_minutes))) * 60000).toISOString(),
        tracking_type: "simulated"
      }, {
        headers: { "Cache-Control": "no-store" }
      });
    });

  } catch (error) {
    unstable_rethrow(error);
    console.error("Order tracking error:", error);

    return Response.json(
      { error: "Failed to track order" },
      { status: 500 }
    );
  }
}