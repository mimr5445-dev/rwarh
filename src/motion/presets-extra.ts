import {
  createDefaultShot,
  defaultColorGrade,
  defaultLightsPreset,
  inferAssetKind,
  type CastMember,
  type LightingPresetId,
  type LutPresetId,
  type MotionEvent,
  type MotionScenario,
  type ShotDefinition,
} from "./schema";
import type {
  AnimClipId,
  CameraModeId,
  EmotionId,
  EnvironmentId,
  MusicTrackId,
  TimeOfDayId,
  VfxEffectId,
  WeaponId,
  WeatherId,
} from "./catalog";
import type { StudioId } from "./studios";

export type ScenarioCategoryId = "cinematic" | "military_history" | "documentary" | "creative";

export const SCENARIO_CATEGORIES: Record<ScenarioCategoryId, string> = {
  cinematic: "سينمائية وقصصية",
  military_history: "عسكرية وتاريخية",
  documentary: "وثائقية وتفسيرية",
  creative: "إبداعية وتجارية",
};

export interface ExtendedPreset {
  id: string;
  studio: StudioId;
  category: ScenarioCategoryId;
  blurb: string;
  scenario: MotionScenario;
}

type Speed = "walk" | "run" | "sneak" | "crawl";
const who = (id: string, asset: CastMember["asset"], x: number, z: number, facing = 0, extra: Partial<CastMember> = {}): CastMember =>
  ({ id, asset, kind: inferAssetKind(asset) ?? "prop", x, z, facing, ...extra });
const cam = (t: number, mode: CameraModeId, target: string, dur: number): MotionEvent => ({ t, type: "camera", mode, target, dur });
const cap = (t: number, text: string, dur = 3): MotionEvent => ({ t, type: "caption", text, dur });
const mv = (t: number, actor: string, toX: number, toZ: number, speed: Speed, dur: number, emotion?: EmotionId): MotionEvent =>
  ({ t, type: "move", actor, toX, toZ, speed, dur, ...(emotion ? { emotion } : {}) });
const act = (t: number, actor: string, anim: AnimClipId, dur: number, emotion?: EmotionId, lookAt?: string): MotionEvent =>
  ({ t, type: "action", actor, anim, dur, ...(emotion ? { emotion } : {}), ...(lookAt ? { lookAt } : {}) });
const drive = (t: number, actor: string, toX: number, toZ: number, dur: number, toY?: number): MotionEvent =>
  ({ t, type: "vehicle_move", actor, toX, toZ, dur, ...(toY !== undefined ? { toY } : {}) });
const shoot = (t: number, actor: string, weapon: WeaponId, targetX: number, targetZ: number, dur = 1.2): MotionEvent =>
  ({ t, type: "fire", actor, weapon, targetX, targetZ, dur });
const fx = (t: number, effect: VfxEffectId, x: number, z: number, scale = 1): MotionEvent =>
  ({ t, type: "vfx", effect, x, z, scale });
const mus = (t: number, track: MusicTrackId, volume = 0.5, fade = 1.2): MotionEvent =>
  ({ t, type: "music", track, volume, fade });

function makeShot(
  idx: number,
  title: string,
  start: number,
  duration: number,
  camMode: CameraModeId,
  target: string | undefined,
  lightPreset: LightingPresetId,
  lut: LutPresetId,
  transition: ShotDefinition["transition"] = "cut",
): ShotDefinition {
  const s = createDefaultShot(idx, start, duration, camMode, target);
  s.title = title;
  s.lighting = defaultLightsPreset(lightPreset);
  s.colorGrading = defaultColorGrade(lut);
  s.transition = transition;
  return s;
}

function buildScenario(
  title: string,
  environment: EnvironmentId,
  duration: number,
  music: MusicTrackId,
  cast: CastMember[],
  events: MotionEvent[],
  opts: {
    timeOfDay?: TimeOfDayId;
    weather?: WeatherId;
    lightPreset?: LightingPresetId;
    lut?: LutPresetId;
  } = {},
): MotionScenario {
  const evs: MotionEvent[] = events.map((e, i) => ({ ...e, id: `ex_${i}` })).sort((a, b) => a.t - b.t);
  const camEvs = evs.filter((e): e is Extract<MotionEvent, { type: "camera" }> => e.type === "camera");
  const lightP = opts.lightPreset ?? "studio";
  const lutP = opts.lut ?? "cinematic";
  const shots = camEvs.length
    ? camEvs.map((c, idx) => {
        const nextT = camEvs[idx + 1]?.t ?? duration;
        return makeShot(idx, `اللقطة ${idx + 1}`, c.t, Math.max(1.5, Number((nextT - c.t).toFixed(2))), c.mode, c.target, lightP, lutP, idx === 0 ? "fade" : "cut");
      })
    : [makeShot(0, "اللقطة 1", 0, duration, "establishing", cast[0]?.id, lightP, lutP)];
  return {
    format: "rakan.motion",
    version: 5,
    title,
    environment,
    duration,
    ...(opts.timeOfDay ? { timeOfDay: opts.timeOfDay } : {}),
    ...(opts.weather ? { weather: opts.weather } : {}),
    music: { track: music, volume: 0.5, fadeIn: 1.2, fadeOut: 1.6 },
    cast,
    events: evs,
    shots,
  };
}

export const EXTRA_PRESETS: ExtendedPreset[] = [
  // ── 5 إضافية للسينمائية والقصصية (لتصبح 10 مع الـ 5 الأساسية) ──
  {
    id: "alley-rescue",
    studio: "cinematic",
    category: "cinematic",
    blurb: "إنقاذ مدني داخل حارة تحت القصف بمرافقة إسعاف",
    scenario: buildScenario("إنقاذ في الزقاق الضيق", "aleppo_street", 16, "heartbeat", [
      who("medic_1", "medic", -7, 2, 90, { label: "سلمى" }),
      who("yusuf_1", "yusuf", 1.2, -0.8, -90, { label: "يوسف", emotion: "fear" }),
      who("amb_1", "ambulance", -10.5, -2.5, 85, { label: "الإسعاف" }),
      who("barrel_1", "fuel_barrel", 5, -1.5),
    ], [
      cam(0, "establishing", "medic_1", 3), cap(0.2, "نداء استغاثة من الحي القديم", 2.8),
      mv(0.4, "medic_1", -0.2, -0.5, "run", 3.4, "focused"),
      drive(1, "amb_1", -3.8, -2.2, 3.6),
      cam(3.8, "close_up", "yusuf_1", 2.8), act(4, "yusuf_1", "cry", 2.4, "fear"),
      fx(5.2, "smoke_screen", 4.5, -1.2),
      cam(6.8, "two_shot", "medic_1", 3.6), act(7, "medic_1", "kneel", 2.5, "focused", "yusuf_1"),
      cap(7.2, "لا تخف… وصلنا في الوقت المناسب", 3),
      mv(9.8, "medic_1", -3.2, -1.2, "walk", 4.2, "happy"), mv(10, "yusuf_1", -2.8, -1.8, "walk", 4.0, "happy"),
      cam(12, "pull_back", "amb_1", 4), mus(13, "emotional_piano", 0.55, 1.2),
    ], { timeOfDay: "sunset", weather: "dust", lightPreset: "sunset", lut: "filmic" }),
  },
  {
    id: "midnight-convoy",
    studio: "cinematic",
    category: "cinematic",
    blurb: "موكب ليلي في ساحة المدينة تحت المطر مع كمين مفاجئ",
    scenario: buildScenario("الموكب الليلي في الساحة", "city_plaza", 15, "mystery_drone", [
      who("exec_1", "businessman", -5, 1, 90, { label: "المسؤول" }),
      who("rashid_1", "rashid", -6.5, 2.2, 90, { label: "راشد" }),
      who("sedan_1", "sedan", -10, -2.2, 90, { label: "السيارة" }),
      who("jeep_1", "jeep", 10, -2.2, -90, { label: "المطاردة" }),
      who("lamp_1", "street_lamp", 0, -4.5),
    ], [
      cam(0, "dolly_track", "sedan_1", 3.5), drive(0.3, "sedan_1", -1, -2.2, 4),
      cap(0.4, "منتصف الليل — موكب سري وسط المدينة", 3),
      mv(1.5, "exec_1", -0.8, 0.5, "walk", 3), mv(1.8, "rashid_1", -2, 1.4, "walk", 3, "focused"),
      fx(4.8, "lightning", 2, -3),
      cam(5, "dutch_tension", "jeep_1", 3), drive(5.1, "jeep_1", 2.2, -2.0, 3.2),
      mus(5.4, "epic_tension", 0.55, 0.8),
      cam(8.2, "handheld_action", "rashid_1", 3.5), act(8.4, "rashid_1", "aim", 2.8, "angry", "jeep_1"),
      shoot(9.6, "rashid_1", "rifle", 2.2, -2.0, 1.0), fx(10.5, "sparks", 2.2, -2.0),
      cam(11.8, "orbit_dramatic", "rashid_1", 3.2),
    ], { timeOfDay: "night", weather: "rain", lightPreset: "rainy", lut: "night" }),
  },
  {
    id: "broken-bridge",
    studio: "cinematic",
    category: "cinematic",
    blurb: "مواجهة صحفية وشهود وسط المنطقة الصناعية ليلاً",
    scenario: buildScenario("شهادة من المنطقة الصناعية", "industrial_zone", 15, "emotional_piano", [
      who("dania_1", "dania", -4, 2, 70, { label: "دانيا" }),
      who("cam_1", "cameraman", -6.2, 3.2, 65, { label: "المصور" }),
      who("worker_1", "worker", 2.2, 0.6, -80, { label: "شاهد عيان" }),
      who("barrel_1", "fuel_barrel", 5, -3),
    ], [
      cam(0, "establishing", "dania_1", 3), mv(0.3, "dania_1", -0.6, 1, "walk", 2.8, "focused"),
      act(0.5, "cam_1", "aim", 8, "focused", "dania_1"),
      cam(3.2, "two_shot", "dania_1", 4), act(3.4, "dania_1", "talk", 3.4, "focused", "worker_1"),
      cap(3.5, "الصحافة توثّق اللحظات الحرجة", 3),
      cam(7.2, "close_up", "worker_1", 3.4), act(7.4, "worker_1", "talk", 3, "fear", "dania_1"),
      fx(8.4, "fire", 5, -3), fx(10.2, "fog_bank", -1, -2),
      cam(10.8, "crane_rise", "dania_1", 4.2),
    ], { timeOfDay: "night", weather: "fog", lightPreset: "dramatic", lut: "high_contrast" }),
  },
  {
    id: "neon-interrogation",
    studio: "cinematic",
    category: "cinematic",
    blurb: "حوار استجواب متوتر بإضاءة درامية قوية",
    scenario: buildScenario("غرفة التحقيق — كشف الحقيقة", "studio_stage", 14, "heartbeat", [
      who("rashid_1", "rashid", -1.4, 0, 90, { label: "المحقق" }),
      who("shadow_1", "shadow", 1.4, 0, -90, { label: "المشتبه" }),
    ], [
      cam(0, "low_hero", "rashid_1", 3), act(0.2, "shadow_1", "sit", 9),
      act(0.5, "rashid_1", "point", 2.6, "angry", "shadow_1"), cap(0.6, "أين أُخفيت الوثائق؟", 3),
      cam(3.4, "close_up", "shadow_1", 3.5), act(3.6, "shadow_1", "think", 3, "focused"),
      cam(7.0, "over_shoulder", "rashid_1", 3.5), act(7.2, "rashid_1", "shout", 2.5, "angry", "shadow_1"),
      cam(10.5, "orbit_dramatic", "shadow_1", 3.5), act(10.8, "shadow_1", "talk", 3, "fear", "rashid_1"),
      cap(11, "الاعتراف يقلب موازين القصة", 3),
    ], { timeOfDay: "night", weather: "clear", lightPreset: "dramatic", lut: "high_contrast" }),
  },
  {
    id: "storm-lighthouse",
    studio: "cinematic",
    category: "cinematic",
    blurb: "عاصفة ساحلية ونداء نجاة على الشاطئ مع برق وضباب",
    scenario: buildScenario("عاصفة الشاطئ والنجاة", "coast_beach", 16, "sad_strings", [
      who("caravan_1", "caravan", -5, 3, 20, { label: "البحار" }),
      who("yusuf_1", "yusuf", -3.2, 4.2, 10, { label: "يوسف" }),
      who("boat_1", "patrol_boat", 5, -6, -135, { label: "زورق الإنقاذ" }),
      who("fire_1", "campfire", -4.2, 1.8),
    ], [
      cam(0, "establishing", "caravan_1", 3.5), fx(0.6, "rain_heavy", 0, 0),
      act(0.5, "caravan_1", "look_around", 3, "fear"), cap(0.5, "إشارة ضوئية وسط العاصفة", 3),
      fx(3.2, "flare", -4, 2), fx(3.6, "lightning", 2, -8),
      cam(4.0, "push_in", "boat_1", 4), drive(4.2, "boat_1", -1, -2.5, 5),
      cam(8.5, "two_shot", "caravan_1", 4), act(8.8, "yusuf_1", "wave", 3, "happy", "boat_1"),
      act(9.2, "caravan_1", "celebrate", 3, "happy"), mus(11.5, "heroic_brass", 0.5, 1.2),
      cam(12.5, "crane_rise", "boat_1", 3.5),
    ], { timeOfDay: "night", weather: "rain", lightPreset: "backlight", lut: "cold" }),
  },

  // ── 5 إضافية للعسكرية والتاريخية (لتصبح 10 مع الـ 5 الأساسية) ──
  {
    id: "amphibious-landing",
    studio: "geopolitical",
    category: "military_history",
    blurb: "إنزال بحري بالفرقاطة وزورق الدورية والمدرعات على الساحل",
    scenario: buildScenario("عملية الإنزال الساحلي", "coast_beach", 18, "war_drums", [
      who("warship_1", "warship", 8, -9, -155, { label: "الفرقاطة" }),
      who("boat_1", "patrol_boat", -2, -6.5, 170, { label: "زورق الإنزال" }),
      who("apc_1", "apc", -4, 3.5, 15, { label: "مدرعة الاقتحام" }),
      who("fares_1", "fares", -2, 5.2, 0, { label: "النقيب فارس" }),
      who("tower_1", "watchtower", 8.5, 5.5),
    ], [
      cam(0, "establishing", "warship_1", 4), cap(0.3, "الأسطول البحري يغطي عملية الإنزال", 3.2),
      drive(0.8, "boat_1", -3.2, -1.5, 4.5), shoot(2.5, "warship_1", "missile", 8.5, 5.5, 1.4),
      cam(4.2, "low_hero", "apc_1", 3.8), drive(4.5, "apc_1", 2.5, 4.5, 4.2),
      mv(5.0, "fares_1", 3.5, 6.2, "run", 3.2, "angry"),
      fx(7.5, "smoke_screen", 5, 4), cam(8.5, "handheld_action", "fares_1", 4.5),
      shoot(9.0, "apc_1", "autocannon", 8.5, 5.5, 1.6),
      cam(13.2, "crane_rise", "fares_1", 4.8), act(13.5, "fares_1", "salute", 3, "focused"),
    ], { timeOfDay: "dawn", weather: "clear", lightPreset: "daylight", lut: "cinematic" }),
  },
  {
    id: "mountain-ambush",
    studio: "battle",
    category: "military_history",
    blurb: "كمين جبلي في الثلج مع قناص ومدفع ميداني ومروحية",
    scenario: buildScenario("كمين الممر الجبلي", "mountain_pass", 17, "epic_tension", [
      who("sniper_1", "sniper", -8.5, -4, 65, { label: "صقر" }),
      who("artillery_1", "artillery", -10, 4, 85, { label: "المدفعية" }),
      who("tank_1", "tank", 9, -0.5, -90, { label: "دبابة الخصم" }),
      who("heli_1", "helicopter", -11, 8, 90, { label: "مروحية الصقر", y: 6.5 }),
    ], [
      cam(0, "establishing", "sniper_1", 3.5), act(0.2, "sniper_1", "crouch", 5, "focused", "tank_1"),
      cap(0.4, "الممر الثلجي — رصد الرتل المدرع", 3),
      drive(1.2, "tank_1", 2.5, -0.5, 4.5), cam(3.8, "close_up", "sniper_1", 2.6),
      shoot(5.8, "artillery_1", "cannon", 2.5, -0.5, 1.3),
      cam(7.2, "handheld_action", "tank_1", 4), fx(7.4, "shockwave", 2.5, -0.5),
      drive(8.6, "heli_1", 0, -2, 4.5, 5.8),
      shoot(10.5, "heli_1", "missile", 2.5, -0.5, 1.3),
      cam(13.0, "birds_eye", "tank_1", 4),
    ], { timeOfDay: "day", weather: "snow", lightPreset: "daylight", lut: "cold" }),
  },
  {
    id: "harbor-blockade",
    studio: "geopolitical",
    category: "military_history",
    blurb: "حصار ميناء الحاويات مع سفينة حربية وزورق ورادار",
    scenario: buildScenario("فرض الحصار البحري على الميناء", "harbor_docks", 16, "war_drums", [
      who("warship_1", "warship", -7, -14, 110, { label: "الفرقاطة" }),
      who("patrol_1", "patrol_boat", 5, -13, -120, { label: "الدورية" }),
      who("general_1", "general", -4, 2.5, 180, { label: "القائد" }),
      who("drone_1", "drone", 0, -4, 0, { label: "استطلاع", y: 5.2 }),
    ], [
      cam(0, "top_tactical", "warship_1", 4), cap(0.2, "الانتشار البحري وإغلاق الممر الملاحي", 3.2),
      drive(0.8, "patrol_1", -1, -13, 4.2), drive(1.2, "drone_1", 0, -10, 4, 5.5),
      cam(4.4, "low_hero", "general_1", 3.5), act(4.6, "general_1", "point", 2.6, "focused", "warship_1"),
      fx(7.5, "flare", 0, -12),
      cam(8.4, "orbit_dramatic", "patrol_1", 4.5), mus(12.2, "heroic_brass", 0.48, 1),
      cam(13.0, "pull_back", "general_1", 3),
    ], { timeOfDay: "night", weather: "fog", lightPreset: "night", lut: "documentary" }),
  },
  {
    id: "fortress-siege",
    studio: "history",
    category: "military_history",
    blurb: "حصار تاريخي بالفرسان والحراس والرايات عند قاعة الملك",
    scenario: buildScenario("حراسة القلعة — عهد الفرسان", "palace_hall", 16, "oud_melody", [
      who("knight_1", "knight", -5, 3, 45, { label: "الفارس الأول" }),
      who("knight_2", "knight", 5, 3, -45, { label: "الفارس الثاني" }),
      who("sultan_1", "sultan", 0, -3.6, 0, { label: "السلطان" }),
      who("guardian_1", "guardian", 0, 5.5, 180, { label: "الحارس" }),
      who("flag_1", "flag", -3.2, -3.5),
    ], [
      cam(0, "establishing", "sultan_1", 3.8), cap(0.2, "تأهب الحرس الملكي أمام القصر", 3),
      mv(0.6, "guardian_1", 0, 1.4, "walk", 3.4, "focused"),
      cam(4.0, "two_shot", "knight_1", 3.5), act(4.2, "knight_1", "salute", 2.2, "focused", "sultan_1"),
      act(4.2, "knight_2", "salute", 2.2, "focused", "sultan_1"),
      cam(7.8, "low_hero", "sultan_1", 4), act(8.0, "sultan_1", "point", 2.8, "focused", "guardian_1"),
      cap(8.2, "«أمر السلطان بحماية القوافل في كل طريق»", 3),
      cam(12.0, "orbit_dramatic", "sultan_1", 4),
    ], { timeOfDay: "night", weather: "clear", lightPreset: "sunset", lut: "warm" }),
  },
  {
    id: "airlift-rescue",
    studio: "battle",
    category: "military_history",
    blurb: "جسر جوي بطائرة شحن استراتيجية لإمداد القاعدة",
    scenario: buildScenario("الجسر الجوي — إمداد القاعدة", "airbase", 16, "heroic_brass", [
      who("cargo_1", "cargo_plane", -12, 0, 90, { label: "طائرة الشحن", y: 6.5 }),
      who("truck_1", "truck", 3, 4.2, -90, { label: "شاحنة الإمداد" }),
      who("pilot_1", "pilot", -2, 3.8, 90, { label: "الطيار مازن" }),
      who("worker_1", "worker", 1.2, 3.4, -75, { label: "فريق الإنزال" }),
    ], [
      cam(0, "establishing", "cargo_1", 4), cap(0.2, "وصول طائرة الإمداد الاستراتيجية", 3),
      drive(0.4, "cargo_1", -1, 0, 5.2, 0.3),
      cam(4.2, "dolly_track", "truck_1", 4), drive(5.4, "truck_1", -3.4, 2.2, 4.0),
      act(6.0, "worker_1", "wave", 3, "happy", "cargo_1"),
      cam(8.8, "two_shot", "pilot_1", 3.6), act(9.0, "pilot_1", "handshake", 2.4, "happy", "worker_1"),
      cam(12.6, "crane_rise", "cargo_1", 3.4),
    ], { timeOfDay: "day", weather: "clear", lightPreset: "daylight", lut: "filmic" }),
  },

  // ── 6 إضافية للوثائقية والتفسيرية (لتصبح 8 مع الـ 2 الأساسية) ──
  {
    id: "medical-breakthrough",
    studio: "documentary",
    category: "documentary",
    blurb: "شرح علمي عن الطب والمناعة مع الطبيبة هدى وشاشة بيانات",
    scenario: buildScenario("كيف يعمل جهاز المناعة؟", "tech_lab", 15, "emotional_piano", [
      who("doctor_1", "doctor", -2, 1.2, 65, { label: "الدكتورة هدى" }),
      who("layla_1", "layla", 2.4, 1.4, -65, { label: "ليلى" }),
      who("screen_1", "screen", 0, -2.5),
    ], [
      cam(0, "establishing", "doctor_1", 3.2), cap(0.3, "وثائقي علمي: خط الدفاع الأول في الجسم", 3),
      act(0.5, "doctor_1", "talk", 3, "focused", "screen_1"),
      cam(3.5, "close_up", "doctor_1", 3.8), act(3.6, "doctor_1", "point", 2.5, "focused", "screen_1"),
      cam(7.4, "two_shot", "doctor_1", 4), act(7.6, "layla_1", "talk", 3.2, "happy", "doctor_1"),
      cap(7.8, "الذاكرة الخلوية تتعرف على الأجسام الغريبة فورًا", 3.4),
      cam(11.6, "orbit_dramatic", "doctor_1", 3.4),
    ], { timeOfDay: "night", weather: "clear", lightPreset: "studio", lut: "documentary" }),
  },
  {
    id: "space-launch-brief",
    studio: "documentary",
    category: "documentary",
    blurb: "غرفة القيادة تشرح مسار المراقبة الفضائية والمدارات",
    scenario: buildScenario("تتبع الأقمار والمدارات", "command_room", 15, "tech_pulse", [
      who("zaid_1", "zaid", -2.5, 1.5, 45, { label: "المحلل زيد" }),
      who("robot_1", "robot", 2.4, 1.2, -45, { label: "الآلي R-7" }),
      who("screen_1", "screen", 0, -3.5),
    ], [
      cam(0, "establishing", "zaid_1", 3.4), cap(0.2, "مركز القيادة — تحليل البيانات اللحظية", 3),
      act(0.4, "zaid_1", "point", 2.4, "focused", "screen_1"),
      cam(3.6, "push_in", "zaid_1", 3.8), act(3.8, "zaid_1", "talk", 3.4, "focused"),
      cam(7.6, "close_up", "robot_1", 3.4), act(7.8, "robot_1", "think", 2.8),
      fx(9.0, "sparks", 0, 1.5),
      cam(11.2, "pull_back", "zaid_1", 3.8),
    ], { timeOfDay: "night", weather: "clear", lightPreset: "studio", lut: "cinematic" }),
  },
  {
    id: "supply-chain-map",
    studio: "geopolitical",
    category: "documentary",
    blurb: "تحليل جغرافي لخطوط التجارة البحرية والبرية على الخريطة",
    scenario: buildScenario("ممر التجارة العالمي — خريطة متحركة", "war_map", 16, "tech_pulse", [
      who("general_1", "general", -8, 3, 90, { label: "الخبير الاستراتيجي" }),
      who("warship_1", "warship", -4, -3.5, 90, { label: "أسطول التجارة" }),
      who("truck_1", "truck", -6, 3.5, 90, { label: "قافلة برية" }),
      who("cargo_1", "cargo_plane", -10, -1, 90, { label: "شحن جوي", y: 5.5 }),
      who("flag_1", "flag", 8, 0),
    ], [
      cam(0, "top_tactical", "warship_1", 4), cap(0.2, "١ — المسار البحري عبر المضيق الرئيسي", 3.2),
      drive(0.6, "warship_1", 6, -3.2, 5.5),
      cam(4.4, "birds_eye", "truck_1", 4.5), cap(4.6, "٢ — خطوط الإمداد البرية المتوازية", 3.2),
      drive(4.8, "truck_1", 6, 3.5, 5),
      cam(9.2, "crane_rise", "cargo_1", 4.2), drive(9.4, "cargo_1", 8, 0, 4.5, 5.5),
      cap(9.5, "٣ — الجسر الجوي السريع نحو المحطة النهائية", 3.5),
      cam(13.5, "top_tactical", "flag_1", 2.5),
    ], { timeOfDay: "night", weather: "clear", lightPreset: "studio", lut: "documentary" }),
  },
  {
    id: "clean-energy-lab",
    studio: "explainer",
    category: "documentary",
    blurb: "محاضرة تفسيرية عن الطاقة النظيفة والتقنية الصناعية",
    scenario: buildScenario("مستقبل الطاقة النظيفة", "industrial_zone", 15, "emotional_piano", [
      who("teacher_1", "teacher", -1.6, 2.2, 20, { label: "الأستاذ كريم" }),
      who("layla_1", "layla", 2.2, 2.0, -30, { label: "المهندسة ليلى" }),
      who("screen_1", "screen", 0, -1.8),
    ], [
      cam(0, "establishing", "teacher_1", 3.4), cap(0.2, "كيف ننتقل إلى طاقة نظيفة بالكامل؟", 3),
      act(0.5, "teacher_1", "talk", 3, "happy", "layla_1"),
      cam(3.8, "two_shot", "layla_1", 4), act(4.0, "layla_1", "point", 2.6, "focused", "screen_1"),
      cap(4.2, "التخزين الذكي يضاعف كفاءة الشبكات", 3.2),
      cam(8.2, "close_up", "teacher_1", 3.4), act(8.4, "teacher_1", "celebrate", 2.6, "happy"),
      cam(11.8, "orbit_dramatic", "screen_1", 3.2),
    ], { timeOfDay: "day", weather: "clear", lightPreset: "daylight", lut: "warm" }),
  },
  {
    id: "geopolitical-strait",
    studio: "geopolitical",
    category: "documentary",
    blurb: "تقرير جيوسياسي عن أمن المضايق والطيران في غرفة العمليات",
    scenario: buildScenario("أمن الممرات الدولية — تحليل استراتيجي", "command_room", 16, "epic_tension", [
      who("general_1", "general", -3, 1.5, 45, { label: "الجنرال" }),
      who("exec_1", "businessman", 3, 1.5, -45, { label: "المبعوث" }),
      who("dania_1", "dania", 0, 3.8, 180, { label: "دانيا" }),
    ], [
      cam(0, "establishing", "dania_1", 3.5), cap(0.2, "تقرير خاص: موازين القوى في المضيق الاستراتيجي", 3.4),
      act(0.4, "general_1", "point", 3, "focused"),
      cam(3.8, "over_shoulder", "general_1", 4), act(4.0, "general_1", "talk", 3.4, "focused", "exec_1"),
      cam(8.0, "two_shot", "exec_1", 4), act(8.2, "exec_1", "talk", 3.4, "focused", "general_1"),
      cap(8.4, "التوازنات الدبلوماسية تمنع التصعيد البحري", 3.4),
      cam(12.2, "pull_back", "dania_1", 3.8),
    ], { timeOfDay: "night", weather: "clear", lightPreset: "studio", lut: "documentary" }),
  },
  {
    id: "urban-architecture",
    studio: "documentary",
    category: "documentary",
    blurb: "وثائقي عن العمارة التاريخية والحجر القديم",
    scenario: buildScenario("العمارة الحجرية — تاريخ المكان", "aleppo_street", 15, "oud_melody", [
      who("scholar_1", "scholar", -3, 2, 65, { label: "المؤرخ" }),
      who("merchant_1", "merchant", 3, 2.2, -70, { label: "التاجر" }),
      who("stall_1", "market_stall", 4.5, -2.5),
    ], [
      cam(0, "establishing", "scholar_1", 4), mv(0.5, "scholar_1", -0.2, 1, "walk", 3.5),
      cap(0.4, "الأقواس الحجرية التي صمدت قرونًا", 3.4),
      cam(4.2, "close_up", "scholar_1", 3.6), act(4.4, "scholar_1", "talk", 3.2, "focused"),
      cam(8.0, "two_shot", "scholar_1", 3.8), act(8.2, "merchant_1", "handshake", 2.4, "happy", "scholar_1"),
      cam(11.8, "crane_rise", "scholar_1", 3.2),
    ], { timeOfDay: "sunset", weather: "clear", lightPreset: "sunset", lut: "warm" }),
  },

  // ── 4 سيناريوهات إبداعية وتجارية ──
  {
    id: "future-bot-showcase",
    studio: "creator",
    category: "creative",
    blurb: "عرض تقني إعلاني للآلي R-7 بإضاءة استوديو وبريق حديث",
    scenario: buildScenario("إطلاق الجيل الجديد R-7", "tech_lab", 14, "tech_pulse", [
      who("robot_1", "robot", 0, 1, 0, { label: "الآلي R-7" }),
      who("layla_1", "layla", -3.2, 1.8, 60, { label: "ليلى" }),
      who("screen_1", "screen", 0, -2.4),
    ], [
      cam(0, "low_hero", "robot_1", 3.4), cap(0.2, "قدّم منتجك أو شخصيتك بأسلوب استعراضي", 3),
      act(0.4, "robot_1", "salute", 2.4, "happy"), fx(1.2, "sparks", 0, 1),
      cam(3.6, "orbit_dramatic", "robot_1", 4), act(3.8, "robot_1", "celebrate", 2.8, "happy"),
      cam(7.8, "two_shot", "layla_1", 3.4), act(8.0, "layla_1", "clap", 2.8, "happy", "robot_1"),
      cam(11.2, "pull_back", "robot_1", 2.8),
    ], { timeOfDay: "night", weather: "clear", lightPreset: "dramatic", lut: "cinematic" }),
  },
  {
    id: "luxury-sedan-reveal",
    studio: "creator",
    category: "creative",
    blurb: "إعلان حركة سيارة في ساحة المدينة ليلاً بانعكاس سينمائي",
    scenario: buildScenario("عرض الحركة السريع — إعلان", "city_plaza", 14, "heroic_brass", [
      who("sedan_1", "sedan", -9, 1, 90, { label: "السيارة" }),
      who("moto_1", "motorcycle", -11, -1.5, 90, { label: "الدراجة" }),
      who("lamp_1", "street_lamp", 0, -3.5),
    ], [
      cam(0, "ground_level", "sedan_1", 3.8), drive(0.3, "sedan_1", 4, 1, 4.5),
      drive(0.5, "moto_1", 3, -1.5, 4.2), cap(0.4, "لقطة إعلانية احترافية", 3),
      cam(4.4, "dolly_track", "sedan_1", 4.5), fx(5.2, "sparks", 2, 0),
      cam(9.2, "orbit_dramatic", "sedan_1", 4.8),
    ], { timeOfDay: "night", weather: "clear", lightPreset: "night", lut: "high_contrast" }),
  },
  {
    id: "airport-departure",
    studio: "storyboard",
    category: "creative",
    blurb: "رحلة سفر ومغادرة في المطار الدولي عند الغروب",
    scenario: buildScenario("رحلة المغادرة — المطار الدولي", "airport_terminal", 15, "emotional_piano", [
      who("zaid_1", "zaid", -6, 2.5, 85, { label: "زيد" }),
      who("dania_1", "dania", 2, 2.2, -90, { label: "دانيا" }),
      who("cargo_1", "cargo_plane", -2, -5.5, 90, { label: "الطائرة", y: 0.2 }),
    ], [
      cam(0, "establishing", "cargo_1", 3.5), mv(0.5, "zaid_1", -0.8, 2.2, "walk", 3.5, "happy"),
      cap(0.4, "بوابة المغادرة — لقاء أخير قبل الإقلاع", 3),
      cam(3.8, "two_shot", "zaid_1", 4), act(4.2, "dania_1", "wave", 2.8, "happy", "zaid_1"),
      act(4.6, "zaid_1", "handshake", 2.4, "happy", "dania_1"),
      cam(8.2, "crane_rise", "cargo_1", 6.8), drive(8.6, "cargo_1", 12, -5.5, 5.5, 7),
    ], { timeOfDay: "sunset", weather: "clear", lightPreset: "sunset", lut: "warm" }),
  },
  {
    id: "desert-horizon",
    studio: "creator",
    category: "creative",
    blurb: "لوحة بصرية شاعرية في الصحراء عند الغروب",
    scenario: buildScenario("أفق الصحراء — لوحة سينمائية", "desert_front", 15, "desert_wind", [
      who("sage_1", "sage", -4, 1, 90, { label: "الحكيم" }),
      who("caravan_1", "caravan", 4, 2, -90, { label: "الرحالة" }),
      who("palm_1", "palm_tree", 0, -4),
      who("campfire_1", "campfire", 0, 1.5),
    ], [
      cam(0, "establishing", "sage_1", 4), mv(0.5, "sage_1", -1.2, 1.2, "walk", 4),
      mv(0.6, "caravan_1", 1.2, 1.2, "walk", 4),
      cam(4.4, "two_shot", "sage_1", 4.5), act(4.6, "sage_1", "talk", 4, "neutral", "caravan_1"),
      cap(4.8, "«الهدوء يبدأ حين تصغي للأفق»", 3.5),
      cam(9.2, "pull_back", "campfire_1", 5.8), act(9.5, "caravan_1", "bow", 2.5, "happy", "sage_1"),
    ], { timeOfDay: "sunset", weather: "clear", lightPreset: "sunset", lut: "filmic" }),
  },
];
