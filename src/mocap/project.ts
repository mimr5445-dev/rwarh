import type { MotionAsset } from "./format";
import type { CorrectionSettings } from "./correction";

/**
 * Persistent mocap projects (browser storage).
 *
 * RWS2's existing project persistence (PostgreSQL/Firestore) stores small
 * scenario JSON — a mocap project bundles a video (tens of MB) plus a motion
 * asset, which belongs in IndexedDB on the device. Each project keeps the
 * RAW reconstructed motion and the CORRECTED motion as separate assets, the
 * character reference + mapping profile, contacts and settings — so reopening
 * a project plays the saved animation with zero AI inference, exactly like
 * RGB MoCap projects.
 *
 * A project can also be exported/imported as a single .rws2mocap.json file
 * (motion + settings; the video is referenced by name, not embedded, unless
 * the user re-attaches it).
 */

const DB_NAME = "rws2-mocap";
const DB_VERSION = 1;
const STORE = "projects";

export interface MocapProjectCharacterRef {
  type: "builtin" | "glb";
  /** catalog character id for builtin */
  assetId?: string;
  /** original GLB file name */
  glbFileName?: string;
  /** canonical -> target bone mapping (reusable profile) */
  mapping?: Record<string, string>;
  profileName?: string;
  restPose?: string;
}

export interface MocapProject {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  version: 1;
  /** original reconstructed motion (never mutated by correction) */
  rawMotion: MotionAsset | null;
  /** corrected motion derived from rawMotion */
  correctedMotion: MotionAsset | null;
  useCorrected: boolean;
  correctionSettings: CorrectionSettings;
  character: MocapProjectCharacterRef;
  /** source video bytes (kept only in IndexedDB, never uploaded) */
  videoBlob?: Blob;
  videoFileName?: string;
  /** imported GLB character bytes (IndexedDB only; not in portable export) */
  glbBlob?: Blob;
  trim: { inSec: number; outSec: number };
  playbackSpeed: number;
  showSkeletonOverlay: boolean;
}

export interface ProjectSummary {
  id: string;
  name: string;
  updatedAt: string;
  createdAt: string;
  hasMotion: boolean;
  hasVideo: boolean;
  characterLabel: string;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "id" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const req = run(t.objectStore(STORE));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    t.oncomplete = () => db.close();
    t.onerror = () => reject(t.error);
  });
}

export async function listProjects(): Promise<ProjectSummary[]> {
  try {
    const all = await tx<MocapProject[]>("readonly", (s) => s.getAll() as IDBRequest<MocapProject[]>);
    return all
      .map((p) => ({
        id: p.id,
        name: p.name,
        updatedAt: p.updatedAt,
        createdAt: p.createdAt,
        hasMotion: Boolean(p.rawMotion),
        hasVideo: Boolean(p.videoBlob),
        characterLabel:
          p.character.type === "glb" ? p.character.glbFileName ?? "GLB character" : p.character.assetId ?? "—",
      }))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch {
    return [];
  }
}

export async function loadProject(id: string): Promise<MocapProject | null> {
  try {
    const p = await tx<MocapProject | undefined>("readonly", (s) => s.get(id) as IDBRequest<MocapProject | undefined>);
    return p ?? null;
  } catch {
    return null;
  }
}

/** Atomic save: a single IndexedDB put either lands completely or not at all. */
export async function saveProject(project: MocapProject): Promise<MocapProject> {
  const stamped = { ...project, updatedAt: new Date().toISOString() };
  await tx<IDBValidKey>("readwrite", (s) => s.put(stamped));
  return stamped;
}

export async function deleteProject(id: string): Promise<void> {
  await tx<undefined>("readwrite", (s) => s.delete(id) as IDBRequest<undefined>);
}

/* ------------------------------------------------- portable file (.json) -- */

export interface PortableMocapProject {
  format: "rws2-mocap-project";
  version: 1;
  exportedAt: string;
  name: string;
  rawMotion: MotionAsset | null;
  correctedMotion: MotionAsset | null;
  useCorrected: boolean;
  correctionSettings: CorrectionSettings;
  character: MocapProjectCharacterRef;
  trim: { inSec: number; outSec: number };
}

export function projectToPortable(p: MocapProject): PortableMocapProject {
  return {
    format: "rws2-mocap-project",
    version: 1,
    exportedAt: new Date().toISOString(),
    name: p.name,
    rawMotion: p.rawMotion,
    correctedMotion: p.correctedMotion,
    useCorrected: p.useCorrected,
    correctionSettings: p.correctionSettings,
    character: p.character,
    trim: p.trim,
  };
}

export function portableToProject(portable: PortableMocapProject): MocapProject {
  const now = new Date().toISOString();
  return {
    id: `project-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name: portable.name,
    createdAt: now,
    updatedAt: now,
    version: 1,
    rawMotion: portable.rawMotion,
    correctedMotion: portable.correctedMotion,
    useCorrected: portable.useCorrected,
    correctionSettings: portable.correctionSettings,
    character: portable.character,
    trim: portable.trim,
    playbackSpeed: 1,
    showSkeletonOverlay: true,
  };
}

/* ------------------------------------------------------- mapping profiles -- */

const PROFILE_KEY = "rws2-mocap-profiles";

export interface MappingProfile {
  name: string;
  mapping: Record<string, string>;
  savedAt: string;
}

export function loadMappingProfiles(): MappingProfile[] {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as MappingProfile[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveMappingProfile(profile: MappingProfile): MappingProfile[] {
  const all = loadMappingProfiles().filter((p) => p.name !== profile.name);
  all.push(profile);
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(all));
  } catch {
    /* storage full — profile simply won't persist */
  }
  return all;
}
