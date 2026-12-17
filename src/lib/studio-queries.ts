import { desc, eq } from "drizzle-orm";
import { db, hasDatabase } from "@/db";
import { studioScripts } from "@/db/schema";
import { getMemoryStore } from "@/lib/memory-db";
import { ensureStudio } from "@/lib/studio-db";
export async function listSavedScripts() {
  if (!hasDatabase) {
    const store = getMemoryStore();
    return [...store.scripts]
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, 100);
  }
  await ensureStudio();
  return db
    .select()
    .from(studioScripts)
    .orderBy(desc(studioScripts.createdAt))
    .limit(100);
}
export async function saveScript(title: string, script: string) {
  if (!hasDatabase) {
    const store = getMemoryStore();
    const item = {
      id: store.nextId++,
      title,
      script,
      createdAt: new Date(),
    };
    store.scripts.push(item);
    return item;
  }
  await ensureStudio();
  return (
    await db.insert(studioScripts).values({ title, script }).returning()
  )[0];
}
export async function updateSavedScript(
  id: number,
  title: string,
  script: string,
) {
  if (!hasDatabase) {
    const store = getMemoryStore();
    const item = store.scripts.find((s) => s.id === id);
    if (!item) return undefined;
    item.title = title;
    item.script = script;
    item.createdAt = new Date();
    return item;
  }
  await ensureStudio();
  return (
    await db
      .update(studioScripts)
      .set({ title, script, createdAt: new Date() })
      .where(eq(studioScripts.id, id))
      .returning()
  )[0];
}
export async function deleteSavedScript(id: number) {
  if (!hasDatabase) {
    const store = getMemoryStore();
    const idx = store.scripts.findIndex((s) => s.id === id);
    if (idx === -1) return [];
    store.scripts.splice(idx, 1);
    return [{ id }];
  }
  await ensureStudio();
  return db
    .delete(studioScripts)
    .where(eq(studioScripts.id, id))
    .returning({ id: studioScripts.id });
}
