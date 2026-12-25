import { randomBytes, createHash } from "node:crypto";
import { transaction } from "../../../../lib/db";
import {
  getUserId,
  verifyPassword
} from "../../../../lib/auth";

export async function POST(request: Request) {
  try {
    const userId = await getUserId(request);

    if (!userId) {
      return Response.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    const {
      preview_id,
      password,
      confirmed,
      extra_approval
    } = (await request.json()) ?? {};

    if (
      typeof preview_id !== "string" ||
      !preview_id.trim() ||
      typeof password !== "string" ||
      !password ||
      password.length > 128 ||
      confirmed !== true
    ) {
      return Response.json(
        { error: "Explicit approval and password required" },
        { status: 400 }
      );
    }

    return await transaction(async query => {

      const [user] = await query<{
        password_hash: string;
      }>(
        `SELECT password_hash FROM users
         WHERE id = $1 FOR UPDATE`,
        [userId]
      );

      if (
        !user ||
        !(await verifyPassword(password, user.password_hash))
      ) {
        return Response.json(
          { error: "Invalid password" },
          { status: 403 }
        );
      }

      const [preview] = await query<{
        id: string;
        cart_id: string;
        cart_version: number;
        total: number;
        consumed: boolean;
        expires_at: string;
        requires_extra_approval: boolean;
      }>(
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

      if (
        preview.consumed ||
        new Date(preview.expires_at).getTime() <= Date.now()
      ) {
        return Response.json(
          { error: "Preview expired or already used" },
          { status: 409 }
        );
      }

      const [cart] = await query<{ version: number }>(
        `SELECT version FROM carts
         WHERE id = $1 AND user_id = $2`,
        [preview.cart_id, userId]
      );

      if (!cart || cart.version !== preview.cart_version) {
        return Response.json(
          { error: "Cart changed. Create a new preview." },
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

      const approvalToken =
        randomBytes(32).toString("hex");

      const tokenHash = createHash("sha256")
        .update(approvalToken)
        .digest("hex");

      const expiresAt = new Date(
        Math.min(
          Date.now() + 5 * 60 * 1000,
          new Date(preview.expires_at).getTime()
        )
      ).toISOString();

      await query(
        `INSERT INTO order_approvals (
          preview_id, user_id, token_hash,
          approved_total, extra_approved,
          expires_at
        )
        VALUES ($1,$2,$3,$4,$5,$6)
        ON CONFLICT (preview_id) DO UPDATE SET
          token_hash = EXCLUDED.token_hash,
          approved_total = EXCLUDED.approved_total,
          extra_approved = EXCLUDED.extra_approved,
          consumed = FALSE,
          created_at = NOW(),
          expires_at = EXCLUDED.expires_at`,
        [
          preview.id,
          userId,
          tokenHash,
          preview.total,
          extra_approval === true,
          expiresAt
        ]
      );

      return Response.json({
        approval_token: approvalToken,
        preview_id: preview.id,
        approved_total: preview.total,
        expires_at: expiresAt,
        message: "Order approval granted"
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

    console.error("Order approval error:", error);

    return Response.json(
      { error: "Failed to approve order" },
      { status: 500 }
    );
  }
}