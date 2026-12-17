import {
  ANIMATIONS,
  CAMERA_MODES,
  CHARACTERS,
  EMOTIONS,
  ENVIRONMENTS,
  MATERIALS,
  MUSIC_TRACKS,
  PROPS,
  TIMES_OF_DAY,
  VEHICLES,
  VFX_EFFECTS,
  WEATHERS,
  type AnimClipId,
  type CameraModeId,
  type CharacterAssetId,
  type EmotionId,
  type EnvironmentId,
  type MaterialPresetId,
  type MusicTrackId,
  type PropAssetId,
  type TimeOfDayId,
  type VehicleAssetId,
  type VfxEffectId,
  type WeaponId,
  type WeatherId,
} from "./catalog";

export type EasingType = "linear" | "easeIn" | "easeOut" | "easeInOut" | "spring";
export type ShotTransitionType = "cut" | "fade" | "dissolve" | "slide";
export type LightType = "ambient" | "directional" | "point" | "spot" | "area";
export type LightingPresetId = "custom" | "daylight" | "sunset" | "night" | "studio" | "dramatic" | "backlight" | "rainy";
export type LutPresetId = "none" | "cinematic" | "filmic" | "warm" | "cold" | "documentary" | "night" | "high_contrast" | "desaturated";
export type ToneMappingType = "aces" | "reinhard" | "cineon" | "linear";
export type BlendModeType = "normal" | "multiply" | "screen" | "overlay" | "add";
export type LayerKind = "3d_scene" | "characters" | "props" | "lighting" | "vfx" | "backdrop" | "titles" | "adjustment" | "post";
export type AudioBusId = "music" | "sfx" | "ambience" | "voiceover";

export interface BonePoseOverride {
  headYaw?: number;
  headPitch?: number;
  torsoLean?: number;
  armRaise?: number;
}

export interface CastMember {
  id: string;
  asset: CharacterAssetId | VehicleAssetId | PropAssetId;
  kind: "character" | "vehicle" | "prop";
  label?: string;
  x: number;
  y?: number;
  z: number;
  facing?: number; // degrees
  scale?: number;
  material?: MaterialPresetId;
  emotion?: EmotionId;
  bones?: BonePoseOverride;
  locked?: boolean;
  visible?: boolean;
}

export interface LightSpec {
  id: string;
  name: string;
  type: LightType;
  enabled: boolean;
  color: string;
  temperature: number; // Kelvin 2000..10000
  intensity: number;
  x: number;
  y: number;
  z: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  distance: number;
  angle: number; // degrees
  penumbra: number;
  castShadow: boolean;
}

export interface ShadowSettings {
  enabled: boolean;
  softShadows: boolean;
  resolution: 512 | 1024 | 2048;
  bias: number;
  intensity: number;
}

export interface ShotLightingConfig {
  preset: LightingPresetId;
  lights: LightSpec[];
  shadows: ShadowSettings;
}

export interface ColorWheelValues {
  r: number; // -1..1
  g: number; // -1..1
  b: number; // -1..1
}

export interface ColorGradeSettings {
  lut: LutPresetId;
  exposure: number;    // -2..2
  contrast: number;    // -1..1
  highlights: number;  // -1..1
  shadows: number;     // -1..1
  whites: number;      // -1..1
  blacks: number;      // -1..1
  saturation: number;  // 0..2
  temperature: number; // -1..1
  tint: number;        // -1..1
  vibrance: number;    // -1..1
  gamma: number;       // 0.5..2
  hue: number;         // -180..180
  lift: ColorWheelValues;
  gammaWheel: ColorWheelValues;
  gain: ColorWheelValues;
  curveMid: number;    // -0.5..0.5 S-curve strength
}

export interface PostProcessSettings {
  bloom: boolean;
  bloomStrength: number;
  bloomRadius: number;
  bloomThreshold: number;
  vignette: boolean;
  vignetteStrength: number;
  dof: boolean;
  dofFocus: number;
  dofAperture: number;
  motionBlur: boolean;
  motionBlurAmount: number;
  ssao: boolean;
  ssaoIntensity: number;
  grain: boolean;
  grainAmount: number;
  chromaticAberration: boolean;
  chromaticAmount: number;
  sharpen: boolean;
  sharpenAmount: number;
  toneMapping: ToneMappingType;
  fogEnabled: boolean;
  fogDensity: number;
  fogColor: string;
  colorCorrection: boolean;
}

export interface LayerSpec {
  id: string;
  name: string;
  kind: LayerKind;
  visible: boolean;
  locked: boolean;
  opacity: number; // 0..1
  blendMode: BlendModeType;
  group?: string;
  order: number;
  transform: { x: number; y: number; scale: number; rotation: number };
  crop: { top: number; right: number; bottom: number; left: number }; // 0..0.45
  maskShape: "none" | "cinema_235" | "circle" | "vignette_frame";
  backdropColorA?: string;
  backdropColorB?: string;
  backdropImageUrl?: string;
  titleText?: string;
  titleSub?: string;
  titleColor?: string;
}

export interface ShotCameraSettings {
  mode: CameraModeId;
  target?: string;
  focalLength: number; // 18..135 mm
  fov?: number;
  shake: number; // 0..1
}

export interface ShotDefinition {
  id: string;
  title: string;
  start: number;
  duration: number;
  transition: ShotTransitionType;
  transitionDur: number;
  camera: ShotCameraSettings;
  lighting: ShotLightingConfig;
  colorGrading: ColorGradeSettings;
  postProcessing: PostProcessSettings;
  layers: LayerSpec[];
}

export interface CameraKeyframe {
  id: string;
  t: number;
  x: number;
  y: number;
  z: number;
  lookX: number;
  lookY: number;
  lookZ: number;
  focalLength: number;
  easing: EasingType;
}

export interface AudioClipSpec {
  id: string;
  name: string;
  bus: AudioBusId;
  t: number;
  dur: number;
  volume: number;
  fadeIn: number;
  fadeOut: number;
  muted: boolean;
  solo?: boolean;
  storageKey?: string;
  builtinTrack?: MusicTrackId;
}

export type MotionEvent =
  | {
      id?: string;
      t: number;
      type: "move";
      actor: string;
      toX: number;
      toZ: number;
      speed?: "walk" | "run" | "sneak" | "crawl";
      dur: number;
      emotion?: EmotionId;
      easing?: EasingType;
    }
  | {
      id?: string;
      t: number;
      type: "action";
      actor: string;
      anim: AnimClipId;
      dur: number;
      emotion?: EmotionId;
      lookAt?: string;
      easing?: EasingType;
    }
  | {
      id?: string;
      t: number;
      type: "vehicle_move";
      actor: string;
      toX: number;
      toY?: number;
      toZ: number;
      dur: number;
      easing?: EasingType;
    }
  | {
      id?: string;
      t: number;
      type: "fire";
      actor: string;
      weapon?: WeaponId;
      targetX: number;
      targetZ: number;
      dur?: number;
    }
  | {
      id?: string;
      t: number;
      type: "vfx";
      effect: VfxEffectId;
      x: number;
      z: number;
      scale?: number;
      dur?: number;
      intensity?: number;
    }
  | {
      id?: string;
      t: number;
      type: "camera";
      mode: CameraModeId;
      target?: string;
      dur: number;
      focalLength?: number;
      easing?: EasingType;
    }
  | {
      id?: string;
      t: number;
      type: "music";
      track: MusicTrackId;
      volume?: number;
      fade?: number;
    }
  | {
      id?: string;
      t: number;
      type: "caption";
      text: string;
      dur: number;
      x?: number;
      y?: number;
    };

export interface ProjectSettings {
  fps: 24 | 30 | 60;
  aspect: "16:9" | "9:16" | "1:1";
  quality: "preview" | "final";
  loopEnabled: boolean;
  loopStart: number;
  loopEnd: number;
  showGrid: boolean;
  showGizmos: boolean;
}

export interface MotionScenario {
  format: "rakan.motion";
  version: 4 | 5;
  title: string;
  environment: EnvironmentId;
  timeOfDay?: TimeOfDayId;
  weather?: WeatherId;
  duration: number;
  music: {
    track: MusicTrackId;
    volume: number;
    fadeIn: number;
    fadeOut: number;
  };
  cast: CastMember[];
  events: MotionEvent[];
  shots?: ShotDefinition[];
  cameraKeys?: CameraKeyframe[];
  audioClips?: AudioClipSpec[];
  settings?: ProjectSettings;
}

/* ───────────── Default Factory Helpers ───────────── */

export function defaultColorGrade(lut: LutPresetId = "none"): ColorGradeSettings {
  return {
    lut,
    exposure: 0,
    contrast: 0.05,
    highlights: 0,
    shadows: 0,
    whites: 0,
    blacks: 0,
    saturation: 1,
    temperature: 0,
    tint: 0,
    vibrance: 0.05,
    gamma: 1,
    hue: 0,
    lift: { r: 0, g: 0, b: 0 },
    gammaWheel: { r: 0, g: 0, b: 0 },
    gain: { r: 0, g: 0, b: 0 },
    curveMid: 0.05,
  };
}

export function defaultPostProcess(): PostProcessSettings {
  return {
    bloom: true,
    bloomStrength: 0.28,
    bloomRadius: 0.55,
    bloomThreshold: 0.92,
    vignette: true,
    vignetteStrength: 0.24,
    dof: false,
    dofFocus: 9,
    dofAperture: 0.00018,
    motionBlur: false,
    motionBlurAmount: 0.25,
    ssao: false,
    ssaoIntensity: 0.4,
    grain: false,
    grainAmount: 0.05,
    chromaticAberration: false,
    chromaticAmount: 0.002,
    sharpen: false,
    sharpenAmount: 0.2,
    toneMapping: "aces",
    fogEnabled: true,
    fogDensity: 0.012,
    fogColor: "#1b2430",
    colorCorrection: true,
  };
}

export function defaultLightsPreset(preset: LightingPresetId = "studio"): ShotLightingConfig {
  const baseShadows: ShadowSettings = {
    enabled: true,
    softShadows: true,
    resolution: 1024,
    bias: -0.0008,
    intensity: 0.85,
  };
  if (preset === "sunset") {
    return {
      preset,
      shadows: baseShadows,
      lights: [
        { id: "l_amb", name: "إضاءة محيطة", type: "ambient", enabled: true, color: "#705046", temperature: 4500, intensity: 0.5, x: 0, y: 6, z: 0, targetX: 0, targetY: 0, targetZ: 0, distance: 40, angle: 45, penumbra: 0.5, castShadow: false },
        { id: "l_key", name: "شمس الغروب", type: "directional", enabled: true, color: "#ffaa5c", temperature: 3200, intensity: 2.3, x: 11, y: 7, z: 8, targetX: 0, targetY: 0, targetZ: 0, distance: 45, angle: 45, penumbra: 0.5, castShadow: true },
        { id: "l_rim", name: "حافة باردة", type: "directional", enabled: true, color: "#688cd0", temperature: 7600, intensity: 0.75, x: -10, y: 8, z: -9, targetX: 0, targetY: 0, targetZ: 0, distance: 40, angle: 45, penumbra: 0.5, castShadow: false },
      ],
    };
  }
  if (preset === "night") {
    return {
      preset,
      shadows: baseShadows,
      lights: [
        { id: "l_amb", name: "إضاءة ليلية", type: "ambient", enabled: true, color: "#1d2b40", temperature: 7800, intensity: 0.45, x: 0, y: 6, z: 0, targetX: 0, targetY: 0, targetZ: 0, distance: 40, angle: 45, penumbra: 0.5, castShadow: false },
        { id: "l_key", name: "ضوء القمر", type: "directional", enabled: true, color: "#90b4ff", temperature: 7200, intensity: 1.4, x: -8, y: 14, z: 6, targetX: 0, targetY: 0, targetZ: 0, distance: 45, angle: 45, penumbra: 0.5, castShadow: true },
        { id: "l_fill", name: "نقطة دافئة", type: "point", enabled: true, color: "#ffb46a", temperature: 3000, intensity: 14, x: 2, y: 4.5, z: 3, targetX: 0, targetY: 0, targetZ: 0, distance: 16, angle: 45, penumbra: 0.5, castShadow: false },
      ],
    };
  }
  if (preset === "dramatic") {
    return {
      preset,
      shadows: { ...baseShadows, resolution: 2048 },
      lights: [
        { id: "l_amb", name: "أساس داكن", type: "ambient", enabled: true, color: "#181a24", temperature: 5800, intensity: 0.28, x: 0, y: 6, z: 0, targetX: 0, targetY: 0, targetZ: 0, distance: 40, angle: 45, penumbra: 0.5, castShadow: false },
        { id: "l_spot", name: "كاشف رئيسي", type: "spot", enabled: true, color: "#ffcf8e", temperature: 3800, intensity: 85, x: 5, y: 9, z: 6, targetX: 0, targetY: 1, targetZ: 0, distance: 26, angle: 34, penumbra: 0.48, castShadow: true },
        { id: "l_rim", name: "ضوء خلفي أزرق", type: "spot", enabled: true, color: "#4da2ff", temperature: 8200, intensity: 48, x: -6, y: 7, z: -7, targetX: 0, targetY: 1, targetZ: 0, distance: 24, angle: 38, penumbra: 0.55, castShadow: false },
      ],
    };
  }
  if (preset === "backlight") {
    return {
      preset,
      shadows: baseShadows,
      lights: [
        { id: "l_amb", name: "محيط ناعم", type: "ambient", enabled: true, color: "#28303c", temperature: 5600, intensity: 0.35, x: 0, y: 6, z: 0, targetX: 0, targetY: 0, targetZ: 0, distance: 40, angle: 45, penumbra: 0.5, castShadow: false },
        { id: "l_back", name: "إضاءة خلفية قوية", type: "spot", enabled: true, color: "#ffe1ad", temperature: 4200, intensity: 95, x: 0, y: 8, z: -9, targetX: 0, targetY: 1, targetZ: 0, distance: 28, angle: 42, penumbra: 0.55, castShadow: true },
        { id: "l_fill", name: "تعبئة أمامية", type: "point", enabled: true, color: "#90b0d8", temperature: 6500, intensity: 8, x: 0, y: 3.5, z: 6, targetX: 0, targetY: 1, targetZ: 0, distance: 18, angle: 45, penumbra: 0.5, castShadow: false },
      ],
    };
  }
  if (preset === "rainy") {
    return {
      preset,
      shadows: baseShadows,
      lights: [
        { id: "l_amb", name: "سماء غائمة", type: "ambient", enabled: true, color: "#3d5066", temperature: 7600, intensity: 0.65, x: 0, y: 6, z: 0, targetX: 0, targetY: 0, targetZ: 0, distance: 40, angle: 45, penumbra: 0.5, castShadow: false },
        { id: "l_key", name: "ضوء منتشر", type: "directional", enabled: true, color: "#b0c8df", temperature: 7400, intensity: 1.4, x: -4, y: 12, z: 7, targetX: 0, targetY: 0, targetZ: 0, distance: 45, angle: 45, penumbra: 0.5, castShadow: true },
        { id: "l_neon", name: "انعكاس دافئ", type: "point", enabled: true, color: "#ff9a52", temperature: 2800, intensity: 18, x: 4, y: 4, z: -2, targetX: 0, targetY: 0, targetZ: 0, distance: 18, angle: 45, penumbra: 0.5, castShadow: false },
      ],
    };
  }
  if (preset === "daylight") {
    return {
      preset,
      shadows: baseShadows,
      lights: [
        { id: "l_amb", name: "سماء النهار", type: "ambient", enabled: true, color: "#adc9e6", temperature: 6200, intensity: 0.62, x: 0, y: 8, z: 0, targetX: 0, targetY: 0, targetZ: 0, distance: 45, angle: 45, penumbra: 0.5, castShadow: false },
        { id: "l_sun", name: "الشمس الرئيسية", type: "directional", enabled: true, color: "#fff6e5", temperature: 5600, intensity: 2.4, x: 8, y: 16, z: 7, targetX: 0, targetY: 0, targetZ: 0, distance: 50, angle: 45, penumbra: 0.5, castShadow: true },
        { id: "l_fill", name: "تعبئة جانبية", type: "directional", enabled: true, color: "#ffd8a8", temperature: 4800, intensity: 0.55, x: -8, y: 6, z: 6, targetX: 0, targetY: 0, targetZ: 0, distance: 40, angle: 45, penumbra: 0.5, castShadow: false },
      ],
    };
  }
  return {
    preset: "studio",
    shadows: baseShadows,
    lights: [
      { id: "l_amb", name: "محيط الاستوديو", type: "ambient", enabled: true, color: "#323846", temperature: 5500, intensity: 0.45, x: 0, y: 6, z: 0, targetX: 0, targetY: 0, targetZ: 0, distance: 40, angle: 45, penumbra: 0.5, castShadow: false },
      { id: "l_key", name: "المفتاح (Key)", type: "directional", enabled: true, color: "#fff0d6", temperature: 4800, intensity: 2.0, x: 8, y: 12, z: 8, targetX: 0, targetY: 0, targetZ: 0, distance: 45, angle: 45, penumbra: 0.5, castShadow: true },
      { id: "l_fill", name: "التعبئة (Fill)", type: "point", enabled: true, color: "#8ab8e8", temperature: 6800, intensity: 14, x: -7, y: 5, z: 6, targetX: 0, targetY: 0, targetZ: 0, distance: 22, angle: 45, penumbra: 0.5, castShadow: false },
      { id: "l_rim", name: "الحافة (Rim)", type: "spot", enabled: true, color: "#ffbd78", temperature: 3600, intensity: 36, x: 0, y: 8, z: -9, targetX: 0, targetY: 1, targetZ: 0, distance: 24, angle: 40, penumbra: 0.6, castShadow: false },
    ],
  };
}

export function defaultLayers(): LayerSpec[] {
  const baseT = { x: 0, y: 0, scale: 1, rotation: 0 };
  const noCrop = { top: 0, right: 0, bottom: 0, left: 0 };
  return [
    { id: "lyr_titles", name: "طبقة النصوص والعناوين", kind: "titles", visible: true, locked: false, opacity: 1, blendMode: "normal", order: 6, transform: { ...baseT }, crop: { ...noCrop }, maskShape: "none", titleColor: "#f3efe8" },
    { id: "lyr_post", name: "المؤثرات اللاحقة (Post)", kind: "post", visible: true, locked: false, opacity: 1, blendMode: "normal", order: 5, transform: { ...baseT }, crop: { ...noCrop }, maskShape: "none" },
    { id: "lyr_adj", name: "طبقة معالجة الألوان", kind: "adjustment", visible: true, locked: false, opacity: 1, blendMode: "normal", order: 4, transform: { ...baseT }, crop: { ...noCrop }, maskShape: "none" },
    { id: "lyr_vfx", name: "طبقة المؤثرات البصرية (VFX)", kind: "vfx", visible: true, locked: false, opacity: 1, blendMode: "normal", order: 3, transform: { ...baseT }, crop: { ...noCrop }, maskShape: "none" },
    { id: "lyr_chars", name: "طبقة الشخصيات والآليات", kind: "characters", visible: true, locked: false, opacity: 1, blendMode: "normal", order: 2, transform: { ...baseT }, crop: { ...noCrop }, maskShape: "none" },
    { id: "lyr_props", name: "طبقة الأجسام والديكور", kind: "props", visible: true, locked: false, opacity: 1, blendMode: "normal", order: 1, transform: { ...baseT }, crop: { ...noCrop }, maskShape: "none" },
    { id: "lyr_backdrop", name: "الخلفية والإطار السينمائي", kind: "backdrop", visible: false, locked: false, opacity: 0.45, blendMode: "normal", order: 0, transform: { ...baseT }, crop: { ...noCrop }, maskShape: "none", backdropColorA: "#141a24", backdropColorB: "#07090d" },
  ];
}

export function createDefaultShot(index: number, start: number, duration: number, camMode: CameraModeId = "establishing", target?: string): ShotDefinition {
  return {
    id: `shot_${index + 1}`,
    title: `اللقطة ${index + 1}`,
    start,
    duration,
    transition: "cut",
    transitionDur: 0.4,
    camera: { mode: camMode, target, focalLength: 38, shake: 0 },
    lighting: defaultLightsPreset("studio"),
    colorGrading: defaultColorGrade("none"),
    postProcessing: defaultPostProcess(),
    layers: defaultLayers(),
  };
}

export function defaultProjectSettings(duration = 16): ProjectSettings {
  return {
    fps: 30,
    aspect: "16:9",
    quality: "preview",
    loopEnabled: false,
    loopStart: 0,
    loopEnd: duration,
    showGrid: false,
    showGizmos: true,
  };
}

export function deriveShotsFromScenario(s: MotionScenario): ShotDefinition[] {
  if (Array.isArray(s.shots) && s.shots.length > 0) {
    return s.shots.map((sh) => ({
      ...sh,
      lighting: sh.lighting ?? defaultLightsPreset("studio"),
      colorGrading: sh.colorGrading ?? defaultColorGrade("none"),
      postProcessing: sh.postProcessing ?? defaultPostProcess(),
      layers: Array.isArray(sh.layers) && sh.layers.length > 0 ? sh.layers : defaultLayers(),
    }));
  }
  const camEvs = s.events.filter((e): e is Extract<MotionEvent, { type: "camera" }> => e.type === "camera");
  if (camEvs.length === 0) {
    return [createDefaultShot(0, 0, s.duration, "establishing", s.cast[0]?.id)];
  }
  return camEvs.map((ev, idx) => {
    const nextT = camEvs[idx + 1]?.t ?? s.duration;
    const dur = Math.max(1.5, Number((nextT - ev.t).toFixed(2)));
    return createDefaultShot(idx, ev.t, dur, ev.mode, ev.target ?? s.cast[0]?.id);
  });
}

export function normalizeToStudioProject(s: MotionScenario): MotionScenario {
  return {
    ...s,
    version: 5,
    shots: deriveShotsFromScenario(s),
    cameraKeys: Array.isArray(s.cameraKeys) ? s.cameraKeys : [],
    audioClips: Array.isArray(s.audioClips) ? s.audioClips : [],
    settings: { ...defaultProjectSettings(s.duration), ...(s.settings ?? {}) },
  };
}

export function inferAssetKind(asset: string): "character" | "vehicle" | "prop" | null {
  if (Object.hasOwn(CHARACTERS, asset)) return "character";
  if (Object.hasOwn(VEHICLES, asset)) return "vehicle";
  if (Object.hasOwn(PROPS, asset)) return "prop";
  return null;
}

const WEAPONS = new Set<string>(["rifle", "cannon", "missile", "rocket_salvo", "autocannon"]);

export function validateMotionScenario(
  raw: string,
): { ok: true; scenario: MotionScenario } | { ok: false; error: string } {
  try {
    if (raw.length > 900000) {
      return { ok: false, error: "حجم ملف السيناريو يتجاوز 900 كيلوبايت." };
    }
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object") {
      return { ok: false, error: "الملف ليس كائن JSON صالحًا." };
    }
    if (parsed.format !== "rakan.motion" || (parsed.version !== 4 && parsed.version !== 5)) {
      return {
        ok: false,
        error: 'يجب أن يحتوي الملف على "format": "rakan.motion" و "version": 4 أو 5.',
      };
    }
    const title = typeof parsed.title === "string" ? parsed.title.trim() : "";
    if (!title || title.length > 140) {
      return { ok: false, error: "أدخل عنوانًا للمشهد بين حرف و140 حرفًا." };
    }
    const env = String(parsed.environment ?? "");
    if (!Object.hasOwn(ENVIRONMENTS, env)) {
      return {
        ok: false,
        error: `البيئة "${env}" غير موجودة. المتاح: ${Object.keys(ENVIRONMENTS).join("، ")}`,
      };
    }
    const duration = Number(parsed.duration);
    if (!Number.isFinite(duration) || duration < 2 || duration > 300) {
      return { ok: false, error: "المدة duration يجب أن تكون بين 2 و300 ثانية." };
    }

    const musicRaw = (parsed.music ?? {}) as Record<string, unknown>;
    const track = String(musicRaw.track ?? "epic_tension");
    if (!Object.hasOwn(MUSIC_TRACKS, track)) {
      return { ok: false, error: `المسار الموسيقي "${track}" غير معرّف.` };
    }
    const musicVol = Number(musicRaw.volume ?? 0.45);
    const fadeIn = Number(musicRaw.fadeIn ?? 1.2);
    const fadeOut = Number(musicRaw.fadeOut ?? 1.5);

    if (!Array.isArray(parsed.cast) || parsed.cast.length === 0 || parsed.cast.length > 32) {
      return {
        ok: false,
        error: "يجب أن يحتوي cast على شخصية أو آلية واحدة على الأقل (حتى 32).",
      };
    }
    const castIds = new Set<string>();
    const cast: CastMember[] = [];
    for (let i = 0; i < parsed.cast.length; i++) {
      const row = parsed.cast[i] as Record<string, unknown>;
      const id = String(row?.id ?? "").trim();
      const asset = String(row?.asset ?? "").trim();
      const kind = inferAssetKind(asset);
      if (!id || castIds.has(id)) {
        return { ok: false, error: `عنصر الطاقم رقم ${i + 1}: معرّف مفقود أو مكرر.` };
      }
      if (!kind) {
        return { ok: false, error: `الأصل "${asset}" غير موجود في المكتبة.` };
      }
      const x = Number(row.x ?? 0);
      const z = Number(row.z ?? 0);
      const y = row.y !== undefined ? Number(row.y) : undefined;
      const facing = row.facing !== undefined ? Number(row.facing) : 0;
      const emotion = row.emotion ? String(row.emotion) : undefined;
      const mat = row.material ? String(row.material) : undefined;
      if (!Number.isFinite(x) || !Number.isFinite(z) || Math.abs(x) > 25 || Math.abs(z) > 25) {
        return { ok: false, error: `إحداثيات "${id}" خارج حدود الخشبة (-25 إلى 25).` };
      }
      if (emotion && !Object.hasOwn(EMOTIONS, emotion)) {
        return { ok: false, error: `الشعور "${emotion}" غير معرّف.` };
      }
      castIds.add(id);
      cast.push({
        id,
        asset: asset as CastMember["asset"],
        kind,
        label: typeof row.label === "string" ? row.label.slice(0, 40) : undefined,
        x,
        y: y !== undefined && Number.isFinite(y) ? y : undefined,
        z,
        facing: Number.isFinite(facing) ? facing : 0,
        scale: row.scale !== undefined && Number.isFinite(Number(row.scale)) ? Number(row.scale) : undefined,
        material: mat && Object.hasOwn(MATERIALS, mat) ? (mat as MaterialPresetId) : undefined,
        emotion: emotion as EmotionId | undefined,
        bones: typeof row.bones === "object" && row.bones ? (row.bones as BonePoseOverride) : undefined,
      });
    }

    if (!Array.isArray(parsed.events) || parsed.events.length > 500) {
      return { ok: false, error: "مصفوفة events غير صالحة أو تتجاوز 500 حدث." };
    }
    const events: MotionEvent[] = [];
    for (let i = 0; i < parsed.events.length; i++) {
      const ev = parsed.events[i] as Record<string, unknown>;
      const at = `الحدث #${i + 1}`;
      const t = Number(ev?.t);
      if (!Number.isFinite(t) || t < 0 || t > duration) {
        return { ok: false, error: `${at}: التوقيت t يجب أن يكون بين 0 و${duration}.` };
      }
      const type = String(ev.type ?? "");
      const id = typeof ev.id === "string" ? ev.id : `ev_${i}_${t}`;
      const easing = typeof ev.easing === "string" ? (ev.easing as EasingType) : undefined;

      if (type === "move") {
        const actor = String(ev.actor ?? "");
        if (!castIds.has(actor)) return { ok: false, error: `${at}: الممثل "${actor}" غير موجود في cast.` };
        const toX = Number(ev.toX);
        const toZ = Number(ev.toZ);
        const dur = Number(ev.dur ?? 2.5);
        const speed = String(ev.speed ?? "walk");
        if (!Number.isFinite(toX) || !Number.isFinite(toZ) || !Number.isFinite(dur) || dur <= 0) {
          return { ok: false, error: `${at}: بيانات حركة غير صالحة.` };
        }
        if (!["walk", "run", "sneak", "crawl"].includes(speed)) {
          return { ok: false, error: `${at}: السرعة يجب أن تكون walk أو run أو sneak أو crawl.` };
        }
        events.push({
          id, t, type: "move", actor, toX, toZ,
          speed: speed as "walk" | "run" | "sneak" | "crawl", dur,
          emotion: ev.emotion && Object.hasOwn(EMOTIONS, String(ev.emotion)) ? (String(ev.emotion) as EmotionId) : undefined,
          ...(easing ? { easing } : {}),
        });
      } else if (type === "action") {
        const actor = String(ev.actor ?? "");
        const anim = String(ev.anim ?? "idle");
        const dur = Number(ev.dur ?? 1.8);
        if (!castIds.has(actor)) return { ok: false, error: `${at}: الممثل "${actor}" غير موجود.` };
        if (!Object.hasOwn(ANIMATIONS, anim)) return { ok: false, error: `${at}: الحركة "${anim}" غير موجودة.` };
        events.push({
          id, t, type: "action", actor, anim: anim as AnimClipId,
          dur: Number.isFinite(dur) && dur > 0 ? dur : 1.8,
          emotion: ev.emotion && Object.hasOwn(EMOTIONS, String(ev.emotion)) ? (String(ev.emotion) as EmotionId) : undefined,
          lookAt: typeof ev.lookAt === "string" && castIds.has(ev.lookAt) ? ev.lookAt : undefined,
          ...(easing ? { easing } : {}),
        });
      } else if (type === "vehicle_move") {
        const actor = String(ev.actor ?? "");
        if (!castIds.has(actor)) return { ok: false, error: `${at}: الآلية "${actor}" غير موجودة.` };
        const toX = Number(ev.toX);
        const toZ = Number(ev.toZ);
        const toY = ev.toY !== undefined ? Number(ev.toY) : undefined;
        const dur = Number(ev.dur ?? 3);
        if (!Number.isFinite(toX) || !Number.isFinite(toZ) || !Number.isFinite(dur) || dur <= 0) {
          return { ok: false, error: `${at}: إحداثيات الآلية غير صالحة.` };
        }
        events.push({
          id, t, type: "vehicle_move", actor, toX,
          toY: toY !== undefined && Number.isFinite(toY) ? toY : undefined, toZ, dur,
          ...(easing ? { easing } : {}),
        });
      } else if (type === "fire") {
        const actor = String(ev.actor ?? "");
        if (!castIds.has(actor)) return { ok: false, error: `${at}: مطلق النار "${actor}" غير موجود.` };
        const weapon = ev.weapon ? String(ev.weapon) : undefined;
        if (weapon && !WEAPONS.has(weapon)) return { ok: false, error: `${at}: سلاح غير معرّف.` };
        const targetX = Number(ev.targetX ?? 0);
        const targetZ = Number(ev.targetZ ?? 0);
        const dur = Number(ev.dur ?? 1.2);
        events.push({
          id, t, type: "fire", actor, weapon: weapon as WeaponId | undefined,
          targetX: Number.isFinite(targetX) ? targetX : 0,
          targetZ: Number.isFinite(targetZ) ? targetZ : 0,
          dur: Number.isFinite(dur) && dur > 0 ? dur : 1.2,
        });
      } else if (type === "vfx") {
        const effect = String(ev.effect ?? "explosion");
        if (!Object.hasOwn(VFX_EFFECTS, effect)) {
          return { ok: false, error: `${at}: مؤثر غير معرّف "${effect}".` };
        }
        events.push({
          id, t, type: "vfx", effect: effect as VfxEffectId,
          x: Number.isFinite(Number(ev.x)) ? Number(ev.x) : 0,
          z: Number.isFinite(Number(ev.z)) ? Number(ev.z) : 0,
          scale: ev.scale !== undefined && Number.isFinite(Number(ev.scale)) ? Number(ev.scale) : undefined,
          dur: ev.dur !== undefined && Number.isFinite(Number(ev.dur)) ? Number(ev.dur) : undefined,
          intensity: ev.intensity !== undefined && Number.isFinite(Number(ev.intensity)) ? Number(ev.intensity) : undefined,
        });
      } else if (type === "camera") {
        const mode = String(ev.mode ?? "establishing");
        if (!Object.hasOwn(CAMERA_MODES, mode)) {
          return { ok: false, error: `${at}: وضعية الكاميرا "${mode}" غير معرّفة.` };
        }
        const dur = Number(ev.dur ?? 3.5);
        events.push({
          id, t, type: "camera", mode: mode as CameraModeId,
          target: typeof ev.target === "string" && castIds.has(ev.target) ? ev.target : undefined,
          dur: Number.isFinite(dur) && dur > 0 ? dur : 3.5,
          focalLength: ev.focalLength !== undefined && Number.isFinite(Number(ev.focalLength)) ? Number(ev.focalLength) : undefined,
          ...(easing ? { easing } : {}),
        });
      } else if (type === "music") {
        const tr = String(ev.track ?? "silence");
        if (!Object.hasOwn(MUSIC_TRACKS, tr)) return { ok: false, error: `${at}: مسار صوت غير معرّف.` };
        events.push({
          id, t, type: "music", track: tr as MusicTrackId,
          volume: Number.isFinite(Number(ev.volume)) ? Math.min(1, Math.max(0, Number(ev.volume))) : 0.45,
          fade: Number.isFinite(Number(ev.fade)) ? Math.max(0.1, Number(ev.fade)) : 1.2,
        });
      } else if (type === "caption") {
        const text = String(ev.text ?? "").slice(0, 140);
        const dur = Number(ev.dur ?? 2.5);
        events.push({
          id, t, type: "caption", text,
          dur: Number.isFinite(dur) && dur > 0 ? dur : 2.5,
        });
      } else {
        return { ok: false, error: `${at}: نوع الحدث "${type}" غير معروف.` };
      }
    }

    const timeRaw = parsed.timeOfDay === undefined ? undefined : String(parsed.timeOfDay);
    if (timeRaw !== undefined && !Object.hasOwn(TIMES_OF_DAY, timeRaw)) {
      return { ok: false, error: `وقت اليوم "${timeRaw}" غير معرّف. المتاح: ${Object.keys(TIMES_OF_DAY).join("، ")}` };
    }
    const weatherRaw = parsed.weather === undefined ? undefined : String(parsed.weather);
    if (weatherRaw !== undefined && !Object.hasOwn(WEATHERS, weatherRaw)) {
      return { ok: false, error: `الطقس "${weatherRaw}" غير معرّف. المتاح: ${Object.keys(WEATHERS).join("، ")}` };
    }

    events.sort((a, b) => a.t - b.t);
    const out: MotionScenario = {
      format: "rakan.motion",
      version: parsed.version === 5 ? 5 : 4,
      title,
      environment: env as EnvironmentId,
      ...(timeRaw ? { timeOfDay: timeRaw as TimeOfDayId } : {}),
      ...(weatherRaw ? { weather: weatherRaw as WeatherId } : {}),
      duration,
      music: {
        track: track as MusicTrackId,
        volume: Number.isFinite(musicVol) ? Math.min(1, Math.max(0, musicVol)) : 0.45,
        fadeIn: Number.isFinite(fadeIn) ? Math.max(0, fadeIn) : 1.2,
        fadeOut: Number.isFinite(fadeOut) ? Math.max(0, fadeOut) : 1.5,
      },
      cast,
      events,
      ...(Array.isArray(parsed.shots) ? { shots: parsed.shots as ShotDefinition[] } : {}),
      ...(Array.isArray(parsed.cameraKeys) ? { cameraKeys: parsed.cameraKeys as CameraKeyframe[] } : {}),
      ...(Array.isArray(parsed.audioClips) ? { audioClips: parsed.audioClips as AudioClipSpec[] } : {}),
      ...(typeof parsed.settings === "object" && parsed.settings ? { settings: parsed.settings as ProjectSettings } : {}),
    };
    return { ok: true, scenario: out };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof SyntaxError
          ? "صيغة JSON غير صحيحة — راجع الأقواس والفواصل وعلامات الاقتباس."
          : "تعذّر تحليل ملف السيناريو.",
    };
  }
}

export const PRESET_SCENARIOS: MotionScenario[] = [
  {
    format: "rakan.motion",
    version: 4,
    title: "عملية حارة الباب — الاشتباك الأول",
    environment: "aleppo_street",
    duration: 20,
    music: { track: "epic_tension", volume: 0.48, fadeIn: 1.4, fadeOut: 2.0 },
    cast: [
      { id: "rashid_1", asset: "rashid", kind: "character", label: "راشد", x: -7.2, z: 2.0, facing: 85, emotion: "angry" },
      { id: "fares_1", asset: "fares", kind: "character", label: "النقيب فارس", x: -5.2, z: -2.2, facing: 90, emotion: "focused" },
      { id: "dania_1", asset: "dania", kind: "character", label: "دانيا", x: -3.5, z: 4.2, facing: 40, emotion: "fear" },
      { id: "tank_1", asset: "tank", kind: "vehicle", label: "دبابة الكاسر", x: 9.5, z: -0.6, facing: -90 },
      { id: "heli_1", asset: "helicopter", kind: "vehicle", label: "مروحية الصقر", x: 13.0, y: 6.2, z: -7.5, facing: -115 },
      { id: "glass_1", asset: "glass_wall", kind: "prop", label: "واجهة زجاجية", x: -1.8, z: -1.2, facing: 90 },
      { id: "barrel_1", asset: "fuel_barrel", kind: "prop", label: "برميل وقود", x: -1.4, z: -0.4, facing: 0 },
    ],
    events: [
      { id: "e1", t: 0.0, type: "camera", mode: "establishing", target: "rashid_1", dur: 3.4 },
      { id: "e2", t: 0.2, type: "caption", text: "حارة الباب — لحظة دخول الآليات", dur: 3.0 },
      { id: "e3", t: 0.4, type: "move", actor: "rashid_1", toX: -2.4, toZ: 1.5, speed: "run", dur: 2.8, emotion: "angry" },
      { id: "e4", t: 0.8, type: "move", actor: "fares_1", toX: -3.0, toZ: -2.4, speed: "sneak", dur: 2.5, emotion: "focused" },
      { id: "e5", t: 1.2, type: "move", actor: "dania_1", toX: -5.8, toZ: 3.8, speed: "run", dur: 2.2, emotion: "fear" },
      { id: "e6", t: 3.2, type: "camera", mode: "close_up", target: "rashid_1", dur: 2.2 },
      { id: "e7", t: 3.3, type: "action", actor: "rashid_1", anim: "point", dur: 2.0, emotion: "angry", lookAt: "tank_1" },
      { id: "e8", t: 3.4, type: "action", actor: "dania_1", anim: "crouch", dur: 4.5, emotion: "fear" },
      { id: "e9", t: 3.5, type: "action", actor: "fares_1", anim: "aim", dur: 2.4, emotion: "focused", lookAt: "tank_1" },
      { id: "e10", t: 4.0, type: "vehicle_move", actor: "tank_1", toX: 4.4, toZ: -0.5, dur: 4.2 },
      { id: "e11", t: 5.5, type: "camera", mode: "dolly_track", target: "tank_1", dur: 3.2 },
      { id: "e12", t: 5.6, type: "caption", text: "دبابة الكاسر تتقدم وتوجّه الفوهة نحو الساتر", dur: 2.8 },
      { id: "e13", t: 6.0, type: "fire", actor: "fares_1", weapon: "rifle", targetX: 4.6, targetZ: -0.5, dur: 1.0 },
      { id: "e14", t: 7.4, type: "action", actor: "rashid_1", anim: "crouch", dur: 3.2, emotion: "focused" },
      { id: "e15", t: 8.6, type: "camera", mode: "handheld_action", target: "tank_1", dur: 4.4 },
      { id: "e16", t: 8.8, type: "fire", actor: "tank_1", weapon: "missile", targetX: -1.6, targetZ: -0.8, dur: 1.3 },
      { id: "e17", t: 10.1, type: "vfx", effect: "glass_shatter", x: -1.8, z: -1.2 },
      { id: "e18", t: 10.2, type: "action", actor: "fares_1", anim: "hit", dur: 1.4, emotion: "fear" },
      { id: "e19", t: 11.4, type: "vehicle_move", actor: "heli_1", toX: -4.5, toY: 5.2, toZ: 2.0, dur: 6.5 },
      { id: "e20", t: 12.6, type: "camera", mode: "crane_rise", target: "rashid_1", dur: 4.5 },
      { id: "e21", t: 13.0, type: "fire", actor: "heli_1", weapon: "missile", targetX: 4.4, targetZ: -0.5, dur: 1.3 },
      { id: "e22", t: 14.5, type: "music", track: "silence", volume: 0, fade: 1.0 },
      { id: "e23", t: 15.2, type: "move", actor: "rashid_1", toX: -0.2, toZ: 1.4, speed: "walk", dur: 3.5, emotion: "focused" },
      { id: "e24", t: 15.4, type: "caption", text: "الصمت بعد العاصفة…", dur: 3.8 },
    ],
  },
  {
    format: "rakan.motion",
    version: 4,
    title: "مواجهة المطر — قتال قريب حقيقي",
    environment: "city_plaza",
    duration: 16,
    music: { track: "city_rain", volume: 0.55, fadeIn: 1.0, fadeOut: 1.5 },
    cast: [
      { id: "rashid_1", asset: "rashid", kind: "character", label: "راشد", x: -4.2, z: 0.4, facing: 90, emotion: "angry" },
      { id: "tariq_1", asset: "tariq", kind: "character", label: "طارق", x: 4.2, z: 0.4, facing: -90, emotion: "angry" },
      { id: "glass_1", asset: "glass_wall", kind: "prop", label: "زجاج المتجر", x: 2.3, z: -1.8, facing: 0 },
      { id: "jeep_1", asset: "jeep", kind: "vehicle", label: "مركبة 4×4", x: -9.5, z: -4.2, facing: 85 },
    ],
    events: [
      { id: "f1", t: 0.0, type: "camera", mode: "low_hero", target: "rashid_1", dur: 3.0 },
      { id: "f2", t: 0.2, type: "vehicle_move", actor: "jeep_1", toX: -3.2, toZ: -4.0, dur: 3.5 },
      { id: "f3", t: 0.4, type: "move", actor: "rashid_1", toX: -0.9, toZ: 0.4, speed: "walk", dur: 3.0, emotion: "angry" },
      { id: "f4", t: 0.4, type: "move", actor: "tariq_1", toX: 0.9, toZ: 0.4, speed: "walk", dur: 3.0, emotion: "angry" },
      { id: "f5", t: 3.4, type: "camera", mode: "over_shoulder", target: "rashid_1", dur: 2.6 },
      { id: "f6", t: 3.5, type: "action", actor: "rashid_1", anim: "talk", dur: 2.0, emotion: "angry", lookAt: "tariq_1" },
      { id: "f7", t: 3.5, type: "caption", text: "لم يعد هناك مجال للتراجع!", dur: 2.2 },
      { id: "f8", t: 5.6, type: "music", track: "war_drums", volume: 0.55, fade: 0.6 },
      { id: "f9", t: 5.8, type: "camera", mode: "handheld_action", target: "rashid_1", dur: 5.5 },
      { id: "f10", t: 6.0, type: "action", actor: "rashid_1", anim: "punch", dur: 1.0, emotion: "angry", lookAt: "tariq_1" },
      { id: "f11", t: 6.4, type: "action", actor: "tariq_1", anim: "hit", dur: 1.0, emotion: "fear", lookAt: "rashid_1" },
      { id: "f12", t: 7.5, type: "action", actor: "tariq_1", anim: "kick", dur: 1.1, emotion: "angry", lookAt: "rashid_1" },
      { id: "f13", t: 7.9, type: "action", actor: "rashid_1", anim: "hit", dur: 1.0, emotion: "angry", lookAt: "tariq_1" },
      { id: "f14", t: 9.2, type: "action", actor: "rashid_1", anim: "kick", dur: 1.2, emotion: "angry", lookAt: "tariq_1" },
      { id: "f15", t: 9.6, type: "vfx", effect: "glass_shatter", x: 2.3, z: -1.8 },
      { id: "f16", t: 9.7, type: "action", actor: "tariq_1", anim: "fall", dur: 4.5, emotion: "fear" },
      { id: "f17", t: 11.4, type: "camera", mode: "orbit_dramatic", target: "rashid_1", dur: 4.2 },
      { id: "f18", t: 11.8, type: "action", actor: "rashid_1", anim: "idle", dur: 3.5, emotion: "focused" },
    ],
  },
  {
    format: "rakan.motion",
    version: 4,
    title: "عاصفة الراجمات — الجبهة الصحراوية",
    environment: "desert_front",
    duration: 18,
    music: { track: "war_drums", volume: 0.55, fadeIn: 1.2, fadeOut: 2.0 },
    cast: [
      { id: "launcher_1", asset: "launcher", kind: "vehicle", label: "راجمة الصواريخ", x: -8.5, z: 2.5, facing: 75 },
      { id: "apc_1", asset: "apc", kind: "vehicle", label: "مدرعة العاصفة", x: -7.5, z: -3.2, facing: 85 },
      { id: "heli_1", asset: "helicopter", kind: "vehicle", label: "مروحية الصقر", x: -11.0, y: 5.5, z: -6.0, facing: 70 },
      { id: "drone_1", asset: "drone", kind: "vehicle", label: "مسيّرة استطلاع", x: 3.5, y: 4.8, z: 2.5, facing: -120 },
      { id: "fares_1", asset: "fares", kind: "character", label: "النقيب فارس", x: -3.0, z: 4.5, facing: 70, emotion: "focused" },
      { id: "barrel_1", asset: "fuel_barrel", kind: "prop", label: "هدف الوقود", x: 6.8, z: -1.2, facing: 0 },
      { id: "crate_1", asset: "wooden_crate", kind: "prop", label: "مستودع الذخيرة", x: 7.4, z: 0.2, facing: 15 },
    ],
    events: [
      { id: "d1", t: 0.0, type: "camera", mode: "top_tactical", target: "launcher_1", dur: 3.5 },
      { id: "d2", t: 0.2, type: "caption", text: "تشكيل الجبهة — تحرّك الراجمة والمدرعة", dur: 3.2 },
      { id: "d3", t: 0.4, type: "vehicle_move", actor: "launcher_1", toX: -4.2, toZ: 1.8, dur: 3.8 },
      { id: "d4", t: 0.6, type: "vehicle_move", actor: "apc_1", toX: -1.2, toZ: -2.8, dur: 4.5 },
      { id: "d5", t: 1.0, type: "action", actor: "fares_1", anim: "salute", dur: 2.0, emotion: "focused" },
      { id: "d6", t: 3.6, type: "camera", mode: "low_hero", target: "launcher_1", dur: 3.6 },
      { id: "d7", t: 4.0, type: "action", actor: "fares_1", anim: "point", dur: 2.2, emotion: "angry", lookAt: "barrel_1" },
      { id: "d8", t: 4.5, type: "fire", actor: "launcher_1", weapon: "rocket_salvo", targetX: 6.8, targetZ: -1.0, dur: 2.0 },
      { id: "d9", t: 5.2, type: "vehicle_move", actor: "heli_1", toX: 4.0, toY: 5.8, toZ: -4.5, dur: 6.0 },
      { id: "d10", t: 6.8, type: "camera", mode: "handheld_action", target: "apc_1", dur: 4.0 },
      { id: "d11", t: 7.2, type: "fire", actor: "apc_1", weapon: "autocannon", targetX: 7.2, targetZ: 0.2, dur: 1.8 },
      { id: "d12", t: 8.6, type: "vfx", effect: "crate_smash", x: 7.4, z: 0.2 },
      { id: "d13", t: 9.5, type: "vehicle_move", actor: "drone_1", toX: 1.0, toY: 4.2, toZ: -1.5, dur: 4.0 },
      { id: "d14", t: 10.8, type: "camera", mode: "crane_rise", target: "fares_1", dur: 5.5 },
      { id: "d15", t: 11.4, type: "fire", actor: "heli_1", weapon: "missile", targetX: 6.0, targetZ: -2.5, dur: 1.4 },
      { id: "d16", t: 13.5, type: "action", actor: "fares_1", anim: "celebrate", dur: 3.2, emotion: "happy" },
    ],
  },
  {
    format: "rakan.motion",
    version: 4,
    title: "خشبة الأفكار — سرد وحوار سينمائي",
    environment: "studio_stage",
    duration: 15,
    music: { track: "emotional_piano", volume: 0.5, fadeIn: 1.5, fadeOut: 2.0 },
    cast: [
      { id: "zaid_1", asset: "zaid", kind: "character", label: "زيد", x: -4.0, z: 0.8, facing: 90, emotion: "happy" },
      { id: "layla_1", asset: "layla", kind: "character", label: "ليلى", x: 2.2, z: 0.2, facing: -75, emotion: "neutral" },
      { id: "salim_1", asset: "salim", kind: "character", label: "الشيخ سليم", x: 0.2, z: -2.4, facing: 0, emotion: "neutral" },
    ],
    events: [
      { id: "s1", t: 0.0, type: "camera", mode: "establishing", target: "zaid_1", dur: 3.2 },
      { id: "s2", t: 0.3, type: "move", actor: "zaid_1", toX: -1.0, toZ: 0.6, speed: "walk", dur: 3.0, emotion: "happy" },
      { id: "s3", t: 0.6, type: "action", actor: "layla_1", anim: "wave", dur: 2.0, emotion: "happy", lookAt: "zaid_1" },
      { id: "s4", t: 3.4, type: "camera", mode: "over_shoulder", target: "zaid_1", dur: 3.5 },
      { id: "s5", t: 3.5, type: "action", actor: "zaid_1", anim: "talk", dur: 3.2, emotion: "focused", lookAt: "layla_1" },
      { id: "s6", t: 3.5, type: "caption", text: "الفكرة العظيمة تحتاج استوديو يحفظ العالم كما هو", dur: 3.4 },
      { id: "s7", t: 7.0, type: "camera", mode: "close_up", target: "layla_1", dur: 3.2 },
      { id: "s8", t: 7.2, type: "action", actor: "layla_1", anim: "talk", dur: 3.0, emotion: "happy", lookAt: "zaid_1" },
      { id: "s9", t: 7.2, type: "caption", text: "والشخصيات تتحرك بفيزياء حقيقية في كل مشهد", dur: 3.0 },
      { id: "s10", t: 10.4, type: "camera", mode: "orbit_dramatic", target: "salim_1", dur: 4.4 },
      { id: "s11", t: 10.6, type: "move", actor: "salim_1", toX: 0.2, toZ: -0.6, speed: "walk", dur: 3.4, emotion: "neutral" },
      { id: "s12", t: 11.2, type: "caption", text: "هنا تبدأ قصتك القادمة — Rakan Motion Studio", dur: 3.5 },
    ],
  },
];
