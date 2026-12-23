import { randomUUID } from "node:crypto";
import { query } from "../../../../lib/db";
import {
  hashPassword,
  createSession
} from "../../../../lib/auth";



export async function POST(request: Request) {
  try {
    const body = await request.json();

    if (
      typeof body?.name !== "string" ||
      typeof body?.email !== "string" ||
      typeof body?.password !== "string" ||
      typeof body?.city !== "string"
    ) {
      return Response.json(
        { error: "Invalid signup details" },
        { status: 400 }
      );
    }

    const name = body.name.trim();
    const email = body.email.trim().toLowerCase();
    const password = body.password;
    const city = body.city.trim();

    if (
      !name || name.length > 100 ||
      email.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      password.length < 8 ||
      password.length > 128 ||
      !city || city.length > 60
    ) {
      return Response.json(
        { error: "Invalid signup details" },
        { status: 400 }
      );
    }

    const cities = await query<{ city: string }>(
      `SELECT DISTINCT city FROM restaurants
       WHERE LOWER(city) = LOWER($1)`,
      [city]
    );

    if (!cities.length) {
      return Response.json(
        { error: "Unsupported city" },
        { status: 400 }
      );
    }

    const id = randomUUID();
    const passwordHash = await hashPassword(password);

    const users = await query<{ id: string }>(
      `INSERT INTO users
       (id, name, email, password_hash, city)
       VALUES ($1,$2,$3,$4,$5)
       ON CONFLICT (email) DO NOTHING
       RETURNING id`,
      [id, name, email, passwordHash, cities[0].city]
    );

    if (!users.length) {
      return Response.json(
        { error: "Email already registered" },
        { status: 409 }
      );
    }

    const token = await createSession(id);

    return Response.json(
      {
        user: {
          id, name, email, city: cities[0].city
        },
        token
      },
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
      { error: "Signup failed" },
      { status: 500 }
    );
  }
}