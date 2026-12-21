import { Pool, type PoolClient, type QueryResultRow } from "pg";
import { databaseUrl } from "./env";

// One pool per server instance. Serverless hosts reuse it across invocations.
const globalForPool = globalThis as unknown as { prowiderPool?: Pool };

export function pool(): Pool {
  if (!globalForPool.prowiderPool) {
    globalForPool.prowiderPool = new Pool({
      connectionString: databaseUrl(),
      ssl: { rejectUnauthorized: false },
      max: 5,
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 10_000,
    });
  }
  return globalForPool.prowiderPool;
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  sql: string,
  params: unknown[] = []
): Promise<T[]> {
  const result = await pool().query<T>(sql, params);
  return result.rows;
}

/** Runs `fn` inside a transaction and commits, or rolls back on any error. */
export async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool().connect();
  try {
    await client.query("begin");
    const value = await fn(client);
    await client.query("commit");
    return value;
  } catch (error) {
    await client.query("rollback").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}
