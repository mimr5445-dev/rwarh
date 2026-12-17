"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useFirebaseAuth } from "@/components/firebase-provider";
import { addFirestoreLedger, listFirestoreLedger } from "@/lib/firestore-store";
import { kindLabel } from "@/lib/labels";

export type LedgerEntryItem = {
  id: number | string;
  kind: string;
  title: string;
  body: string;
  sortOrder: number;
  source: string;
};

export function LedgerForm({
  nextSortOrder = 100,
  onSaved,
}: {
  nextSortOrder?: number;
  onSaved?: () => void;
}) {
  const router = useRouter();
  const { user, authReady } = useFirebaseAuth();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [kind, setKind] = useState("note");
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    if (authReady && user) {
      try {
        await addFirestoreLedger(user.uid, {
          title,
          body,
          kind,
          sortOrder: nextSortOrder,
        });
        setTitle("");
        setBody("");
        setMessage("سُجّلت البصمة سحابيًا. هذا هو الشكل الذي سيُطلب من كل وكيل لاحقاً.");
        onSaved?.();
      } catch {
        setMessage("لم تُحفظ البصمة. العنوان والجسم لازمان.");
      } finally {
        setPending(false);
      }
      return;
    }
    const response = await fetch("/api/ledger", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title, body, kind }),
    });
    setPending(false);
    if (!response.ok) {
      setMessage("لم تُحفظ البصمة. العنوان والجسم لازمان.");
      return;
    }
    setTitle("");
    setBody("");
    setMessage("سُجّلت البصمة. هذا هو الشكل الذي سيُطلب من كل وكيل لاحقاً.");
    router.refresh();
  }

  return (
    <form className="stack-form" onSubmit={submit}>
      <p className="eyebrow">بصمة بيدك</p>
      <label htmlFor="ledger-kind">النوع</label>
      <select id="ledger-kind" value={kind} onChange={(event) => setKind(event.target.value)}>
        <option value="note">ملاحظة</option>
        <option value="wound">جرح مفتوح</option>
        <option value="question">سؤال للنموذج التالي</option>
        <option value="fingerprint">بصمة قرار</option>
      </select>
      <label htmlFor="ledger-title">العنوان</label>
      <input id="ledger-title" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={140} />
      <label htmlFor="ledger-body">ماذا ولماذا</label>
      <textarea id="ledger-body" value={body} onChange={(event) => setBody(event.target.value)} rows={5} />
      <button className="btn btn-solid" type="submit" disabled={pending}>
        {pending ? "يُحفظ" : "تسجيل البصمة"}
      </button>
      {message ? <p className="copy-message">{message}</p> : null}
    </form>
  );
}

export function LedgerSection({ initialEntries }: { initialEntries: LedgerEntryItem[] }) {
  const { user, authReady } = useFirebaseAuth();
  const [cloudEntries, setCloudEntries] = useState<LedgerEntryItem[]>([]);

  const loadCloud = useCallback(async () => {
    if (!authReady || !user) return;
    const items = await listFirestoreLedger(user.uid);
    setCloudEntries(items);
  }, [authReady, user]);

  useEffect(() => {
    if (!authReady || !user) return;
    let cancelled = false;
    void listFirestoreLedger(user.uid).then((items) => {
      if (!cancelled) setCloudEntries(items);
    });
    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  const entries = user ? [...cloudEntries, ...initialEntries] : initialEntries;
  const maxSort = entries.reduce((acc, item) => Math.max(acc, item.sortOrder), 0);

  return (
    <>
      <LedgerForm nextSortOrder={maxSort + 1} onSaved={() => void loadCloud()} />
      <div className="ledger-list">
        {entries.map((entry) => (
          <article key={entry.id} className="ledger-item">
            <header>
              <span className="badge">{kindLabel[entry.kind] ?? entry.kind}</span>
              <small>{entry.source === "seed" ? "بذرة الغرفة" : "بيدك"}</small>
            </header>
            <h2>{entry.title}</h2>
            <p>{entry.body}</p>
          </article>
        ))}
      </div>
    </>
  );
}
