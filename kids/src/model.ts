// نموذج المشروع: بيانات فقط، لا كائنات عرض. كل شيء هنا قابل للحفظ والترحيل والتحقق.

export type Species =
  | "fox" | "shiba" | "husky" | "alpaca" | "deer" | "wolf" | "cow"
  | "bull" | "donkey" | "horse" | "horse_white" | "stag"
  | "triceratops" | "stegosaurus" | "parasaur";
export type SceneId = "forest" | "garden" | "room" | "beach" | "snow" | "camp";
export type Mood = "day" | "sunset" | "night";
export type CameraId = "wide" | "two" | "close" | "follow" | "high";
export type MusicId = "morning" | "playful" | "night" | "none";
export type ActionKind =
  | "walk"
  | "run"
  | "jump"
  | "eat"
  | "dance"
  | "spin"
  | "sleep"
  | "say"
  | "emote"
  | "greet"
  | "hide"
  | "appear";
export type EmoteId = "heart" | "star" | "music" | "idea" | "question" | "zzz" | "sparkle";

export interface Actor {
  id: string;
  species: Species;
  name: string;
  palette: number;
  scale: number;
  x: number;
  z: number;
  facing: number;
}

export interface Beat {
  id: string;
  actorId: string;
  kind: ActionKind;
  x?: number;
  z?: number;
  text?: string;
  emote?: EmoteId;
  camera?: CameraId;
  seconds?: number;
}

export interface Project {
  version: 1;
  id: string;
  title: string;
  scene: SceneId;
  mood: Mood;
  camera: CameraId;
  music: MusicId;
  actors: Actor[];
  beats: Beat[];
  updatedAt: number;
}

export interface SpeciesInfo {
  id: Species;
  name: string;
  voice: number; // تردد الصوت التقريبي
  height: number;
  palettes: { name: string; fur: number; light: number; dark: number }[];
}

export const SPECIES: Record<Species, SpeciesInfo> = {
  fox: {
    id: "fox",
    name: "ثعلب",
    voice: 440,
    height: 0.95,
    palettes: [
      { name: "برتقالي", fur: 0xd96a2b, light: 0xf3e6cf, dark: 0x4a2a1c },
      { name: "ذهبي", fur: 0xe0a53a, light: 0xfff1d6, dark: 0x4a2a1c },
      { name: "وردي", fur: 0xe58aa1, light: 0xffe7ee, dark: 0x5a2a3a },
    ],
  },
  shiba: {
    id: "shiba",
    name: "شيبا",
    voice: 520,
    height: 0.78,
    palettes: [
      { name: "عسلي", fur: 0xc98a4b, light: 0xf7ead6, dark: 0x4a3324 },
      { name: "كريمي", fur: 0xe8d6b8, light: 0xfff7e8, dark: 0x5a4636 },
      { name: "حبشي", fur: 0x7a5238, light: 0xd9b892, dark: 0x2e1d14 },
    ],
  },
  husky: {
    id: "husky",
    name: "هسكي",
    voice: 400,
    height: 0.95,
    palettes: [
      { name: "رمادي", fur: 0x7e8a99, light: 0xf2f5f9, dark: 0x333a45 },
      { name: "أزرق", fur: 0x6f8fb8, light: 0xf0f5ff, dark: 0x2f3a4a },
      { name: "بنفسجي", fur: 0x9a86bd, light: 0xf3edff, dark: 0x3b2f52 },
    ],
  },
  alpaca: {
    id: "alpaca",
    name: "ألبكة",
    voice: 580,
    height: 1.25,
    palettes: [
      { name: "كريمي", fur: 0xead9bd, light: 0xfff8ec, dark: 0x6b5744 },
      { name: "بني", fur: 0xb98857, light: 0xf0d8b8, dark: 0x4d3320 },
      { name: "سماوي", fur: 0x9cc7d8, light: 0xeafaff, dark: 0x3f5a66 },
    ],
  },
  deer: {
    id: "deer",
    name: "غزالة",
    voice: 620,
    height: 1.2,
    palettes: [
      { name: "ندي", fur: 0xb07a4c, light: 0xf3e3cd, dark: 0x4a3020 },
      { name: "فاتح", fur: 0xd2a877, light: 0xfff4e2, dark: 0x5b4230 },
      { name: "أرجواني", fur: 0xb68ac9, light: 0xf9eeff, dark: 0x453050 },
    ],
  },
  wolf: {
    id: "wolf",
    name: "ذئب",
    voice: 360,
    height: 1.0,
    palettes: [
      { name: "رمادي", fur: 0x8a8f99, light: 0xe8ebf0, dark: 0x3b3f47 },
      { name: "أبيض", fur: 0xd9dde4, light: 0xfbfcff, dark: 0x5b606a },
      { name: "زيتوني", fur: 0x8a9a72, light: 0xeef3e2, dark: 0x3d4632 },
    ],
  },
  cow: {
    id: "cow",
    name: "بقرة",
    voice: 300,
    height: 1.25,
    palettes: [
      { name: "مرقّطة", fur: 0xf2efe8, light: 0xffffff, dark: 0x3a3630 },
      { name: "كريمية", fur: 0xe6d3b3, light: 0xfff8ea, dark: 0x5a4a36 },
      { name: "وردية", fur: 0xf0c6cf, light: 0xfff1f4, dark: 0x5a3a42 },
    ],
  },
  bull: {
    id: "bull",
    name: "ثور",
    voice: 250,
    height: 1.4,
    palettes: [
      { name: "بني", fur: 0x8a5a34, light: 0xe8d3ba, dark: 0x3c2716 },
      { name: "أسود", fur: 0x4a4440, light: 0xd8d2cb, dark: 0x211d1a },
      { name: "ثلجي", fur: 0xe7e2d8, light: 0xfffdf7, dark: 0x6a6055 },
    ],
  },
  donkey: {
    id: "donkey",
    name: "حمار",
    voice: 300,
    height: 1.15,
    palettes: [
      { name: "رمادي", fur: 0x9a97a0, light: 0xece9f0, dark: 0x46434b },
      { name: "بني", fur: 0xa67c58, light: 0xf2e2ce, dark: 0x4d3624 },
      { name: "سماوي", fur: 0x8fb3c9, light: 0xeaf6ff, dark: 0x3c5566 },
    ],
  },
  horse: {
    id: "horse",
    name: "حصان",
    voice: 340,
    height: 1.6,
    palettes: [
      { name: "كميت", fur: 0x8c4a26, light: 0xf0dcc6, dark: 0x3a1c0c },
      { name: "ذهبي", fur: 0xd0a05a, light: 0xfff2da, dark: 0x5b3f1c },
      { name: "رمادي", fur: 0x8d939c, light: 0xeef1f6, dark: 0x3b3f46 },
    ],
  },
  horse_white: {
    id: "horse_white",
    name: "حصان أبيض",
    voice: 380,
    height: 1.6,
    palettes: [
      { name: "أبيض", fur: 0xf0ece2, light: 0xffffff, dark: 0x6b6259 },
      { name: "لؤلؤي", fur: 0xe6e9f5, light: 0xfdfdff, dark: 0x5c6180 },
      { name: "وردي", fur: 0xf2cfd8, light: 0xfff4f7, dark: 0x6b4a53 },
    ],
  },
  stag: {
    id: "stag",
    name: "أيل",
    voice: 360,
    height: 1.5,
    palettes: [
      { name: "بني", fur: 0x8f6136, light: 0xf1e0c9, dark: 0x3f2a14 },
      { name: "فاتح", fur: 0xc79a63, light: 0xfff4e2, dark: 0x5a4227 },
      { name: "زيتوني", fur: 0x8a9464, light: 0xeff3dc, dark: 0x3f4529 },
    ],
  },
  triceratops: {
    id: "triceratops",
    name: "ديناصور",
    voice: 200,
    height: 1.5,
    palettes: [
      { name: "أخضر", fur: 0x6f9b5a, light: 0xd9edc6, dark: 0x2f4a22 },
      { name: "برتقالي", fur: 0xd08a4a, light: 0xf8e3c4, dark: 0x5c3617 },
      { name: "بنفسجي", fur: 0x8f7bbf, light: 0xe9e1ff, dark: 0x3d3160 },
    ],
  },
  stegosaurus: {
    id: "stegosaurus",
    name: "ستيغي",
    voice: 220,
    height: 1.55,
    palettes: [
      { name: "أخضر", fur: 0x7aa85e, light: 0xe0f0cc, dark: 0x35501f },
      { name: "أزرق", fur: 0x6f9db8, light: 0xdff0fa, dark: 0x2c4a5c },
      { name: "وردي", fur: 0xd68fa6, light: 0xffe9f0, dark: 0x5c2f3d },
    ],
  },
  parasaur: {
    id: "parasaur",
    name: "بارا",
    voice: 260,
    height: 1.6,
    palettes: [
      { name: "أخضر", fur: 0x82a56b, light: 0xe2efd5, dark: 0x384a2a },
      { name: "أصفر", fur: 0xd9b866, light: 0xfaf0d3, dark: 0x5d4a1f },
      { name: "سماوي", fur: 0x86b6c9, light: 0xe6f6ff, dark: 0x33525e },
    ],
  },
};


export const ACTION_INFO: Record<ActionKind, { name: string; short: string; hint: string }> = {
  walk: { name: "يمشي", short: "مشي", hint: "اختر مكانًا في المسرح" },
  run: { name: "يجري", short: "جري", hint: "اختر مكانًا بعيدًا" },
  jump: { name: "يقفز", short: "قفز", hint: "قفزة فرح" },
  eat: { name: "يأكل", short: "أكل", hint: "لقمة شهية" },
  dance: { name: "يرقص", short: "رقص", hint: "رقصة مرحة" },
  spin: { name: "يدور", short: "دوران", hint: "لفة كاملة" },
  sleep: { name: "ينام", short: "نوم", hint: "غفوة صغيرة" },
  say: { name: "يتكلم", short: "كلام", hint: "اكتب ما يقوله" },
  emote: { name: "يشعر", short: "شعور", hint: "قلب أو نجمة أو فكرة" },
  greet: { name: "يسلّم", short: "تحية", hint: "مرحبًا بالأصدقاء" },
  hide: { name: "يختفي", short: "غياب", hint: "يخرج من المشهد" },
  appear: { name: "يظهر", short: "ظهور", hint: "ينضم إلى المشهد" },
};

export const SCENES: Record<SceneId, { name: string; desc: string; ground: number }> = {
  forest: { name: "الغابة", desc: "أشجار وعشب ويحنّات", ground: 0x7cc16b },
  garden: { name: "الحقل", desc: "ذرة وزرع وسياج", ground: 0x9ccb6a },
  room: { name: "البيت", desc: "غرفة دافئة وسجادة", ground: 0xc89a6a },
  beach: { name: "البحر", desc: "رمل ونخيل وماء", ground: 0xeed9a8 },
  snow: { name: "الثلج", desc: "صنوبر وأرض بيضاء", ground: 0xeef3f8 },
  camp: { name: "المخيم", desc: "خيمة ونار ومقعد", ground: 0x86a45e },
};

export const MOODS: Record<Mood, { name: string }> = {
  day: { name: "نهار" },
  sunset: { name: "غروب" },
  night: { name: "ليل" },
};

export const CAMERAS: Record<CameraId, { name: string }> = {
  wide: { name: "واسعة" },
  two: { name: "الاثنان" },
  close: { name: "قريبة" },
  follow: { name: "تلاحق" },
  high: { name: "من فوق" },
};

export const MUSIC: Record<MusicId, { name: string }> = {
  morning: { name: "صباح" },
  playful: { name: "مرح" },
  night: { name: "ليل" },
  none: { name: "بلا موسيقى" },
};

export const EMOTES: Record<EmoteId, string> = {
  heart: "قلب",
  star: "نجمة",
  music: "موسيقى",
  idea: "فكرة",
  question: "سؤال",
  zzz: "نعاس",
  sparkle: "بريق",
};

export const MAX_ACTORS = 6;
export const MIN_ACTORS = 1;
export const MAX_BEATS = 60;
export const WORLD_RADIUS = 7;

export function newId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-3)}`;
}

export function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

export function actorById(p: Project, id: string): Actor | undefined {
  return p.actors.find((a) => a.id === id);
}

const CLIP_FOR_ACTION: Record<ActionKind, string> = {
  walk: "Walk",
  run: "Gallop",
  jump: "Gallop_Jump",
  eat: "Eating",
  dance: "Idle_2",
  spin: "Idle",
  sleep: "Idle_2_HeadLow",
  say: "Idle",
  emote: "Idle",
  greet: "Idle",
  hide: "Idle",
  appear: "Idle",
};

const DEFAULT_SECONDS: Record<ActionKind, number> = {
  walk: 0,
  run: 0,
  jump: 1.05,
  eat: 2.2,
  dance: 2.8,
  spin: 1.15,
  sleep: 2.8,
  say: 0,
  emote: 1.6,
  greet: 1.8,
  hide: 0.9,
  appear: 1.1,
};

export const INTRO = 1.7;
export const OUTRO = 3.2;

export interface BeatWindow {
  beat: Beat;
  start: number;
  dur: number;
  from: { x: number; z: number };
  to: { x: number; z: number };
  facing: number;
}

export interface Layout {
  windows: BeatWindow[];
  total: number;
  storyEnd: number;
  cues: { t: number; camera: CameraId }[];
}

function faceToward(fromX: number, fromZ: number, toX: number, toZ: number, fallback: number): number {
  const dx = toX - fromX;
  const dz = toZ - fromZ;
  if (Math.hypot(dx, dz) < 0.05) return fallback;
  return Math.atan2(dx, dz);
}

/** يرتّب اللقطات على الزمن ويحسب بداية ونهاية كل فعل. حتمي بالكامل. */
export function layout(project: Project): Layout {
  const pos = new Map<string, { x: number; z: number; facing: number }>();
  // في البيت نُبقي الأصدقاء داخل أرضية الغرفة وإطار الكاميرا.
  const inRoom = project.scene === "room";
  // حتى لا يخرج صديق من إطار الكاميرا الواسعة: نمنع المواضع القريبة جدًا من العدسة
  // (z موجب كبير) في أي مكان.
  const fit = (x: number, z: number) => {
    if (inRoom) return { x: clamp(x, -3.4, 3.4), z: clamp(z, -2.6, 1.9) };
    const zz = clamp(z, -6.6, 1.2);
    // كلما اقترب الصديق من الكاميرا ضاق العرض المسموح، فلا يُقصّ من الإطار.
    const maxX = 4.9 - Math.max(0, zz) * 1.6;
    return { x: clamp(x, -maxX, maxX), z: zz };
  };
  for (const a of project.actors) {
    const f = fit(a.x, a.z);
    pos.set(a.id, { x: f.x, z: f.z, facing: a.facing });
  }

  const windows: BeatWindow[] = [];
  const cues: { t: number; camera: CameraId }[] = [{ t: 0, camera: project.camera }];
  let t = INTRO;
  for (const beat of project.beats) {
    const current = pos.get(beat.actorId);
    if (!current) continue;
    const from = { x: current.x, z: current.z };
    let to = { x: current.x, z: current.z };
    const hasTarget = typeof beat.x === "number" && typeof beat.z === "number";
    if (hasTarget) {
      const f = fit(clamp(beat.x!, -WORLD_RADIUS + 0.4, WORLD_RADIUS - 0.4), clamp(beat.z!, -WORLD_RADIUS + 0.4, WORLD_RADIUS - 0.4));
      to = { x: f.x, z: f.z };
    }
    const dist = Math.hypot(to.x - from.x, to.z - from.z);

    let facing = current.facing;
    if (beat.kind === "walk" || beat.kind === "run" || beat.kind === "jump") {
      facing = faceToward(from.x, from.z, to.x, to.z, current.facing);
    } else if (beat.kind === "say" || beat.kind === "greet" || beat.kind === "emote") {
      // ينظر إلى أقرب صديق، أو إلى الكاميرا إن كان وحده.
      let nearest: { x: number; z: number } | null = null;
      let best = Infinity;
      for (const other of project.actors) {
        if (other.id === beat.actorId) continue;
        const p = pos.get(other.id);
        if (!p) continue;
        const d = Math.hypot(p.x - from.x, p.z - from.z);
        if (d < best) {
          best = d;
          nearest = p;
        }
      }
      facing = nearest ? faceToward(from.x, from.z, nearest.x, nearest.z, current.facing) : 0;
    }

    let dur = beat.seconds ?? DEFAULT_SECONDS[beat.kind];
    if (beat.kind === "walk") dur = clamp(dist / 1.25, 0.55, 7);
    if (beat.kind === "run") dur = clamp(dist / 3.1, 0.5, 5);
    if (beat.kind === "say") dur = clamp(1.5 + (beat.text?.trim().length ?? 0) * 0.055, 2.0, 6.5);
    dur = clamp(dur, 0.3, 12);

    windows.push({ beat, start: t, dur, from, to, facing });
    pos.set(beat.actorId, { x: to.x, z: to.z, facing });

    if (beat.camera) cues.push({ t, camera: beat.camera });
    t += dur;
  }

  const storyEnd = t;
  const total = storyEnd + OUTRO;
  return { windows, total, storyEnd, cues };
}

export function clipFor(kind: ActionKind): string {
  return CLIP_FOR_ACTION[kind];
}

export function defaultCameraFor(scene: SceneId): CameraId {
  return scene === "room" ? "two" : "wide";
}

export function findBeatIndexAt(l: Layout, t: number): number {
  for (let i = 0; i < l.windows.length; i++) {
    const w = l.windows[i];
    if (t >= w.start && t < w.start + w.dur) return i;
  }
  return l.windows.length ? l.windows.length - 1 : -1;
}

export function beatTime(l: Layout, index: number): number {
  return l.windows[index]?.start ?? 0;
}

/* ------------------------------- أمثلة جاهزة ------------------------------- */

const FOX: Actor = {
  id: "a1",
  species: "fox",
  name: "فرحان",
  palette: 0,
  scale: 1,
  x: -1.7,
  z: 1.4,
  facing: 0.4,
};
const SHIBA: Actor = {
  id: "a2",
  species: "shiba",
  name: "كوكو",
  palette: 0,
  scale: 1,
  x: 1.5,
  z: 0.4,
  facing: -0.6,
};
const ALPACA: Actor = {
  id: "a3",
  species: "alpaca",
  name: "بسبوس",
  palette: 0,
  scale: 1,
  x: 0.2,
  z: -2.6,
  facing: 0.1,
};

export function demoProject(): Project {
  return {
    version: 1,
    id: newId("film"),
    title: "نجمة في الغابة",
    scene: "forest",
    mood: "sunset",
    camera: "wide",
    music: "playful",
    actors: [FOX, SHIBA, ALPACA],
    updatedAt: Date.now(),
    beats: [
      { id: newId("b"), actorId: "a1", kind: "say", text: "كوكو! انظري… نجمةٌ سقطت بين الأشجار!", camera: "two" },
      { id: newId("b"), actorId: "a2", kind: "say", text: "هيا بنا نجدها قبل أن ينام القمر!" },
      { id: newId("b"), actorId: "a2", kind: "run", x: -3.4, z: -1.9, camera: "follow" },
      { id: newId("b"), actorId: "a1", kind: "run", x: -4.1, z: -1.2 },
      { id: newId("b"), actorId: "a1", kind: "emote", emote: "star", camera: "close" },
      { id: newId("b"), actorId: "a3", kind: "say", text: "هل أستطيع البحث معكم؟", camera: "two" },
      { id: newId("b"), actorId: "a2", kind: "say", text: "طبعًا! الأصدقاء يبحثون معًا." },
      { id: newId("b"), actorId: "a1", kind: "jump", camera: "two" },
      { id: newId("b"), actorId: "a2", kind: "dance" },
      { id: newId("b"), actorId: "a3", kind: "dance" },
      { id: newId("b"), actorId: "a1", kind: "say", text: "وجدناها! النجمة تلمع فوقنا.", emote: "sparkle", camera: "wide" },
      { id: newId("b"), actorId: "a3", kind: "greet" },
    ],
  };
}

export function starterProject(): Project {
  return {
    version: 1,
    id: newId("film"),
    title: "حكايتي",
    scene: "forest",
    mood: "day",
    camera: "wide",
    music: "morning",
    actors: [{ ...FOX, x: -1.2, z: 1.1, facing: -0.3 }, { ...SHIBA, x: 1.6, z: 0.9, facing: 0.4 }],
    updatedAt: Date.now(),
    beats: [{ id: newId("b"), actorId: "a1", kind: "say", text: "مرحبًا! أنا فرحان. ماذا سنحكي اليوم؟" }],
  };
}

/* ------------------------------- التحقق ------------------------------- */

const SPECIES_IDS = Object.keys(SPECIES) as Species[];
const SCENE_IDS = Object.keys(SCENES) as SceneId[];
const MOOD_IDS = Object.keys(MOODS) as Mood[];
const CAMERA_IDS = Object.keys(CAMERAS) as CameraId[];
const MUSIC_IDS = Object.keys(MUSIC) as MusicId[];
const ACTION_IDS = Object.keys(ACTION_INFO) as ActionKind[];
const EMOTE_IDS = Object.keys(EMOTES) as EmoteId[];

function isNum(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

/** يقرأ مشروعًا قادمًا من ملف أو تخزين محلي ويعيد مشروعًا صالحًا أو رسالة فشل بشرية. */
export function parseProject(raw: unknown): { ok: true; project: Project } | { ok: false; error: string } {
  if (!raw || typeof raw !== "object") return { ok: false, error: "الملف ليس مشروع حكاية." };
  const o = raw as Record<string, unknown>;
  if (o.version !== 1) return { ok: false, error: "نسخة الملف غير معروفة. استخدم ملفًا من ركن الصغار." };
  if (typeof o.title !== "string" || !o.title.trim()) return { ok: false, error: "الحكاية بلا عنوان." };
  if (!SCENE_IDS.includes(o.scene as SceneId)) return { ok: false, error: "المكان غير معروف." };
  if (!MOOD_IDS.includes(o.mood as Mood)) return { ok: false, error: "وقت اليوم غير معروف." };
  if (!CAMERA_IDS.includes(o.camera as CameraId)) return { ok: false, error: "زاوية الكاميرا غير معروفة." };
  if (!MUSIC_IDS.includes(o.music as MusicId)) return { ok: false, error: "الموسيقى غير معروفة." };
  if (!Array.isArray(o.actors) || o.actors.length < MIN_ACTORS) return { ok: false, error: "الحكاية تحتاج صديقًا واحدًا على الأقل." };
  if (o.actors.length > MAX_ACTORS) return { ok: false, error: `لا يمكن أن يكون في المشهد أكثر من ${MAX_ACTORS} أصدقاء.` };
  const actors: Actor[] = [];
  const ids = new Set<string>();
  for (const [i, item] of o.actors.entries()) {
    if (!item || typeof item !== "object") return { ok: false, error: "صديق غير صالح في الملف." };
    const a = item as Record<string, unknown>;
    if (typeof a.id !== "string" || ids.has(a.id)) return { ok: false, error: "معرّف صديق مكرر." };
    if (!SPECIES_IDS.includes(a.species as Species)) return { ok: false, error: "نوع صديق غير معروف." };
    if (typeof a.name !== "string" || !a.name.trim()) return { ok: false, error: "صديق بلا اسم." };
    if (!isNum(a.x) || !isNum(a.z) || !isNum(a.facing)) return { ok: false, error: "موضع صديق غير صالح." };
    ids.add(a.id);
    actors.push({
      id: a.id,
      species: a.species as Species,
      name: a.name.slice(0, 18),
      palette: isNum(a.palette) ? clamp(Math.floor(a.palette), 0, 2) : 0,
      scale: isNum(a.scale) ? clamp(a.scale, 0.7, 1.4) : 1,
      x: clamp(a.x, -WORLD_RADIUS, WORLD_RADIUS),
      z: clamp(a.z, -WORLD_RADIUS, WORLD_RADIUS),
      facing: a.facing,
      ...(i < 0 ? {} : {}),
    });
  }
  const beats: Beat[] = [];
  if (o.beats !== undefined && !Array.isArray(o.beats)) return { ok: false, error: "قائمة الحركات غير صالحة." };
  for (const item of Array.isArray(o.beats) ? o.beats : []) {
    if (!item || typeof item !== "object") continue;
    const b = item as Record<string, unknown>;
    if (typeof b.id !== "string" || typeof b.actorId !== "string" || !ids.has(b.actorId)) continue;
    if (!ACTION_IDS.includes(b.kind as ActionKind)) continue;
    beats.push({
      id: b.id,
      actorId: b.actorId,
      kind: b.kind as ActionKind,
      x: isNum(b.x) ? clamp(b.x, -WORLD_RADIUS, WORLD_RADIUS) : undefined,
      z: isNum(b.z) ? clamp(b.z, -WORLD_RADIUS, WORLD_RADIUS) : undefined,
      text: typeof b.text === "string" ? b.text.slice(0, 140) : undefined,
      emote: EMOTE_IDS.includes(b.emote as EmoteId) ? (b.emote as EmoteId) : undefined,
      camera: CAMERA_IDS.includes(b.camera as CameraId) ? (b.camera as CameraId) : undefined,
      seconds: isNum(b.seconds) ? clamp(b.seconds, 0.3, 12) : undefined,
    });
    if (beats.length >= MAX_BEATS) break;
  }
  return {
    ok: true,
    project: {
      version: 1,
      id: typeof o.id === "string" ? o.id : newId("film"),
      title: o.title.trim().slice(0, 60),
      scene: o.scene as SceneId,
      mood: o.mood as Mood,
      camera: o.camera as CameraId,
      music: o.music as MusicId,
      actors,
      beats,
      updatedAt: Date.now(),
    },
  };
}
