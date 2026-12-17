"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useFirebaseAuth } from "@/components/firebase-provider";
import { listFirestoreChecks, setFirestoreCheck } from "@/lib/firestore-store";

type Check = { key: string; label: string; detail: string; done: boolean };

export function CheckList({ checks }: { checks: Check[] }) {
  const router = useRouter();
  const { user, authReady } = useFirebaseAuth();
  const [cloudDone, setCloudDone] = useState<Record<string, boolean> | null>(null);
  const [pending, setPending] = useState("");

  useEffect(() => {
    if (!authReady || !user) return;
    let cancelled = false;
    void listFirestoreChecks(user.uid).then((map) => {
      if (!cancelled) setCloudDone(map);
    });
    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  const effectiveChecks = checks.map((item) => ({
    ...item,
    done: user && cloudDone && Object.hasOwn(cloudDone, item.key) ? cloudDone[item.key] : item.done,
  }));
  const doneCount = effectiveChecks.filter((item) => item.done).length;

  async function toggle(item: Check) {
    setPending(item.key);
    try {
      if (authReady && user) {
        const next = !item.done;
        await setFirestoreCheck(user.uid, item.key, next);
        setCloudDone((prev) => ({ ...(prev ?? {}), [item.key]: next }));
        return;
      }
      await fetch("/api/checks", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ key: item.key, done: !item.done }),
      });
      router.refresh();
    } finally {
      setPending("");
    }
  }

  return (
    <section className="check-block">
      <div className="section-head">
        <p className="eyebrow">قبل الإرسال</p>
        <h2>علامات فهم، لا تصفيق</h2>
        <p>
          {doneCount} من {effectiveChecks.length}. علامتك تبقى محفوظة، لا في المحادثة.
        </p>
      </div>
      <ul className="check-list">
        {effectiveChecks.map((item) => (
          <li key={item.key}>
            <button
              type="button"
              className={item.done ? "check done" : "check"}
              onClick={() => void toggle(item)}
              disabled={pending === item.key}
            >
              <span className="check-mark" aria-hidden="true">
                {item.done ? "●" : "○"}
              </span>
              <span>
                <strong>{item.label}</strong>
                <small>{item.detail}</small>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
