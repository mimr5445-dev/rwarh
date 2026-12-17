import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "@/lib/firebase";
import { assertValidDocId, BLUEPRINT_LIMITS, clampString } from "@/lib/firebase-validation";

function toIso(value: unknown): string {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (value instanceof Date) return value.toISOString();
  return new Date().toISOString();
}

function toDate(value: unknown): Date {
  if (value instanceof Timestamp) return value.toDate();
  if (value instanceof Date) return value;
  return new Date();
}

function newDocId(prefix: string): string {
  const rand =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID().replace(/[^a-zA-Z0-9_\-]/g, "")
      : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  return assertValidDocId(`${prefix}_${rand}`.slice(0, 128));
}

export async function syncUserProfile(uid: string, rawDisplayName: string | null) {
  assertValidDocId(uid);
  const path = `users/${uid}`;
  const displayName = clampString(
    rawDisplayName || "مخرج",
    BLUEPRINT_LIMITS.userProfile.displayName.minLength,
    BLUEPRINT_LIMITS.userProfile.displayName.maxLength,
    "displayName",
  );
  const ref = doc(db, "users", uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid,
        displayName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export type FirestoreMotionProject = {
  id: string;
  title: string;
  environment: string;
  scenario: string;
  createdAt: string;
  updatedAt: string;
};

export async function listFirestoreMotionProjects(uid: string): Promise<FirestoreMotionProject[]> {
  assertValidDocId(uid);
  const path = "motionProjects";
  try {
    const q = query(collection(db, path), where("ownerId", "==", uid), limit(60));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          title: String(data.title ?? ""),
          environment: String(data.environment ?? ""),
          scenario: JSON.stringify(data.scenario ?? {}),
          createdAt: toIso(data.createdAt),
          updatedAt: toIso(data.updatedAt),
        };
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveFirestoreMotionProject(
  uid: string,
  input: { id?: string | null; title: string; environment: string; scenarioObj: Record<string, unknown> },
): Promise<{ id: string; updatedAt: string }> {
  assertValidDocId(uid);
  const title = clampString(
    input.title,
    BLUEPRINT_LIMITS.motionProject.title.minLength,
    BLUEPRINT_LIMITS.motionProject.title.maxLength,
    "title",
  );
  const environment = clampString(
    input.environment,
    BLUEPRINT_LIMITS.motionProject.environment.minLength,
    BLUEPRINT_LIMITS.motionProject.environment.maxLength,
    "environment",
  );
  const docId = input.id ? assertValidDocId(input.id) : newDocId("mp");
  const path = `motionProjects/${docId}`;
  const ref = doc(db, "motionProjects", docId);
  try {
    if (input.id) {
      await updateDoc(ref, {
        title,
        environment,
        scenario: input.scenarioObj,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        title,
        environment,
        scenario: input.scenarioObj,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return { id: docId, updatedAt: new Date().toISOString() };
  } catch (error) {
    handleFirestoreError(error, input.id ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteFirestoreMotionProject(id: string): Promise<void> {
  assertValidDocId(id);
  const path = `motionProjects/${id}`;
  try {
    await deleteDoc(doc(db, "motionProjects", id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export type FirestoreStudioFilm = {
  id: string;
  title: string;
  film: Record<string, unknown>;
  updatedAt: string;
};

export async function listFirestoreFilms(uid: string): Promise<FirestoreStudioFilm[]> {
  assertValidDocId(uid);
  const path = "studioFilms";
  try {
    const q = query(collection(db, path), where("ownerId", "==", uid), limit(60));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          title: String(data.title ?? ""),
          film: (data.film ?? {}) as Record<string, unknown>,
          updatedAt: toIso(data.updatedAt),
        };
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveFirestoreFilm(
  uid: string,
  input: { id?: string | null; title: string; filmObj: Record<string, unknown> },
): Promise<{ id: string; updatedAt: string }> {
  assertValidDocId(uid);
  const title = clampString(
    input.title,
    BLUEPRINT_LIMITS.studioFilm.title.minLength,
    BLUEPRINT_LIMITS.studioFilm.title.maxLength,
    "title",
  );
  const docId = input.id ? assertValidDocId(input.id) : newDocId("film");
  const path = `studioFilms/${docId}`;
  const ref = doc(db, "studioFilms", docId);
  try {
    if (input.id) {
      await updateDoc(ref, {
        title,
        film: input.filmObj,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        title,
        film: input.filmObj,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return { id: docId, updatedAt: new Date().toISOString() };
  } catch (error) {
    handleFirestoreError(error, input.id ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteFirestoreFilm(id: string): Promise<void> {
  assertValidDocId(id);
  const path = `studioFilms/${id}`;
  try {
    await deleteDoc(doc(db, "studioFilms", id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export type FirestoreStudioScript = {
  id: string;
  title: string;
  script: string;
  createdAt: string;
};

export async function listFirestoreScripts(uid: string): Promise<FirestoreStudioScript[]> {
  assertValidDocId(uid);
  const path = "studioScripts";
  try {
    const q = query(collection(db, path), where("ownerId", "==", uid), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          title: String(data.title ?? ""),
          script: JSON.stringify(data.script ?? {}, null, 2),
          createdAt: toIso(data.updatedAt ?? data.createdAt),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveFirestoreScript(
  uid: string,
  titleInput: string,
  scriptObj: Record<string, unknown>,
): Promise<{ id: string }> {
  assertValidDocId(uid);
  const title = clampString(
    titleInput,
    BLUEPRINT_LIMITS.studioScript.title.minLength,
    BLUEPRINT_LIMITS.studioScript.title.maxLength,
    "title",
  );
  const docId = newDocId("scr");
  const path = `studioScripts/${docId}`;
  try {
    await setDoc(doc(db, "studioScripts", docId), {
      ownerId: uid,
      title,
      script: scriptObj,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { id: docId };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteFirestoreScript(id: string): Promise<void> {
  assertValidDocId(id);
  const path = `studioScripts/${id}`;
  try {
    await deleteDoc(doc(db, "studioScripts", id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export type FirestoreNote = {
  id: string;
  chapterSlug: string;
  body: string;
  createdAt: Date;
};

export async function listFirestoreNotes(uid: string, chapterSlug: string): Promise<FirestoreNote[]> {
  assertValidDocId(uid);
  const path = "constitutionNotes";
  try {
    const q = query(
      collection(db, path),
      where("ownerId", "==", uid),
      where("chapterSlug", "==", chapterSlug),
      limit(100),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          chapterSlug: String(data.chapterSlug ?? ""),
          body: String(data.body ?? ""),
          createdAt: toDate(data.createdAt),
        };
      })
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addFirestoreNote(uid: string, chapterSlug: string, rawBody: string): Promise<void> {
  assertValidDocId(uid);
  if (
    chapterSlug.length < BLUEPRINT_LIMITS.constitutionNote.chapterSlug.minLength ||
    chapterSlug.length > BLUEPRINT_LIMITS.constitutionNote.chapterSlug.maxLength ||
    !BLUEPRINT_LIMITS.constitutionNote.chapterSlug.pattern.test(chapterSlug)
  ) {
    throw new Error("Invalid chapter slug");
  }
  const body = clampString(
    rawBody,
    BLUEPRINT_LIMITS.constitutionNote.body.minLength,
    BLUEPRINT_LIMITS.constitutionNote.body.maxLength,
    "body",
  );
  const docId = newDocId("note");
  const path = `constitutionNotes/${docId}`;
  try {
    await setDoc(doc(db, "constitutionNotes", docId), {
      ownerId: uid,
      chapterSlug,
      body,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteFirestoreNote(id: string): Promise<void> {
  assertValidDocId(id);
  const path = `constitutionNotes/${id}`;
  try {
    await deleteDoc(doc(db, "constitutionNotes", id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export type FirestoreLedgerItem = {
  id: string;
  kind: string;
  title: string;
  body: string;
  sortOrder: number;
  source: "human";
};

export async function listFirestoreLedger(uid: string): Promise<FirestoreLedgerItem[]> {
  assertValidDocId(uid);
  const path = "constitutionLedger";
  try {
    const q = query(collection(db, path), where("ownerId", "==", uid), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          kind: String(data.kind ?? "note"),
          title: String(data.title ?? ""),
          body: String(data.body ?? ""),
          sortOrder: Number(data.sortOrder ?? 0),
          source: "human" as const,
        };
      })
      .sort((a, b) => b.sortOrder - a.sortOrder);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addFirestoreLedger(
  uid: string,
  input: { kind: string; title: string; body: string; sortOrder: number },
): Promise<void> {
  assertValidDocId(uid);
  const kind = (BLUEPRINT_LIMITS.constitutionLedger.kinds as readonly string[]).includes(input.kind)
    ? input.kind
    : "note";
  const title = clampString(
    input.title,
    BLUEPRINT_LIMITS.constitutionLedger.title.minLength,
    BLUEPRINT_LIMITS.constitutionLedger.title.maxLength,
    "title",
  );
  const body = clampString(
    input.body,
    BLUEPRINT_LIMITS.constitutionLedger.body.minLength,
    BLUEPRINT_LIMITS.constitutionLedger.body.maxLength,
    "body",
  );
  const docId = newDocId("led");
  const path = `constitutionLedger/${docId}`;
  try {
    await setDoc(doc(db, "constitutionLedger", docId), {
      ownerId: uid,
      kind,
      title,
      body,
      sortOrder: Math.trunc(input.sortOrder),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listFirestoreChecks(uid: string): Promise<Record<string, boolean>> {
  assertValidDocId(uid);
  const path = "constitutionChecks";
  try {
    const q = query(collection(db, path), where("ownerId", "==", uid), limit(100));
    const snap = await getDocs(q);
    const out: Record<string, boolean> = {};
    for (const d of snap.docs) {
      const data = d.data();
      if (typeof data.checkKey === "string") {
        out[data.checkKey] = Boolean(data.done);
      }
    }
    return out;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function setFirestoreCheck(uid: string, checkKey: string, done: boolean): Promise<void> {
  assertValidDocId(uid);
  if (
    checkKey.length < BLUEPRINT_LIMITS.constitutionCheck.checkKey.minLength ||
    checkKey.length > BLUEPRINT_LIMITS.constitutionCheck.checkKey.maxLength ||
    !BLUEPRINT_LIMITS.constitutionCheck.checkKey.pattern.test(checkKey)
  ) {
    throw new Error("Invalid checkKey");
  }
  const docId = assertValidDocId(`${uid}_${checkKey}`.slice(0, 128));
  const path = `constitutionChecks/${docId}`;
  const ref = doc(db, "constitutionChecks", docId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: uid,
        checkKey,
        done,
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        done,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
