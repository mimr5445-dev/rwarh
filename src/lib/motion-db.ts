import { desc, eq, sql } from "drizzle-orm";
import { db, hasDatabase } from "@/db";
import { motionProjects } from "@/db/schema";
import { getMemoryStore } from "@/lib/memory-db";

let ready: Promise<void> | null = null;

export function ensureMotionTable() {
  if (!hasDatabase) return Promise.resolve();
  if (!ready) {
    ready = db
      .transaction(async (tx) => {
        await tx.execute(sql`SELECT pg_advisory_xact_lock(842204)`);
        await tx.execute(sql`
          CREATE TABLE IF NOT EXISTS motion_projects (
            id serial PRIMARY KEY,
            title text NOT NULL,
            environment text NOT NULL,
            scenario text NOT NULL,
            created_at timestamptz NOT NULL DEFAULT now(),
            updated_at timestamptz NOT NULL DEFAULT now()
          )
        `);
      })
      .catch((error) => {
        ready = null;
        throw error;
      });
  }
  return ready;
}

export async function listMotionProjects() {
  if (!hasDatabase) {
    const store = getMemoryStore();
    return [...store.motionProjects]
      .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
      .slice(0, 60);
  }
  await ensureMotionTable();
  return db
    .select()
    .from(motionProjects)
    .orderBy(desc(motionProjects.updatedAt))
    .limit(60);
}

export async function createMotionProject(
  title: string,
  environment: string,
  scenario: string,
) {
  if (!hasDatabase) {
    const store = getMemoryStore();
    const now = new Date();
    const item = {
      id: store.nextId++,
      title,
      environment,
      scenario,
      createdAt: now,
      updatedAt: now,
    };
    store.motionProjects.push(item);
    return item;
  }
  await ensureMotionTable();
  const rows = await db
    .insert(motionProjects)
    .values({ title, environment, scenario })
    .returning();
  return rows[0];
}

export async function updateMotionProject(
  id: number,
  title: string,
  environment: string,
  scenario: string,
) {
  if (!hasDatabase) {
    const store = getMemoryStore();
    const item = store.motionProjects.find((p) => p.id === id);
    if (!item) return null;
    item.title = title;
    item.environment = environment;
    item.scenario = scenario;
    item.updatedAt = new Date();
    return item;
  }
  await ensureMotionTable();
  const rows = await db
    .update(motionProjects)
    .set({ title, environment, scenario, updatedAt: new Date() })
    .where(eq(motionProjects.id, id))
    .returning();
  return rows[0] ?? null;
}

export async function deleteMotionProject(id: number) {
  if (!hasDatabase) {
    const store = getMemoryStore();
    const idx = store.motionProjects.findIndex((p) => p.id === id);
    if (idx === -1) return [];
    store.motionProjects.splice(idx, 1);
    return [{ id }];
  }
  await ensureMotionTable();
  return db
    .delete(motionProjects)
    .where(eq(motionProjects.id, id))
    .returning({ id: motionProjects.id });
}
