import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

const databaseUrl = process.env.DATABASE_URL;

const globalForDb = globalThis as typeof globalThis & {
  __arenaNextJsPostgresqlPool?: Pool;
};

function createMockDb(): NodePgDatabase<typeof schema> {
  const noOp = {
    findMany: async () => [],
    findFirst: async () => null,
    findUnique: async () => null,
    create: async (d?: { data?: unknown }) => d?.data ?? {},
    update: async (d?: { data?: unknown }) => d?.data ?? {},
    delete: async () => ({}),
  };
  const chain = new Proxy(
    async () => [],
    {
      get: (_target, prop) => {
        if (prop === "then" || prop === "catch" || prop === "finally") {
          return undefined;
        }
        return () => chain;
      },
      apply: () => chain,
    },
  );
  return new Proxy({} as NodePgDatabase<typeof schema>, {
    get: (_target, prop) => {
      if (prop === "query") {
        return new Proxy({}, { get: () => noOp });
      }
      if (prop === "transaction") {
        return async (fn: (tx: unknown) => Promise<unknown>) => fn(createMockDb());
      }
      return () => chain;
    },
  });
}

export const hasDatabase = Boolean(databaseUrl);

let poolInstance: Pool | null = null;
let dbInstance: NodePgDatabase<typeof schema>;

if (databaseUrl) {
  try {
    poolInstance =
      globalForDb.__arenaNextJsPostgresqlPool ??
      new Pool({
        connectionString: databaseUrl,
      });

    if (process.env.NODE_ENV !== "production") {
      globalForDb.__arenaNextJsPostgresqlPool = poolInstance;
    }

    dbInstance = drizzle(poolInstance, { schema });
  } catch {
    console.warn("[AI Studio] Database not connected — using mock");
    poolInstance = null;
    dbInstance = createMockDb();
  }
} else {
  console.warn("[AI Studio] Database not connected — using mock");
  dbInstance = createMockDb();
}

export const pool = poolInstance;
export const db = dbInstance;
