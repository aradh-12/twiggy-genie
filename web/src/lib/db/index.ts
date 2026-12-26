import { PGlite } from "@electric-sql/pglite";
import { Pool } from "pg";
import { join } from "node:path";

const globalDb = globalThis as typeof globalThis & {
  twiggyLocalDb?: PGlite;
  twiggyPool?: Pool;
};

type QueryFunction = <T>(
  sql: string,
  params?: unknown[]
) => Promise<T[]>;

function getPool() {
  return globalDb.twiggyPool ??=
    new Pool({
      connectionString: process.env.DATABASE_URL,
      connectionTimeoutMillis: 8000,
      idleTimeoutMillis: 30000
    });
}

function getLocalDb() {
  if (process.env.VERCEL) {
    throw new Error("DATABASE_URL is required");
  }

  return globalDb.twiggyLocalDb ??=
    new PGlite(join(process.cwd(), ".twiggy-db"));
}

export async function query<T>(
  sql: string,
  params: unknown[] = []
): Promise<T[]> {

  if (process.env.DATABASE_URL) {
    const result = await getPool().query(sql, params);
    return result.rows as T[];
  }

  const result = await getLocalDb().query<T>(
    sql, params
  );

  return result.rows;
}

export async function transaction<T>(
  work: (run: QueryFunction) => Promise<T>
): Promise<T> {

  if (process.env.DATABASE_URL) {
    const client = await getPool().connect();

    try {
      await client.query("BEGIN");

      const run: QueryFunction = async <R>(
        sql: string,
        params: unknown[] = []
      ): Promise<R[]> => {
        const result = await client.query(sql, params);
        return result.rows as R[];
      };

      const result = await work(run);

      await client.query("COMMIT");

      return result;

    } catch (error) {
      await client.query("ROLLBACK");
      throw error;

    } finally {
      client.release();
    }
  }

  return getLocalDb().transaction(async tx => {
    const run: QueryFunction = async <R>(
      sql: string,
      params: unknown[] = []
    ): Promise<R[]> => {
      const result = await tx.query<R>(sql, params);
      return result.rows;
    };

    return work(run);
  });
}
export async function closeDatabase() {
  if (globalDb.twiggyLocalDb) {
    await globalDb.twiggyLocalDb.close();
    delete globalDb.twiggyLocalDb;
  }

  if (globalDb.twiggyPool) {
    await globalDb.twiggyPool.end();
    delete globalDb.twiggyPool;
  }
}