import { randomUUID } from "node:crypto";
import { query } from "../../../lib/db";
import { getUserId } from "../../../lib/auth";

export async function GET(request: Request) {
  try {
    const userId = await getUserId(request);

    if (!userId) {
      return Response.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    const addresses = await query(
      `SELECT id, label, address, city,
              latitude, longitude
       FROM addresses
       WHERE user_id = $1
       ORDER BY label, id`,
      [userId]
    );

    return Response.json(
      { addresses },
      { headers: { "Cache-Control": "no-store" } }
    );

  } catch {
    return Response.json(
      { error: "Failed to retrieve addresses" },
      { status: 500 }
    );
  }
}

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
      label, address, city,
      latitude, longitude
    } = body ?? {};

    if (
      typeof label !== "string" ||
      !label.trim() ||
      label.length > 50 ||
      typeof address !== "string" ||
      !address.trim() ||
      address.length > 500 ||
      typeof city !== "string" ||
      !city.trim() ||
      typeof latitude !== "number" ||
      !Number.isFinite(latitude) ||
      latitude < -90 ||
      latitude > 90 ||
      typeof longitude !== "number" ||
      !Number.isFinite(longitude) ||
      longitude < -180 ||
      longitude > 180
    ) {
      return Response.json(
        { error: "Invalid address details" },
        { status: 400 }
      );
    }

    const users = await query<{ city: string }>(
      `SELECT city FROM users WHERE id = $1`,
      [userId]
    );

    if (
      !users.length ||
      users[0].city.toLowerCase() !==
        city.trim().toLowerCase()
    ) {
      return Response.json(
        { error: "Address city must match profile city" },
        { status: 400 }
      );
    }

    const addresses = await query(
      `INSERT INTO addresses
       (id, user_id, label, address,
        city, latitude, longitude)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       RETURNING id, label, address, city,
                 latitude, longitude`,
      [
        randomUUID(),
        userId,
        label.trim(),
        address.trim(),
        users[0].city,
        latitude,
        longitude
      ]
    );

    return Response.json(
      { address: addresses[0] },
      {
        status: 201,
        headers: { "Cache-Control": "no-store" }
      }
    );

  } catch (error) {
    if (error instanceof SyntaxError) {
      return Response.json(
        { error: "Invalid JSON" },
        { status: 400 }
      );
    }

    return Response.json(
      { error: "Failed to save address" },
      { status: 500 }
    );
  }
}