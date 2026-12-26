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

    const users = await query(
      `SELECT id, name, email, city, diet, allergens, budget
       FROM users WHERE id = $1`,
      [userId]
    );

    if (!users.length) {
      return Response.json(
        { error: "User not found" },
        { status: 404 }
      );
    }

    return Response.json(
      { user: users[0] },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return Response.json(
      { error: "Failed to retrieve profile" },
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

    const body = await request.json();

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return Response.json(
        { error: "Invalid profile data" },
        { status: 400 }
      );
    }

    const { diet, allergens, budget } = body;

    const allowedDiets = [
      "any", "veg", "non-veg", "nonveg", "vegan", "jain", "eggetarian"
    ];

    if (!allowedDiets.includes(diet)) {
      return Response.json(
        { error: "Invalid dietary preference" },
        { status: 400 }
      );
    }

    if (
      !Array.isArray(allergens) ||
      allergens.length > 50 ||
      !allergens.every(
        (item: unknown) =>
          typeof item === "string" &&
          item.trim().length > 0 &&
          item.length <= 100
      )
    ) {
      return Response.json(
        { error: "Invalid allergens" },
        { status: 400 }
      );
    }

    if (
      budget !== null &&
      (!Number.isInteger(budget) ||
        budget < 0 ||
        budget > 2147483647)
    ) {
      return Response.json(
        { error: "Invalid budget" },
        { status: 400 }
      );
    }

    const normalizedAllergens = [
      ...new Set(
        allergens.map((item: string) =>
          item.trim().toLowerCase()
        )
      )
    ];

    const users = await query(
      `UPDATE users
       SET diet = $1, allergens = $2, budget = $3
       WHERE id = $4
       RETURNING id, name, email, city,
                 diet, allergens, budget`,
      [diet, normalizedAllergens, budget, userId]
    );

    return Response.json(
      { user: users[0] },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    if (error instanceof SyntaxError) {
      return Response.json(
        { error: "Invalid JSON" },
        { status: 400 }
      );
    }

    return Response.json(
      { error: "Failed to update profile" },
      { status: 500 }
    );
  }
}