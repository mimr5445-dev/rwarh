import { eq } from "drizzle-orm";
import { db, hasDatabase } from "@/db";
import { constitutionNotes } from "@/db/schema";
import { ensureConstitution } from "@/lib/ensure";
import { getMemoryStore } from "@/lib/memory-db";

export const dynamic = "force-dynamic";

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  await ensureConstitution();
  const { id } = await context.params;
  const numeric = Number(id);
  if (!Number.isInteger(numeric)) return Response.json({ ok: false }, { status: 400 });
  if (!hasDatabase) {
    const store = getMemoryStore();
    const idx = store.notes.findIndex((n) => n.id === numeric);
    if (idx !== -1) store.notes.splice(idx, 1);
    return Response.json({ ok: true });
  }
  await db.delete(constitutionNotes).where(eq(constitutionNotes.id, numeric));
  return Response.json({ ok: true });
}
