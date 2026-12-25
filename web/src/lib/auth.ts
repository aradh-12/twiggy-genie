import {
  randomBytes,
  scrypt,
  timingSafeEqual,
  createHash
} from "node:crypto";

import { promisify } from "node:util";
import { query } from "./db";

const scryptAsync = promisify(scrypt);

export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");

  const key = await scryptAsync(
    password, salt, 64
  ) as Buffer;

  return `${salt}:${key.toString("hex")}`;
}

export async function verifyPassword(
  password: string,
  stored: string
) {
  const [salt, hash] = stored.split(":");

  if (!salt || !hash) return false;

  const key = await scryptAsync(
    password, salt, 64
  ) as Buffer;

  const expected = Buffer.from(hash, "hex");

  return key.length === expected.length &&
    timingSafeEqual(key, expected);
}

function hashToken(token: string) {
  return createHash("sha256")
    .update(token)
    .digest("hex");
}

export async function createSession(
  userId: string,
  runQuery: typeof query = query
) {
  const token = randomBytes(32).toString("hex");

  await runQuery(
    `INSERT INTO sessions
     (token_hash, user_id, expires_at)
     VALUES ($1, $2, NOW() + INTERVAL '7 days')`,
    [hashToken(token), userId]
  );

  return token;
}

export async function getUserId(request: Request) {
  const header = request.headers.get("authorization");

  if (!header?.startsWith("Bearer ")) {
    return null;
  }

  const token = header.slice(7).trim();

  if (!/^[a-f0-9]{64}$/.test(token)) {
    return null;
  }

  const rows = await query<{ user_id: string }>(
    `SELECT user_id FROM sessions
     WHERE token_hash = $1
     AND expires_at > NOW()`,
    [hashToken(token)]
  );

  return rows[0]?.user_id ?? null;
}