"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useFirebaseAuth } from "@/components/firebase-provider";
import { addFirestoreNote, deleteFirestoreNote, listFirestoreNotes } from "@/lib/firestore-store";

export type ChapterNoteItem = {
  id: number | string;
  body: string;
  createdAt: string;
};

export function NoteForm({
  chapterSlug,
  onSaved,
}: {
  chapterSlug: string;
  onSaved?: () => void;
}) {
  const router = useRouter();
  const { user, authReady } = useFirebaseAuth();
  const [body, setBody] = useState("");
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setMessage("");
    if (authReady && user) {
      try {
        await addFirestoreNote(user.uid, chapterSlug, body);
        setBody("");
        setMessage("حُفظت في سجل الفصل سحابيًا.");
        onSaved?.();
      } catch {
        setMessage("لم تُحفظ الملاحظة. اكتب جملتين على الأقل.");
      } finally {
        setPending(false);
      }
      return;
    }
    const response = await fetch("/api/notes", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ chapterSlug, body }),
    });
    setPending(false);
    if (!response.ok) {
      setMessage("لم تُحفظ الملاحظة. اكتب جملتين على الأقل.");
      return;
    }
    setBody("");
    setMessage("حُفظت في السجل الخاص بالفصل.");
    router.refresh();
  }

  return (
    <form className="stack-form" onSubmit={submit}>
      <label htmlFor="note-body">ملاحظة على هذا الفصل</label>
      <textarea
        id="note-body"
        value={body}
        onChange={(event) => setBody(event.target.value)}
        placeholder="إن خانت جملة قصدك، اكتب التصحيح هنا قبل أن ترسل التكليف."
        rows={5}
      />
      <button className="btn btn-solid" type="submit" disabled={pending}>
        {pending ? "يُحفظ" : "حفظ الملاحظة"}
      </button>
      {message ? <p className="copy-message">{message}</p> : null}
    </form>
  );
}

export function DeleteNote({
  id,
  onDeleted,
}: {
  id: number | string;
  onDeleted?: () => void;
}) {
  const router = useRouter();
  const { user, authReady } = useFirebaseAuth();
  const [pending, setPending] = useState(false);

  async function remove() {
    setPending(true);
    if (authReady && user && typeof id === "string") {
      await deleteFirestoreNote(id);
      onDeleted?.();
      setPending(false);
      return;
    }
    await fetch(`/api/notes/${id}`, { method: "DELETE" });
    setPending(false);
    router.refresh();
  }

  return (
    <button type="button" className="text-button" onClick={remove} disabled={pending}>
      {pending ? "..." : "حذف"}
    </button>
  );
}

export function ChapterNotesSection({
  chapterSlug,
  initialNotes,
}: {
  chapterSlug: string;
  initialNotes: ChapterNoteItem[];
}) {
  const { user, authReady } = useFirebaseAuth();
  const [cloudNotes, setCloudNotes] = useState<ChapterNoteItem[] | null>(null);

  const loadCloudNotes = useCallback(async () => {
    if (!authReady || !user) return;
    const items = await listFirestoreNotes(user.uid, chapterSlug);
    setCloudNotes(
      items.map((n) => ({
        id: n.id,
        body: n.body,
        createdAt: n.createdAt.toISOString(),
      })),
    );
  }, [authReady, user, chapterSlug]);

  useEffect(() => {
    if (!authReady || !user) return;
    let cancelled = false;
    void listFirestoreNotes(user.uid, chapterSlug).then((items) => {
      if (!cancelled) {
        setCloudNotes(
          items.map((n) => ({
            id: n.id,
            body: n.body,
            createdAt: n.createdAt.toISOString(),
          })),
        );
      }
    });
    return () => {
      cancelled = true;
    };
  }, [authReady, user, chapterSlug]);

  const notes = user && cloudNotes ? cloudNotes : initialNotes;

  return (
    <section className="paper">
      <h2>ملاحظات هذا الفصل</h2>
      <NoteForm chapterSlug={chapterSlug} onSaved={() => void loadCloudNotes()} />
      <div className="notes">
        {notes.length === 0 ? <p>لا ملاحظة بعد. الصمت هنا يعني أن الصياغة مقبولة عندك.</p> : null}
        {notes.map((note) => (
          <article key={note.id} className="note">
            <header>
              <time dateTime={note.createdAt}>
                {new Date(note.createdAt).toLocaleString("ar")}
              </time>
              <DeleteNote id={note.id} onDeleted={() => void loadCloudNotes()} />
            </header>
            <p>{note.body}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
