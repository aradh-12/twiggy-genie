import { query } from "../../../../lib/db";
import {
  verifyPassword,
  createSession
} from "../../../../lib/auth";



type User = {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  city: string;
};

export async function POST(request: Request) {
  try {
    const body = await request.json();

    if (
      typeof body?.email !== "string" ||
      typeof body?.password !== "string" ||
      body.email.length > 254 ||
      body.password.length > 128
    ) {
      return Response.json(
        { error: "Invalid login details" },
        { status: 400 }
      );
    }

    const email = body.email.trim().toLowerCase();

    const users = await query<User>(
      `SELECT id, name, email, password_hash, city
       FROM users WHERE email = $1`,
      [email]
    );

    const user = users[0];

    if (
      !user ||
      !(await verifyPassword(
        body.password, user.password_hash
      ))
    ) {
      return Response.json(
        { error: "Invalid email or password" },
        { status: 401 }
      );
    }

    const token = await createSession(user.id);

    return Response.json(
      {
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          city: user.city
        },
        token
      },
      {
        headers: { "Cache-Control": "no-store" }
      }
    );

  } catch (error) {
    console.error("[Login failed]", JSON.stringify({
      name: error instanceof Error ? error.name : "Unknown",
      code: (error as { code?: string })?.code ?? "unknown"
    }));

    if (error instanceof SyntaxError) {
      return Response.json(
        { error: "Invalid JSON" },
        { status: 400 }
      );
    }

    return Response.json(
      { error: "Login failed" },
      { status: 500 }
    );
  }
}