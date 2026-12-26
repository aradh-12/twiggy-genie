import { randomUUID, randomBytes } from "node:crypto";
import { query } from "../../../../lib/db";
import {
  hashPassword,
  createSession
} from "../../../../lib/auth";

export async function POST(request: Request) {
  try {
    const body = await request.json();

    const {
      diet,
      allergens = [],
      city,
      budget = 1000
    } = body ?? {};

    const allowedDiets = [
      "veg", "jain", "eggetarian", "nonveg"
    ];

    if (
      typeof diet !== "string" ||
      !allowedDiets.includes(diet) ||
      typeof city !== "string" ||
      !city.trim() ||
      !Array.isArray(allergens) ||
      allergens.length > 50 ||
      !allergens.every(
        a => typeof a === "string" &&
        a.trim().length > 0 &&
        a.length <= 100
      ) ||
      !Number.isInteger(budget) ||
      budget < 0 ||
      budget > 2147483647
    ) {
      return Response.json(
        { error: "Invalid evaluation profile" },
        { status: 400 }
      );
    }

    const cities = await query<{ city: string }>(
      `SELECT DISTINCT city FROM restaurants
       WHERE LOWER(city) = LOWER($1)`,
      [city.trim()]
    );

    if (!cities.length) {
      return Response.json(
        { error: "Unsupported city" },
        { status: 400 }
      );
    }

    const userId = randomUUID();

    const passwordHash = await hashPassword(
      randomBytes(32).toString("hex")
    );

    await query(
      `INSERT INTO users
       (id, name, email, password_hash,
        city, diet, allergens, budget, is_evaluation)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,TRUE)`,
      [
        userId,
        "Evaluation User",
        `${userId}@eval.invalid`,
        passwordHash,
        cities[0].city,
        diet,
        [...new Set(
          allergens.map(
            (a: string) => a.trim().toLowerCase()
          )
        )],
        budget
      ]
    );
        const [location] = await query<{
      latitude: number | null;
      longitude: number | null;
    }>(
      `SELECT AVG(latitude) AS latitude,
              AVG(longitude) AS longitude
       FROM restaurants
       WHERE city = $1
         AND latitude IS NOT NULL
         AND longitude IS NOT NULL`,
      [cities[0].city]
    );

    if (
      !location ||
      location.latitude === null ||
      location.longitude === null
    ) {
      return Response.json(
        { error: "City coordinates unavailable" },
        { status: 400 }
      );
    }

    const addressId = randomUUID();

    await query(
      `INSERT INTO addresses
       (id, user_id, label, address,
        city, latitude, longitude)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [
        addressId,
        userId,
        "Evaluation Demo",
        `Approximate evaluation location, ${cities[0].city}`,
        cities[0].city,
        location.latitude,
        location.longitude
      ]
    );

    const token = await createSession(userId);

    return Response.json(
      { token },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("[EVAL TOKEN ERROR]", error);
    if (error instanceof SyntaxError) {
      return Response.json(
        { error: "Invalid JSON" },
        { status: 400 }
      );
    }

    return Response.json(
      { error: "Failed to create evaluation token" },
      { status: 500 }
    );
  }
}