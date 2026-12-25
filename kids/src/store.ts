// حالة الاستوديو: مسار تعديل واحد مع تراجع، حفظ تلقائي، واستيراد/تصدير.
import {
  clamp,
  demoProject,
  MAX_ACTORS,
  MAX_BEATS,
  parseProject,
  SPECIES,
  starterProject,
  WORLD_RADIUS,
  type Actor,
  type ActionKind,
  type Beat,
  type CameraId,
  type EmoteId,
  type Mood,
  type MusicId,
  type Project,
  type SceneId,
  type Species,
  newId,
} from "./model";

const STORAGE_KEY = "rakan-kids-project-v1";
const WELCOME_KEY = "rakan-kids-welcome-v1";
const PREFS_KEY = "rakan-kids-prefs-v1";
const HISTORY_LIMIT = 60;

export interface Prefs {
  muted: boolean;
  music: number;
  sfx: number;
}

export interface AppSnapshot {
  project: Project;
  canUndo: boolean;
  canRedo: boolean;
  selectedActorId: string | null;
  selectedBeatId: string | null;
  mode: "edit" | "watch";
  lilToast: { id: number; text: string } | null;
  savedAt: number | null;
  welcome: boolean;
  prefs: Prefs;
}

type Listener = () => void;

function clone(p: Project): Project {
  return JSON.parse(JSON.stringify(p)) as Project;
}

function loadPrefs(): Prefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return { muted: false, music: 0.8, sfx: 0.9 };
    const p = JSON.parse(raw) as Partial<Prefs>;
    return {
      muted: !!p.muted,
      music: typeof p.music === "number" ? clamp(p.music, 0, 1) : 0.8,
      sfx: typeof p.sfx === "number" ? clamp(p.sfx, 0, 1) : 0.9,
    };
  } catch {
    return { muted: false, music: 0.8, sfx: 0.9 };
  }
}

function loadProject(): { project: Project; welcome: boolean; savedAt: number | null } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { project?: unknown; savedAt?: number };
      const result = parseProject(parsed.project);
      if (result.ok) {
        return { project: result.project, welcome: false, savedAt: parsed.savedAt ?? null };
      }
      console.warn("stored project invalid", result.error);
    }
  } catch (err) {
    console.warn("cannot read stored project", err);
  }
  return { project: demoProject(), welcome: localStorage.getItem(WELCOME_KEY) !== "done", savedAt: null };
}

const NAMES: Record<Species, string[]> = {
  fox: ["فرحان", "لؤلؤة", "زعتر"],
  shiba: ["كوكو", "ميسون", "فستق"],
  husky: ["لولو", "سنو", "نجيب"],
  alpaca: ["بسبوس", "قطن", "شكّر"],
  deer: ["ريم", "غزالة", "ياسمين"],
  wolf: ["سرحان", "فهد", "نجم"],
  cow: ["بقرة الجدة", "حلوب", "بقبق"],
  bull: ["بندق", "جسور", "عنب"],
  donkey: ["نونة", "صابر", "خبّوش"],
  horse: ["سعد", "ريح", "برق"],
  horse_white: ["لؤلؤة", "عاج", "قمري"],
  stag: ["وائل", "غصين", "نجد"],
  triceratops: ["ترايسي", "قرنون", "دبدوب"],
  stegosaurus: ["ستيغي", "سنبلة", "نوار"],
  parasaur: ["بارا", "صيحة", "أنيس"],
};

export class KidsStore {
  private state: AppSnapshot;
  private listeners = new Set<Listener>();
  private past: Project[] = [];
  private future: Project[] = [];
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private toastTimer: ReturnType<typeof setTimeout> | null = null;
  private toastId = 0;

  constructor() {
    const loaded = loadProject();
    this.state = {
      project: loaded.project,
      canUndo: false,
      canRedo: false,
      selectedActorId: loaded.project.actors[0]?.id ?? null,
      selectedBeatId: null,
      mode: "edit",
      lilToast: null,
      savedAt: loaded.savedAt,
      welcome: loaded.welcome,
      prefs: loadPrefs(),
    };
    if (typeof window !== "undefined") {
      window.addEventListener("beforeunload", () => this.flushSave());
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "hidden") this.flushSave();
      });
    }
  }

  subscribe = (fn: Listener) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  snapshot = (): AppSnapshot => this.state;

  private emit() {
    for (const fn of this.listeners) fn();
  }

  private set(patch: Partial<AppSnapshot>) {
    this.state = { ...this.state, ...patch };
    this.emit();
  }

  /** كل تعديل يمر من هنا: ينسخ، يطبّق، يدفع للتراجع، ثم يجدول الحفظ. */
  edit(mutator: (draft: Project) => void, options: { history?: boolean; toast?: string } = {}) {
    const before = this.state.project;
    const draft = clone(before);
    mutator(draft);
    draft.updatedAt = Date.now();
    if (options.history !== false) {
      this.past.push(before);
      if (this.past.length > HISTORY_LIMIT) this.past.shift();
      this.future = [];
    }
    this.set({ project: draft, canUndo: this.past.length > 0, canRedo: this.future.length > 0 });
    this.scheduleSave();
    if (options.toast) this.toast(options.toast);
  }

  undo() {
    const prev = this.past.pop();
    if (!prev) return;
    this.future.push(this.state.project);
    this.set({ project: prev, canUndo: this.past.length > 0, canRedo: true, selectedBeatId: null });
    this.scheduleSave();
    this.toast("رجعت خطوة");
  }

  redo() {
    const next = this.future.pop();
    if (!next) return;
    this.past.push(this.state.project);
    this.set({ project: next, canUndo: true, canRedo: this.future.length > 0, selectedBeatId: null });
    this.scheduleSave();
  }

  private scheduleSave() {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.flushSave(), 400);
  }

  flushSave() {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    try {
      const savedAt = Date.now();
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ project: this.state.project, savedAt }));
      localStorage.setItem(WELCOME_KEY, "done");
      this.set({ savedAt, welcome: false });
    } catch (err) {
      console.warn("autosave failed", err);
      this.toast("لم أتمكن من الحفظ على هذا الجهاز");
    }
  }

  setMode(mode: "edit" | "watch") {
    this.set({ mode, selectedBeatId: null });
  }

  selectActor(id: string | null) {
    this.set({ selectedActorId: id, selectedBeatId: null });
  }

  selectBeat(id: string | null) {
    const beat = this.state.project.beats.find((b) => b.id === id);
    this.set({ selectedBeatId: id, selectedActorId: beat?.actorId ?? this.state.selectedActorId });
  }

  setPrefs(patch: Partial<Prefs>) {
    const prefs = { ...this.state.prefs, ...patch };
    this.set({ prefs });
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      /* لا شيء */
    }
  }

  toast(text: string) {
    if (this.toastTimer) clearTimeout(this.toastTimer);
    const id = ++this.toastId;
    this.set({ lilToast: { id, text } });
    this.toastTimer = setTimeout(() => {
      if (this.state.lilToast?.id === id) this.set({ lilToast: null });
    }, 2600);
  }

  dismissWelcome() {
    this.set({ welcome: false });
    try {
      localStorage.setItem(WELCOME_KEY, "done");
    } catch {
      /* لا شيء */
    }
  }

  /* ------------------------------ الأفعال ------------------------------ */

  addActor(species: Species): Actor | null {
    if (this.state.project.actors.length >= MAX_ACTORS) {
      this.toast(`المسرح يستقبل ${MAX_ACTORS} أصدقاء فقط`);
      return null;
    }
    const count = this.state.project.actors.length;
    const angle = (count / MAX_ACTORS) * Math.PI * 2 + 0.6;
    const actor: Actor = {
      id: newId("a"),
      species,
      name: NAMES[species][count % NAMES[species].length],
      palette: count % 3,
      scale: 1,
      x: Math.cos(angle) * 2.5,
      z: Math.sin(angle) * 2.5 - 0.4,
      facing: -angle + Math.PI / 2,
    };
    this.edit((p) => {
      p.actors.push(actor);
    }, { toast: `${actor.name} انضم إلى الحكاية` });
    this.set({ selectedActorId: actor.id, selectedBeatId: null });
    return actor;
  }

  removeActor(id: string) {
    if (this.state.project.actors.length <= 1) {
      this.toast("يحتاج المسرح إلى صديق واحد على الأقل");
      return;
    }
    this.edit((p) => {
      p.actors = p.actors.filter((a) => a.id !== id);
      p.beats = p.beats.filter((b) => b.actorId !== id);
    });
    this.set({ selectedActorId: this.state.project.actors[0]?.id ?? null, selectedBeatId: null });
  }

  updateActor(id: string, patch: Partial<Actor>) {
    this.edit((p) => {
      const a = p.actors.find((x) => x.id === id);
      if (!a) return;
      Object.assign(a, patch);
      a.x = clamp(a.x, -WORLD_RADIUS, WORLD_RADIUS);
      a.z = clamp(a.z, -WORLD_RADIUS, WORLD_RADIUS);
      a.scale = clamp(a.scale, 0.7, 1.4);
      a.name = a.name.slice(0, 18);
    });
  }

  addBeat(actorId: string, kind: ActionKind, extra: { x?: number; z?: number; text?: string; emote?: EmoteId; camera?: CameraId } = {}) {
    if (this.state.project.beats.length >= MAX_BEATS) {
      this.toast("الحكاية طويلة! احذف لقطة لتضيف أخرى");
      return null;
    }
    const beat: Beat = {
      id: newId("b"),
      actorId,
      kind,
      ...extra,
    };
    this.edit((p) => {
      p.beats.push(beat);
    }, { toast: "أُضيفت اللقطة" });
    this.set({ selectedBeatId: beat.id, selectedActorId: actorId });
    return beat;
  }

  updateBeat(id: string, patch: Partial<Beat>) {
    this.edit((p) => {
      const b = p.beats.find((x) => x.id === id);
      if (!b) return;
      Object.assign(b, patch);
      if (patch.text !== undefined) b.text = patch.text.slice(0, 140);
    });
  }

  deleteBeat(id: string) {
    this.edit((p) => {
      p.beats = p.beats.filter((b) => b.id !== id);
    }, { toast: "حُذفت اللقطة" });
    this.set({ selectedBeatId: null });
  }

  moveBeat(id: string, dir: -1 | 1) {
    this.edit((p) => {
      const i = p.beats.findIndex((b) => b.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= p.beats.length) return;
      const [b] = p.beats.splice(i, 1);
      p.beats.splice(j, 0, b);
    });
  }

  setScene(scene: SceneId) {
    this.edit((p) => {
      p.scene = scene;
      p.camera = scene === "room" ? "two" : p.camera === "two" ? "wide" : p.camera;
    }, { toast: "تغيّر المكان" });
  }

  setMood(mood: Mood) {
    this.edit((p) => {
      p.mood = mood;
    });
  }

  setCamera(camera: CameraId) {
    this.edit((p) => {
      p.camera = camera;
    });
  }

  setMusic(music: MusicId) {
    this.edit((p) => {
      p.music = music;
    });
  }

  setTitle(title: string) {
    this.edit((p) => {
      p.title = title.slice(0, 60);
    }, { history: false });
  }

  newStory(kind: "starter" | "demo") {
    const project = kind === "demo" ? demoProject() : starterProject();
    this.past = [];
    this.future = [];
    this.set({
      project,
      canUndo: false,
      canRedo: false,
      selectedActorId: project.actors[0]?.id ?? null,
      selectedBeatId: null,
      mode: "edit",
    });
    this.scheduleSave();
    this.toast(kind === "demo" ? "حكاية جاهزة للتعديل" : "بدأنا حكاية جديدة");
  }

  importProject(raw: unknown): boolean {
    const parsed = parseProject(raw);
    if (!parsed.ok) {
      this.toast(parsed.error);
      return false;
    }
    this.past = [];
    this.future = [];
    this.set({
      project: parsed.project,
      canUndo: false,
      canRedo: false,
      selectedActorId: parsed.project.actors[0]?.id ?? null,
      selectedBeatId: null,
      mode: "edit",
    });
    this.scheduleSave();
    this.toast("وصلت الحكاية من الملف");
    return true;
  }

  exportJson(): string {
    return JSON.stringify({ app: "rakan-kids", version: 1, project: this.state.project }, null, 2);
  }
}

export const store = new KidsStore();
export const SPECIES_LIST = Object.keys(SPECIES) as Species[];
