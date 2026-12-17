import { asc, desc, eq, ilike, or } from "drizzle-orm";
import { db, hasDatabase } from "@/db";
import {
  constitutionChapters,
  constitutionChecks,
  constitutionLedger,
  constitutionMeta,
  constitutionNotes,
  constitutionParts,
} from "@/db/schema";
import { ensureConstitution } from "@/lib/ensure";
import { getMemoryStore } from "@/lib/memory-db";

export async function getRoom() {
  if (!hasDatabase) {
    const store = getMemoryStore();
    return {
      parts: [...store.parts].sort((a, b) => a.sortOrder - b.sortOrder),
      chapters: [...store.chapters].sort((a, b) => a.sortOrder - b.sortOrder),
      checks: [...store.checks].sort((a, b) => a.sortOrder - b.sortOrder),
      ledger: [...store.ledger].sort((a, b) => b.sortOrder - a.sortOrder || b.id - a.id),
      notes: [...store.notes].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()),
      version: store.version,
    };
  }
  await ensureConstitution();
  const [parts, chapters, checks, ledger, versionRow, notes] = await Promise.all([
    db.select().from(constitutionParts).orderBy(asc(constitutionParts.sortOrder)),
    db.select().from(constitutionChapters).orderBy(asc(constitutionChapters.sortOrder)),
    db.select().from(constitutionChecks).orderBy(asc(constitutionChecks.sortOrder)),
    db.select().from(constitutionLedger).orderBy(desc(constitutionLedger.sortOrder), desc(constitutionLedger.id)),
    db.select().from(constitutionMeta).where(eq(constitutionMeta.key, "version")),
    db.select().from(constitutionNotes).orderBy(desc(constitutionNotes.createdAt)),
  ]);

  return {
    parts,
    chapters,
    checks,
    ledger,
    notes,
    version: versionRow[0]?.value ?? "0",
  };
}

export async function getChapter(slug: string) {
  const room = await getRoom();
  const chapter = room.chapters.find((item) => item.slug === slug);
  return { ...room, chapter };
}

export async function searchRoom(rawQuery: string) {
  const query = rawQuery.trim().slice(0, 80);
  if (!query) return { query, hits: [] };
  if (!hasDatabase) {
    const store = getMemoryStore();
    const needle = query.toLowerCase();
    const hits = store.chapters
      .filter(
        (c) =>
          c.title.toLowerCase().includes(needle) ||
          c.summary.toLowerCase().includes(needle) ||
          c.body.toLowerCase().includes(needle),
      )
      .sort((a, b) => a.sortOrder - b.sortOrder);
    return { query, hits };
  }
  await ensureConstitution();
  const escaped = query.replace(/[%_\\]/g, "\\$&");
  const pattern = `%${escaped}%`;
  const hits = await db
    .select()
    .from(constitutionChapters)
    .where(
      or(
        ilike(constitutionChapters.title, pattern),
        ilike(constitutionChapters.summary, pattern),
        ilike(constitutionChapters.body, pattern),
      ),
    )
    .orderBy(asc(constitutionChapters.sortOrder));
  return { query, hits };
}
