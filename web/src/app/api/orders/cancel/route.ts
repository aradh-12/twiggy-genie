import { transaction } from "../../../../lib/db";
import { getUserId } from "../../../../lib/auth";

type Order = {
  id: string;
  status: string;
  total: number;
  created_at: string;
  eta_minutes: number;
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
      order_id,
      confirmed,
      reason = "Cancelled by user"
    } = body ?? {};

    if (
      typeof order_id !== "string" ||
      !order_id.trim() ||
      typeof reason !== "string" ||
      reason.length > 500
    ) {
      return Response.json(
        { error: "Invalid cancellation request" },
        { status: 400 }
      );
    }

    if (confirmed !== true) {
      return Response.json(
        { error: "Cancellation confirmation required" },
        { status: 400 }
      );
    }

    return await transaction(async query => {

      const [order] = await query<Order>(
        `SELECT id, status, total,
                created_at, eta_minutes
         FROM orders
         WHERE id = $1 AND user_id = $2
         FOR UPDATE`,
        [order_id, userId]
      );

      if (!order) {
        return Response.json(
          { error: "Order not found" },
          { status: 404 }
        );
      }

      if (order.status === "CANCELLED") {
        return Response.json(
          { error: "Order already cancelled" },
          { status: 409 }
        );
      }

      const elapsedMinutes = Math.max(
        0,
        (Date.now() -
          new Date(order.created_at).getTime()) / 60000
      );

      const progress = Math.floor(elapsedMinutes) /
        Math.max(1, order.eta_minutes);

      if (
        !["PLACED", "ACCEPTED"].includes(order.status) ||
        elapsedMinutes >= 5 ||
        progress >= 0.15
      ) {
        return Response.json(
          {
            error: "Cancellation window closed",
            message: "Order is no longer eligible for cancellation"
          },
          { status: 409 }
        );
      }

      const [cancelled] = await query<{
        cancelled_at: string;
      }>(
        `UPDATE orders
         SET status = 'CANCELLED',
             cancelled_at = NOW(),
             cancellation_reason = $1
         WHERE id = $2
         RETURNING cancelled_at`,
        [reason.trim() || "Cancelled by user", order.id]
      );

      return Response.json({
        order_id: order.id,
        status: "CANCELLED",
        total: order.total,
        cancelled_at: cancelled.cancelled_at,
        message: "Order cancelled successfully"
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

    console.error("Order cancellation error:", error);

    return Response.json(
      { error: "Failed to cancel order" },
      { status: 500 }
    );
  }
}
