import { normalizeToStudioProject, validateMotionScenario, type ColorGradeSettings, type MotionScenario, type ShotDefinition } from "./schema";

const DB_NAME = "rakan-motion-studio-db";
const DB_VERSION = 1;
const STORE_PROJECTS = "projects";
const STORE_AUDIO = "audio_blobs";
const STORE_PRESETS = "look_presets";
const AUTOSAVE_KEY = "__autosave__";
const UI_PREF_KEY = "rakan_motion_ui_prefs_v5";

export interface LocalProjectRecord {
  id: string;
  title: string;
  updatedAt: string;
  scenario: MotionScenario;
}

export interface LookPresetRecord {
  id: string;
  name: string;
  colorGrading: ColorGradeSettings;
  shotTemplate?: ShotDefinition;
  updatedAt: string;
}

function openStudioDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) db.createObjectStore(STORE_PROJECTS, { keyPath: "id" });
      if (!db.objectStoreNames.contains(STORE_AUDIO)) db.createObjectStore(STORE_AUDIO, { keyPath: "id" });
      if (!db.objectStoreNames.contains(STORE_PRESETS)) db.createObjectStore(STORE_PRESETS, { keyPath: "id" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB open failed"));
  });
}

export async function saveProjectToIndexedDb(id: string, scenario: MotionScenario): Promise<LocalProjectRecord> {
  const rec: LocalProjectRecord = {
    id,
    title: scenario.title,
    updatedAt: new Date().toISOString(),
    scenario: normalizeToStudioProject(scenario),
  };
  const db = await openStudioDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_PROJECTS, "readwrite");
    tx.objectStore(STORE_PROJECTS).put(rec);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Save failed"));
  });
  db.close();
  return rec;
}

export async function listProjectsFromIndexedDb(): Promise<LocalProjectRecord[]> {
  try {
    const db = await openStudioDb();
    const list = await new Promise<LocalProjectRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_PROJECTS, "readonly");
      const req = tx.objectStore(STORE_PROJECTS).getAll();
      req.onsuccess = () => resolve((req.result as LocalProjectRecord[]) ?? []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return list
      .filter((r) => r.id !== AUTOSAVE_KEY)
      .map((r) => {
        const res = validateMotionScenario(JSON.stringify(r.scenario));
        return { ...r, scenario: res.ok ? normalizeToStudioProject(res.scenario) : normalizeToStudioProject(r.scenario) };
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch {
    return [];
  }
}

export async function deleteProjectFromIndexedDb(id: string): Promise<void> {
  try {
    const db = await openStudioDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_PROJECTS, "readwrite");
      tx.objectStore(STORE_PROJECTS).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore offline IDB errors
  }
}

export async function saveAutosaveProject(scenario: MotionScenario): Promise<void> {
  try {
    await saveProjectToIndexedDb(AUTOSAVE_KEY, scenario);
  } catch {
    // ignore
  }
}

export async function loadAutosaveProject(): Promise<MotionScenario | null> {
  try {
    const db = await openStudioDb();
    const rec = await new Promise<LocalProjectRecord | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_PROJECTS, "readonly");
      const req = tx.objectStore(STORE_PROJECTS).get(AUTOSAVE_KEY);
      req.onsuccess = () => resolve(req.result as LocalProjectRecord | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (!rec?.scenario) return null;
    const valid = validateMotionScenario(JSON.stringify(rec.scenario));
    return valid.ok ? normalizeToStudioProject(valid.scenario) : null;
  } catch {
    return null;
  }
}

export async function saveAudioBlobToIndexedDb(id: string, name: string, blob: Blob): Promise<void> {
  const db = await openStudioDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_AUDIO, "readwrite");
    tx.objectStore(STORE_AUDIO).put({ id, name, blob, updatedAt: new Date().toISOString() });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function loadAudioBlobFromIndexedDb(id: string): Promise<Blob | null> {
  try {
    const db = await openStudioDb();
    const rec = await new Promise<{ blob?: Blob } | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_AUDIO, "readonly");
      const req = tx.objectStore(STORE_AUDIO).get(id);
      req.onsuccess = () => resolve(req.result as { blob?: Blob } | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return rec?.blob ?? null;
  } catch {
    return null;
  }
}

export async function saveLookPreset(preset: LookPresetRecord): Promise<void> {
  const db = await openStudioDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_PRESETS, "readwrite");
    tx.objectStore(STORE_PRESETS).put(preset);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function listLookPresets(): Promise<LookPresetRecord[]> {
  try {
    const db = await openStudioDb();
    const rows = await new Promise<LookPresetRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_PRESETS, "readonly");
      const req = tx.objectStore(STORE_PRESETS).getAll();
      req.onsuccess = () => resolve((req.result as LookPresetRecord[]) ?? []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return rows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch {
    return [];
  }
}

export interface StudioUiPrefs {
  muted: boolean;
  timelineOpen: boolean;
  leftOpen: boolean;
  rightOpen: boolean;
}

export function loadUiPrefs(): StudioUiPrefs {
  try {
    const raw = window.localStorage.getItem(UI_PREF_KEY);
    if (raw) return { muted: false, timelineOpen: true, leftOpen: true, rightOpen: true, ...(JSON.parse(raw) as Partial<StudioUiPrefs>) };
  } catch {
    // ignore
  }
  return { muted: false, timelineOpen: true, leftOpen: true, rightOpen: true };
}

export function saveUiPrefs(prefs: StudioUiPrefs) {
  try {
    window.localStorage.setItem(UI_PREF_KEY, JSON.stringify(prefs));
  } catch {
    // ignore
  }
}
