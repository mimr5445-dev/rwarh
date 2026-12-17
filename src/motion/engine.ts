import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { MotionAudio } from "./audio";
import {
  ENVIRONMENTS,
  MATERIALS,
  PROPS,
  VEHICLES,
  type AnimClipId,
  type CameraModeId,
  type CharacterAssetId,
  type EmotionId,
  type PropAssetId,
  type VehicleAssetId,
  type WeaponId,
} from "./catalog";
import { CompositingPipeline, compositeFrameToCanvas } from "./compositing";
import { buildEnvironment, type BuiltEnvironment } from "./environments";
import { ArticulatedHumanoid } from "./humanoid";
import { LightingManager } from "./lighting";
import {
  deriveShotsFromScenario,
  type CastMember,
  type EasingType,
  type LayerSpec,
  type MotionEvent,
  type MotionScenario,
  type ShotDefinition,
} from "./schema";
import { createTextureBundle, type TextureBundle } from "./textures";
import { ArticulatedVehicle, DestructibleProp } from "./vehicles";
import { VfxSystem } from "./vfx";

export interface EngineSnapshot {
  time: number;
  duration: number;
  playing: boolean;
  caption: string | null;
  cameraMode: CameraModeId;
  selectedId: string | null;
  activeShotId: string | null;
  recordingVideo: boolean;
  exportProgress: number;
  transitionFade: number;
}

export interface VideoExportOptions {
  width: number;
  height: number;
  fps: number;
  mimeType: string;
  startTime: number;
  endTime: number;
  onProgress?: (pct: number) => void;
}

export type GizmoAxis = "x" | "y" | "z" | "yaw";

interface ActiveMove {
  id: string;
  from: THREE.Vector3;
  to: THREE.Vector3;
  start: number;
  dur: number;
  kind: "character" | "vehicle";
  speed?: "walk" | "run" | "sneak" | "crawl";
  easing?: EasingType;
}

interface ActiveAction {
  id: string;
  anim: AnimClipId;
  until: number;
  lookAt?: string;
}

function applyEasing(u: number, easing: EasingType = "easeInOut"): number {
  const t = THREE.MathUtils.clamp(u, 0, 1);
  switch (easing) {
    case "linear":
      return t;
    case "easeIn":
      return t * t;
    case "easeOut":
      return 1 - (1 - t) * (1 - t);
    case "spring": {
      const c4 = (2 * Math.PI) / 3;
      return t === 0 ? 0 : t === 1 ? 1 : Math.pow(2, -8 * t) * Math.sin((t * 8 - 0.75) * c4) + 1;
    }
    case "easeInOut":
    default:
      return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  }
}

export function focalLengthToFov(focalMm: number): number {
  const clamped = THREE.MathUtils.clamp(focalMm || 38, 16, 150);
  // 36x20.25mm Super35 / FullFrame vertical sensor height (~24mm)
  return THREE.MathUtils.radToDeg(2 * Math.atan(24 / (2 * clamped)));
}

export function getSupportedVideoCodecs(): { mime: string; label: string; ext: string }[] {
  if (typeof MediaRecorder === "undefined") return [];
  const candidates = [
    { mime: "video/webm;codecs=vp9,opus", label: "WebM (VP9 + Opus — جودة عالية)", ext: "webm" },
    { mime: "video/webm;codecs=vp8,opus", label: "WebM (VP8 + Opus — متوافق)", ext: "webm" },
    { mime: "video/webm", label: "WebM (قياسي)", ext: "webm" },
    { mime: "video/mp4;codecs=avc1.42E01E,mp4a.40.2", label: "MP4 (H.264 — دعم المتصفح)", ext: "mp4" },
    { mime: "video/mp4", label: "MP4 (قياسي)", ext: "mp4" },
  ];
  return candidates.filter((c) => {
    try {
      return MediaRecorder.isTypeSupported(c.mime);
    } catch {
      return false;
    }
  });
}

function detectSoftwareGl(renderer: THREE.WebGLRenderer): boolean {
  try {
    const gl = renderer.getContext();
    const dbg = gl.getExtension("WEBGL_debug_renderer_info");
    if (dbg) {
      const str = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) ?? "");
      if (/SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(str)) return true;
    }
  } catch {
    // ignore
  }
  return false;
}

/**
 * Rakan Motion Studio 3D Directing Engine (v5 Pro):
 * - 22-bone articulated humanoids, multi-part vehicles/ships/aircraft, procedural environments
 * - Independent per-shot Lighting Studio (Ambient/Directional/Point/Spot/Area + Kelvin + Shadows)
 * - Independent per-shot GLSL Color Grading + Post-Processing (Bokeh DOF, Bloom, Vignette, Grain, Chromatic, Sharpen)
 * - Live 3D Transform Gizmos (X/Y/Z + Yaw) & Grid/Axes viewport helpers
 * - Multi-resolution 2D+WebGL composited MediaRecorder video export + multi-bus WebAudio
 */
export class MotionEngine {
  private renderer: THREE.WebGLRenderer;
  private isSoftwareGl: boolean;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 200);
  private pipeline: CompositingPipeline;
  private lighting: LightingManager;
  private tex: TextureBundle;
  private vfx: VfxSystem;
  private pmrem: THREE.PMREMGenerator;
  private envRt: THREE.WebGLRenderTarget | null = null;
  readonly audio = new MotionAudio();

  private env: BuiltEnvironment | null = null;
  private envKey = "";
  private characters = new Map<string, ArticulatedHumanoid>();
  private vehicles = new Map<string, ArticulatedVehicle>();
  private props = new Map<string, DestructibleProp>();

  // Viewport Helpers & Gizmo
  private gridHelper: THREE.GridHelper;
  private axesHelper: THREE.AxesHelper;
  private gizmoGroup = new THREE.Group();
  private gizmoTargets: THREE.Object3D[] = [];
  private showGrid = false;
  private showGizmos = true;
  private qualityMode: "preview" | "final" = "preview";

  // Scenario & Timeline state
  private scenario: MotionScenario | null = null;
  private shots: ShotDefinition[] = [];
  private activeShotId: string | null = null;
  private appliedShotKey = "";
  private time = 0;
  private duration = 16;
  private playing = false;
  private speed = 1;
  private nextEventIdx = 0;
  private firedAudioClipIds = new Set<string>();
  private moves = new Map<string, ActiveMove>();
  private actions = new Map<string, ActiveAction>();
  private captions: { text: string; until: number }[] = [];

  // Camera state
  private cameraMode: CameraModeId = "establishing";
  private cameraTargetId: string | null = null;
  private cameraStart = 0;
  private cameraDur = 4;
  private shotFocalLength = 38;
  private orbitYaw = 0.55;
  private orbitPitch = 0.36;
  private orbitDist = 13.5;
  private orbitCenter = new THREE.Vector3(0, 1.2, 0);
  private shake = 0;
  private baseFovOffset = 0;

  // Selection & Raycast state
  private selectedId: string | null = null;
  private raycaster = new THREE.Raycaster();
  private ndc = new THREE.Vector2();
  private dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private lastRender = 0;
  private raf = 0;
  private disposed = false;
  private lastEmit = 0;
  private resizeObserver: ResizeObserver;
  private container: HTMLElement;

  // Video export state
  private recorder: MediaRecorder | null = null;
  private recordingVideo = false;
  private exportCanvas: HTMLCanvasElement | null = null;
  private exportCtx: CanvasRenderingContext2D | null = null;
  private exportRangeEnd = 16;
  private exportRangeStart = 0;
  private exportOnProgress: ((pct: number) => void) | null = null;
  private recordChunks: Blob[] = [];
  private recordFinish: ((blob: Blob) => void) | null = null;
  private recordAbort: ((err: Error) => void) | null = null;

  constructor(
    container: HTMLElement,
    private onSnapshot: (snap: EngineSnapshot) => void,
  ) {
    this.container = container;
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance",
      preserveDrawingBuffer: true,
    });
    this.isSoftwareGl = detectSoftwareGl(this.renderer);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(2, window.devicePixelRatio || 1));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.domElement.style.width = "100%";
    this.renderer.domElement.style.height = "100%";
    this.renderer.domElement.style.display = "block";
    container.appendChild(this.renderer.domElement);

    // IBL reflections for realistic metallic vehicles & armor
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    try {
      const room = new RoomEnvironment();
      this.envRt = this.pmrem.fromScene(room, 0.04);
      this.scene.environment = this.envRt.texture;
      this.scene.environmentIntensity = 0.55;
      room.dispose();
    } catch {
      // ignore on minimal WebGL drivers
    }

    this.tex = createTextureBundle();
    this.vfx = new VfxSystem(this.scene, this.tex);
    this.lighting = new LightingManager(this.scene, this.isSoftwareGl);
    this.pipeline = new CompositingPipeline(this.renderer, this.scene, this.camera, this.isSoftwareGl);

    // Helpers
    this.gridHelper = new THREE.GridHelper(32, 32, 0xf5924d, 0x2b303a);
    this.gridHelper.position.y = 0.015;
    this.gridHelper.visible = false;
    this.axesHelper = new THREE.AxesHelper(3.5);
    this.axesHelper.position.y = 0.025;
    this.axesHelper.visible = false;
    this.scene.add(this.gridHelper, this.axesHelper);

    this.buildGizmo();
    this.scene.add(this.gizmoGroup);

    const handleResize = () => {
      const w = Math.max(240, container.clientWidth);
      const h = Math.max(180, container.clientHeight);
      this.renderer.setSize(w, h, false);
      this.pipeline.setSize(w, h);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    };
    this.resizeObserver = new ResizeObserver(handleResize);
    this.resizeObserver.observe(container);
    handleResize();

    this.lastRender = performance.now();
    const tick = () => {
      if (this.disposed) return;
      const now = performance.now();
      const rawDt = Math.min(0.25, Math.max(0.001, (now - this.lastRender) / 1000));
      this.lastRender = now;
      if (this.playing) {
        let remaining = rawDt;
        while (remaining > 1e-6) {
          const subDt = Math.min(0.05, remaining);
          remaining -= subDt;
          this.step(subDt, now / 1000);
          if (!this.playing) break;
        }
      } else {
        this.step(Math.min(0.05, rawDt), now / 1000);
      }
      this.pipeline.render(now / 1000);

      if (this.recordingVideo && this.exportCanvas && this.exportCtx) {
        this.renderExportFrame();
      }

      if (now - this.lastEmit > 75) {
        this.lastEmit = now;
        this.emit();
      }
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }

  private buildGizmo() {
    const makeAxis = (axis: GizmoAxis, color: number, dir: THREE.Vector3) => {
      const grp = new THREE.Group();
      const shaft = new THREE.Mesh(
        new THREE.CylinderGeometry(0.025, 0.025, 1.35, 8),
        new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true, opacity: 0.9 }),
      );
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(0.09, 0.24, 10),
        new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true, opacity: 0.95 }),
      );
      shaft.position.y = 0.675;
      cone.position.y = 1.42;
      grp.add(shaft, cone);
      grp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      grp.traverse((o) => {
        o.renderOrder = 950;
        o.userData.gizmoAxis = axis;
      });
      this.gizmoTargets.push(grp);
      return grp;
    };

    const xAxis = makeAxis("x", 0xff5a52, new THREE.Vector3(1, 0, 0));
    const yAxis = makeAxis("y", 0x4be37a, new THREE.Vector3(0, 1, 0));
    const zAxis = makeAxis("z", 0x4da6ff, new THREE.Vector3(0, 0, 1));
    const yawRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.15, 0.032, 8, 36),
      new THREE.MeshBasicMaterial({ color: 0xf5924d, depthTest: false, transparent: true, opacity: 0.85 }),
    );
    yawRing.rotation.x = Math.PI / 2;
    yawRing.position.y = 0.08;
    yawRing.renderOrder = 945;
    yawRing.userData.gizmoAxis = "yaw" satisfies GizmoAxis;
    this.gizmoTargets.push(yawRing);

    this.gizmoGroup.add(xAxis, yAxis, zAxis, yawRing);
    this.gizmoGroup.visible = false;
  }

  getCanvas(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  setViewportOptions(opts: { showGrid?: boolean; showGizmos?: boolean }) {
    if (opts.showGrid !== undefined) {
      this.showGrid = opts.showGrid;
      this.gridHelper.visible = opts.showGrid;
      this.axesHelper.visible = opts.showGrid;
    }
    if (opts.showGizmos !== undefined) {
      this.showGizmos = opts.showGizmos;
      this.syncGizmoTransform();
    }
  }

  setQualityMode(quality: "preview" | "final") {
    this.qualityMode = quality;
    if (this.isSoftwareGl) {
      this.renderer.setPixelRatio(1);
    } else {
      this.renderer.setPixelRatio(quality === "final" ? Math.min(2, window.devicePixelRatio || 1.5) : Math.min(1.5, window.devicePixelRatio || 1));
    }
    const w = Math.max(240, this.container.clientWidth);
    const h = Math.max(180, this.container.clientHeight);
    this.renderer.setSize(w, h, false);
    this.pipeline.setSize(w, h);
  }

  loadScenario(scenario: MotionScenario, autoPlay = false) {
    this.scenario = scenario;
    this.shots = deriveShotsFromScenario(scenario);
    this.duration = scenario.duration;
    this.playing = false;
    this.audio.stopMusic(0.15);
    this.audio.stopAllClips();

    this.clearStage();
    const envDef = ENVIRONMENTS[scenario.environment];
    const time = scenario.timeOfDay ?? envDef.time;
    const weather = scenario.weather ?? envDef.weather;
    const envKey = `${scenario.environment}|${time}|${weather}`;
    if (!this.env || this.envKey !== envKey) {
      this.env?.dispose();
      this.env = buildEnvironment(scenario.environment, this.tex, this.scene, time, weather);
      this.envKey = envKey;
    }

    for (const member of scenario.cast) {
      this.spawnMember(member);
    }

    this.selectCast(this.selectedId && scenario.cast.some((m) => m.id === this.selectedId) ? this.selectedId : null);
    this.resetTimelineState();

    const firstShot = this.shots[0];
    if (firstShot) {
      this.cameraMode = firstShot.camera.mode;
      this.cameraTargetId = firstShot.camera.target ?? scenario.cast[0]?.id ?? null;
      this.applyShotLook(firstShot, true);
    } else {
      this.cameraMode = "establishing";
      this.cameraTargetId = scenario.cast[0]?.id ?? null;
    }
    this.updateCamera(0.1, 0, true);
    if (autoPlay) {
      this.play();
    } else {
      this.emit();
    }
  }

  /** Lightweight live update when cast properties (position, scale, material, bone pose) change without rebuilding the entire environment. */
  syncCastLive(cast: CastMember[]) {
    if (!this.scenario) return;
    this.scenario = { ...this.scenario, cast };
    for (const member of cast) {
      this.applyMemberRuntimeProps(member);
    }
    this.syncGizmoTransform();
  }

  /** Lightweight update when shots (lighting, grading, post-processing, layers) change in real time. */
  syncShotsLive(shots: ShotDefinition[], forceApplyShotId?: string) {
    this.shots = shots;
    const targetId = forceApplyShotId ?? this.activeShotId;
    const target = shots.find((s) => s.id === targetId) ?? this.getShotAt(this.time);
    if (target) {
      this.applyShotLook(target, true);
    }
  }

  /** Update scenario metadata/events/keyframes/audio without resetting playback unless requested. */
  syncScenarioMeta(next: MotionScenario) {
    this.scenario = next;
    this.duration = next.duration;
    this.shots = deriveShotsFromScenario(next);
  }

  private applyMemberRuntimeProps(member: CastMember) {
    const yawRad = THREE.MathUtils.degToRad(member.facing ?? 0);
    const matDef = member.material && member.material !== "default" ? MATERIALS[member.material] : null;
    const visible = member.visible !== false;

    const ch = this.characters.get(member.id);
    if (ch) {
      ch.group.visible = visible;
      if (!this.playing) {
        ch.group.position.set(member.x, member.y ?? 0, member.z);
        ch.group.rotation.y = yawRad;
      }
      ch.setScale(member.scale ?? 1);
      if (member.emotion) ch.setEmotion(member.emotion);
      if (member.bones) ch.setBoneOverrides(member.bones);
      ch.setMaterialPreset(matDef ? { color: matDef.color, roughness: matDef.roughness, metalness: matDef.metalness, opacity: matDef.opacity } : null);
      return;
    }

    const vh = this.vehicles.get(member.id);
    if (vh) {
      vh.group.visible = visible;
      if (!this.playing) {
        const y = member.y ?? (vh.flying ? 5.2 : 0);
        vh.group.position.set(member.x, y, member.z);
        vh.group.rotation.y = yawRad;
      }
      vh.setScale(member.scale ?? 1);
      vh.setMaterialPreset(matDef ? { color: matDef.color, roughness: matDef.roughness, metalness: matDef.metalness, opacity: matDef.opacity } : null);
      return;
    }

    const pr = this.props.get(member.id);
    if (pr) {
      pr.group.visible = visible;
      pr.group.position.set(member.x, member.y ?? 0, member.z);
      pr.group.rotation.y = yawRad;
      pr.setScale(member.scale ?? 1);
      pr.setMaterialPreset(matDef ? { color: matDef.color, roughness: matDef.roughness, metalness: matDef.metalness, opacity: matDef.opacity } : null);
    }
  }

  private spawnMember(member: CastMember) {
    const yawRad = THREE.MathUtils.degToRad(member.facing ?? 0);
    if (member.kind === "character") {
      const human = new ArticulatedHumanoid(
        member.id,
        member.asset as CharacterAssetId,
        member.label,
        this.tex.shadow,
        this.tex.glow,
      );
      human.group.position.set(member.x, member.y ?? 0, member.z);
      human.group.rotation.y = yawRad;
      this.characters.set(member.id, human);
      this.scene.add(human.group);
    } else if (member.kind === "vehicle") {
      const asset = member.asset as VehicleAssetId;
      const veh = new ArticulatedVehicle(
        member.id,
        asset,
        member.label,
        this.tex.metal,
        this.tex.shadow,
      );
      const y = member.y ?? (VEHICLES[asset].flying ? 5.2 : 0);
      veh.group.position.set(member.x, y, member.z);
      veh.group.rotation.y = yawRad;
      this.vehicles.set(member.id, veh);
      this.scene.add(veh.group);
    } else {
      const prop = new DestructibleProp(member.id, member.asset as PropAssetId);
      prop.group.position.set(member.x, member.y ?? 0, member.z);
      prop.group.rotation.y = yawRad;
      this.props.set(member.id, prop);
      this.scene.add(prop.group);
    }
    this.applyMemberRuntimeProps(member);
  }

  private clearStage() {
    this.vfx.clear();
    for (const c of this.characters.values()) {
      this.scene.remove(c.group);
      c.dispose();
    }
    for (const v of this.vehicles.values()) {
      this.scene.remove(v.group);
      v.dispose();
    }
    for (const p of this.props.values()) {
      this.scene.remove(p.group);
      p.dispose();
    }
    this.characters.clear();
    this.vehicles.clear();
    this.props.clear();
  }

  private resetTimelineState() {
    this.time = 0;
    this.nextEventIdx = 0;
    this.firedAudioClipIds.clear();
    this.moves.clear();
    this.actions.clear();
    this.captions = [];
    this.shake = 0;
    this.appliedShotKey = "";
    this.vfx.clear();

    if (!this.scenario) return;
    for (const m of this.scenario.cast) {
      const yaw = THREE.MathUtils.degToRad(m.facing ?? 0);
      const ch = this.characters.get(m.id);
      if (ch) {
        ch.group.position.set(m.x, m.y ?? 0, m.z);
        ch.group.rotation.y = yaw;
        ch.setClip("idle", true);
        if (m.emotion) ch.setEmotion(m.emotion);
      }
      const vh = this.vehicles.get(m.id);
      if (vh) {
        const y = m.y ?? (vh.flying ? 5.2 : 0);
        vh.group.position.set(m.x, y, m.z);
        vh.group.rotation.y = yaw;
      }
      const pr = this.props.get(m.id);
      if (pr) {
        pr.group.position.set(m.x, m.y ?? 0, m.z);
        pr.group.rotation.y = yaw;
        pr.setIntact(true);
      }
    }
    this.syncGizmoTransform();
  }

  getShotAt(time: number): ShotDefinition | null {
    if (this.shots.length === 0) return null;
    for (const s of this.shots) {
      if (time >= s.start && time < s.start + s.duration) return s;
    }
    return this.shots.at(-1) ?? null;
  }

  applyShotLook(shot: ShotDefinition, force = false) {
    this.activeShotId = shot.id;
    const adjLayer = shot.layers.find((l) => l.kind === "adjustment");
    const postLayer = shot.layers.find((l) => l.kind === "post");
    const charLayer = shot.layers.find((l) => l.kind === "characters");
    const propsLayer = shot.layers.find((l) => l.kind === "props");
    const vfxLayer = shot.layers.find((l) => l.kind === "vfx");
    const lightLayer = shot.layers.find((l) => l.kind === "lighting");

    const adjActive = adjLayer ? adjLayer.visible : true;
    const postActive = postLayer ? postLayer.visible : true;
    const charsVisible = charLayer ? charLayer.visible : true;
    const propsVisible = propsLayer ? propsLayer.visible : true;
    const vfxVisible = vfxLayer ? vfxLayer.visible : true;
    const lightVisible = lightLayer ? lightLayer.visible : true;

    for (const ch of this.characters.values()) ch.group.visible = charsVisible;
    for (const vh of this.vehicles.values()) vh.group.visible = charsVisible;
    for (const pr of this.props.values()) pr.group.visible = propsVisible;
    this.vfx.setVisible(vfxVisible);

    // Per-shot lighting studio
    const hasEnabledLights = lightVisible && shot.lighting.lights.some((l) => l.enabled);
    if (this.env) {
      this.env.lightGroup.visible = !hasEnabledLights;
    }
    this.lighting.setVisible(lightVisible);
    this.lighting.apply(shot.lighting.lights, shot.lighting.shadows);
    this.renderer.shadowMap.enabled = shot.lighting.shadows.enabled;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    // Color grading + Post processing
    this.pipeline.applySettings(shot.colorGrading, shot.postProcessing, adjActive, postActive);
    this.shotFocalLength = shot.camera.focalLength || 38;
    if (!force && shot.camera.mode) {
      this.cameraMode = shot.camera.mode;
      this.cameraTargetId = shot.camera.target ?? this.cameraTargetId;
    }
  }

  private computeTransitionFade(shot: ShotDefinition | null): number {
    if (!shot || shot.transition === "cut") return 0;
    const localT = this.time - shot.start;
    const transDur = Math.max(0.15, shot.transitionDur || 0.4);
    if (localT >= 0 && localT < transDur && shot.start > 0.05) {
      return Number((1 - localT / transDur).toFixed(3));
    }
    return 0;
  }

  unlockAudio() {
    this.audio.unlock();
  }

  play() {
    if (!this.scenario) return;
    if (this.time >= this.duration - 0.05) {
      this.resetTimelineState();
    }
    this.audio.ensure();
    if (this.time < 0.25) {
      this.audio.setMusic(
        this.scenario.music.track,
        this.scenario.music.volume,
        this.scenario.music.fadeIn,
      );
    }
    this.playing = true;
    this.emit();
  }

  pause() {
    this.playing = false;
    this.audio.stopMusic(0.3);
    this.audio.stopAllClips();
    this.emit();
  }

  restart() {
    if (!this.scenario) return;
    this.resetTimelineState();
    this.play();
  }

  setSpeed(rate: number) {
    this.speed = rate;
  }

  seek(targetTime: number) {
    if (!this.scenario) return;
    const wasPlaying = this.playing;
    this.playing = false;
    this.audio.stopMusic(0.15);
    this.audio.stopAllClips();
    this.resetTimelineState();
    const clamped = THREE.MathUtils.clamp(targetTime, 0, this.duration);
    const dt = 1 / 30;
    let sim = 0;
    while (sim < clamped) {
      const stepDt = Math.min(dt, clamped - sim);
      sim += stepDt;
      this.time = sim;
      this.dispatchEventsSilent();
      this.updateActiveKinematics(stepDt, sim, false);
    }
    const shot = this.getShotAt(this.time);
    if (shot) {
      this.appliedShotKey = shot.id;
      this.applyShotLook(shot);
    }
    this.updateCamera(0.05, clamped, true);
    this.syncGizmoTransform();
    if (wasPlaying && clamped < this.duration - 0.05) {
      this.play();
    } else {
      this.emit();
    }
  }

  setCameraMode(mode: CameraModeId, targetId?: string | null, focalLength?: number) {
    if (targetId !== undefined) this.cameraTargetId = targetId;
    if (focalLength !== undefined) this.shotFocalLength = focalLength;
    if (mode === "free_orbit" && this.cameraMode !== "free_orbit") this.enterFreeOrbit();
    this.cameraMode = mode;
    this.cameraStart = this.time;
    this.cameraDur = 3.5;
    this.emit();
  }

  previewCameraPose(x: number, y: number, z: number, lookX: number, lookY: number, lookZ: number, focalLength = 38) {
    this.cameraMode = "free_orbit";
    this.orbitCenter.set(lookX, lookY, lookZ);
    const off = new THREE.Vector3(x - lookX, y - lookY, z - lookZ);
    const len = Math.max(0.5, off.length());
    this.orbitDist = len;
    this.orbitYaw = Math.atan2(off.x, off.z);
    this.orbitPitch = THREE.MathUtils.clamp(Math.asin(THREE.MathUtils.clamp(off.y / len, -1, 1)), 0.05, 1.45);
    this.shotFocalLength = focalLength;
    this.updateCamera(0.05, this.time, true);
  }

  getCurrentCameraPose() {
    return {
      x: Number(this.camera.position.x.toFixed(2)),
      y: Number(this.camera.position.y.toFixed(2)),
      z: Number(this.camera.position.z.toFixed(2)),
      lookX: Number(this.orbitCenter.x.toFixed(2)),
      lookY: Number(this.orbitCenter.y.toFixed(2)),
      lookZ: Number(this.orbitCenter.z.toFixed(2)),
      focalLength: this.shotFocalLength,
    };
  }

  orbitDrag(dx: number, dy: number) {
    if (this.cameraMode !== "free_orbit") {
      this.enterFreeOrbit();
      this.cameraMode = "free_orbit";
    }
    this.orbitYaw -= dx * 0.008;
    this.orbitPitch = THREE.MathUtils.clamp(this.orbitPitch + dy * 0.006, 0.08, 1.42);
  }

  private enterFreeOrbit() {
    this.orbitCenter.copy(this.getTargetFocus());
    const off = this.camera.position.clone().sub(this.orbitCenter);
    const len = Math.max(0.01, off.length());
    this.orbitDist = THREE.MathUtils.clamp(len, 3.5, 34);
    this.orbitYaw = Math.atan2(off.x, off.z);
    this.orbitPitch = THREE.MathUtils.clamp(Math.asin(THREE.MathUtils.clamp(off.y / len, -1, 1)), 0.08, 1.42);
  }

  orbitZoom(delta: number) {
    if (this.cameraMode !== "free_orbit") {
      this.enterFreeOrbit();
      this.cameraMode = "free_orbit";
    }
    this.orbitDist = THREE.MathUtils.clamp(this.orbitDist + delta * 0.012, 3.5, 34);
  }

  selectCast(id: string | null) {
    this.selectedId = id;
    for (const [cid, c] of this.characters) c.setSelected(cid === id);
    for (const [vid, v] of this.vehicles) v.setSelected(vid === id);
    for (const [pid, p] of this.props) p.setSelected(pid === id);
    this.syncGizmoTransform();
    this.emit();
  }

  private syncGizmoTransform() {
    if (!this.showGizmos || !this.selectedId) {
      this.gizmoGroup.visible = false;
      return;
    }
    const pos = this.getActorPosition(this.selectedId);
    if (!pos) {
      this.gizmoGroup.visible = false;
      return;
    }
    this.gizmoGroup.position.set(pos.x, pos.y + 0.15, pos.z);
    this.gizmoGroup.visible = true;
  }

  /** Raycasts screen coordinates against active 3D gizmo axes first. */
  pickGizmoAt(clientX: number, clientY: number): GizmoAxis | null {
    if (!this.gizmoGroup.visible) return null;
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const hits = this.raycaster.intersectObjects(this.gizmoTargets, true);
    for (const hit of hits) {
      const axis = hit.object.userData.gizmoAxis as GizmoAxis | undefined;
      if (axis) return axis;
    }
    return null;
  }

  /** Translates/rotates the selected object in 3D when dragging a gizmo handle. */
  dragGizmoTo(clientX: number, clientY: number, axis: GizmoAxis): { x: number; y: number; z: number; facing?: number } | null {
    if (!this.selectedId) return null;
    const pos = this.getActorPosition(this.selectedId);
    if (!pos) return null;

    const rect = this.renderer.domElement.getBoundingClientRect();
    this.ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.ndc, this.camera);

    const outPt = new THREE.Vector3();
    if (axis === "y") {
      const camDir = new THREE.Vector3();
      this.camera.getWorldDirection(camDir);
      camDir.y = 0;
      if (camDir.lengthSq() < 0.001) camDir.set(0, 0, 1);
      camDir.normalize();
      this.dragPlane.setFromNormalAndCoplanarPoint(camDir, new THREE.Vector3(pos.x, pos.y, pos.z));
      if (!this.raycaster.ray.intersectPlane(this.dragPlane, outPt)) return null;
      const ny = Number(THREE.MathUtils.clamp(outPt.y - 0.15, 0, 14).toFixed(2));
      this.setActorTransformImmediate(this.selectedId, pos.x, ny, pos.z);
      return { x: pos.x, y: ny, z: pos.z };
    }

    this.dragPlane.set(new THREE.Vector3(0, 1, 0), -pos.y);
    if (!this.raycaster.ray.intersectPlane(this.dragPlane, outPt)) return null;

    if (axis === "yaw") {
      const yawRad = Math.atan2(outPt.x - pos.x, outPt.z - pos.z);
      const deg = Math.round(THREE.MathUtils.radToDeg(yawRad));
      this.setActorFacingImmediate(this.selectedId, deg);
      return { x: pos.x, y: pos.y, z: pos.z, facing: deg };
    }

    const nx = axis === "x" ? Number(THREE.MathUtils.clamp(outPt.x, -18, 18).toFixed(2)) : pos.x;
    const nz = axis === "z" ? Number(THREE.MathUtils.clamp(outPt.z, -18, 18).toFixed(2)) : pos.z;
    this.setActorTransformImmediate(this.selectedId, nx, pos.y, nz);
    return { x: nx, y: pos.y, z: nz };
  }

  private setActorTransformImmediate(id: string, x: number, y: number, z: number) {
    const ch = this.characters.get(id);
    if (ch) ch.group.position.set(x, y, z);
    const vh = this.vehicles.get(id);
    if (vh) vh.group.position.set(x, y, z);
    const pr = this.props.get(id);
    if (pr) pr.group.position.set(x, y, z);
    this.syncGizmoTransform();
  }

  private setActorFacingImmediate(id: string, facingDeg: number) {
    const rad = THREE.MathUtils.degToRad(facingDeg);
    const ch = this.characters.get(id);
    if (ch) ch.group.rotation.y = rad;
    const vh = this.vehicles.get(id);
    if (vh) vh.group.rotation.y = rad;
    const pr = this.props.get(id);
    if (pr) pr.group.rotation.y = rad;
  }

  /** Raycasts screen tap to select cast/prop or return ground coordinate. */
  pickAt(clientX: number, clientY: number): { castId: string | null; groundPoint: { x: number; z: number } | null } {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.ndc, this.camera);

    const targets: THREE.Object3D[] = [
      ...[...this.characters.values()].map((c) => c.group),
      ...[...this.vehicles.values()].map((v) => v.group),
      ...[...this.props.values()].map((p) => p.group),
    ];
    const castHits = this.raycaster.intersectObjects(targets, true);
    for (const hit of castHits) {
      let node: THREE.Object3D | null = hit.object;
      while (node) {
        if (typeof node.userData.castId === "string") {
          return { castId: node.userData.castId, groundPoint: null };
        }
        node = node.parent;
      }
    }

    if (this.env) {
      const groundHits = this.raycaster.intersectObject(this.env.ground, false);
      if (groundHits.length > 0) {
        const pt = groundHits[0].point;
        return {
          castId: null,
          groundPoint: {
            x: Number(THREE.MathUtils.clamp(pt.x, -16, 16).toFixed(2)),
            z: Number(THREE.MathUtils.clamp(pt.z, -16, 16).toFixed(2)),
          },
        };
      }
    }
    return { castId: null, groundPoint: null };
  }

  previewLiveEvent(ev: MotionEvent) {
    this.audio.ensure();
    this.executeEvent(ev, true);
  }

  getActorPosition(id: string): { x: number; y: number; z: number } | null {
    const ch = this.characters.get(id);
    if (ch) return { x: ch.group.position.x, y: ch.group.position.y, z: ch.group.position.z };
    const vh = this.vehicles.get(id);
    if (vh) return { x: vh.group.position.x, y: vh.group.position.y, z: vh.group.position.z };
    const pr = this.props.get(id);
    if (pr) return { x: pr.group.position.x, y: pr.group.position.y, z: pr.group.position.z };
    return null;
  }

  /** Renders synchronized WebGL + per-shot 2D overlays/titles/masks + WebAudio into a video file. */
  async recordExport(opts: VideoExportOptions): Promise<Blob> {
    if (!this.scenario) throw new Error("لا يوجد سيناريو للتصدير.");
    if (typeof MediaRecorder === "undefined") {
      throw new Error("المتصفح لا يدعم تسجيل الفيديو المباشر.");
    }
    const supported = getSupportedVideoCodecs();
    const mime =
      (opts.mimeType && MediaRecorder.isTypeSupported(opts.mimeType) ? opts.mimeType : supported[0]?.mime) ?? "";
    if (!mime) throw new Error("لا يوجد مرمّز فيديو مدعوم على هذا المتصفح.");

    const canvas = document.createElement("canvas");
    canvas.width = opts.width;
    canvas.height = opts.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("تعذّر إنشاء طبقة التصدير ثنائية الأبعاد.");

    this.exportCanvas = canvas;
    this.exportCtx = ctx;
    this.exportRangeStart = Math.max(0, opts.startTime);
    this.exportRangeEnd = Math.min(this.duration, Math.max(this.exportRangeStart + 0.5, opts.endTime));
    this.exportOnProgress = opts.onProgress ?? null;

    // Resize internal renderer temporarily to match export aspect cleanly
    const oldAspect = this.camera.aspect;
    this.camera.aspect = opts.width / opts.height;
    this.camera.updateProjectionMatrix();

    const canvasStream = canvas.captureStream(opts.fps);
    const audioStream = this.audio.getRecordStream();
    const combined = new MediaStream([
      ...canvasStream.getVideoTracks(),
      ...(audioStream ? audioStream.getAudioTracks() : []),
    ]);

    this.recordChunks = [];
    this.recordingVideo = true;
    const bitrate = opts.width >= 3840 ? 18_000_000 : opts.width >= 2560 ? 12_000_000 : opts.width >= 1920 ? 8_000_000 : 5_000_000;
    const rec = new MediaRecorder(combined, {
      mimeType: mime,
      videoBitsPerSecond: bitrate,
    });
    this.recorder = rec;

    return new Promise<Blob>((resolve, reject) => {
      this.recordFinish = resolve;
      this.recordAbort = reject;

      rec.ondataavailable = (e) => {
        if (e.data.size > 0) this.recordChunks.push(e.data);
      };
      rec.onerror = () => {
        this.recordChunks = [];
        this.recordFinish = null;
        this.recordAbort = null;
        this.cleanupExport(canvasStream, oldAspect);
        this.emit();
        reject(new Error("تعذّر إكمال تسجيل الفيديو."));
      };
      rec.onstop = () => {
        const blob = new Blob(this.recordChunks, { type: rec.mimeType || mime });
        this.recordChunks = [];
        this.recordFinish = null;
        this.recordAbort = null;
        this.cleanupExport(canvasStream, oldAspect);
        this.emit();
        resolve(blob);
      };

      this.seek(this.exportRangeStart);
      this.speed = 1;
      this.renderExportFrame();
      rec.start(250);
      this.play();
    });
  }

  private renderExportFrame() {
    if (!this.exportCanvas || !this.exportCtx) return;
    const shot = this.getShotAt(this.time);
    const layers: LayerSpec[] = shot?.layers ?? [];
    const activeCaption = this.captions.filter((c) => c.until >= this.time).at(-1)?.text ?? null;
    const fadeAlpha = this.computeTransitionFade(shot);
    compositeFrameToCanvas(
      this.exportCtx,
      this.renderer.domElement,
      this.exportCanvas.width,
      this.exportCanvas.height,
      layers,
      activeCaption,
      fadeAlpha,
    );
    const span = Math.max(0.1, this.exportRangeEnd - this.exportRangeStart);
    const pct = Math.min(99, Math.max(0, Math.round(((this.time - this.exportRangeStart) / span) * 100)));
    this.exportOnProgress?.(pct);
  }

  private cleanupExport(stream: MediaStream, restoreAspect: number) {
    this.recordingVideo = false;
    this.recorder = null;
    this.exportCanvas = null;
    this.exportCtx = null;
    this.exportOnProgress = null;
    stream.getTracks().forEach((t) => t.stop());
    this.camera.aspect = restoreAspect;
    this.camera.updateProjectionMatrix();
  }

  async recordScenarioVideo(): Promise<Blob> {
    const codecs = getSupportedVideoCodecs();
    return this.recordExport({
      width: 1280,
      height: 720,
      fps: 30,
      mimeType: codecs[0]?.mime ?? "video/webm",
      startTime: 0,
      endTime: this.duration,
    });
  }

  cancelVideoExport() {
    this.recordingVideo = false;
    this.pause();
    if (this.recorder && this.recorder.state !== "inactive") {
      this.recorder.stop();
    }
    this.recordAbort?.(new Error("أُلغي التصدير."));
    this.recordFinish = null;
    this.recordAbort = null;
    this.emit();
  }

  private dispatchEventsSilent() {
    if (!this.scenario) return;
    while (
      this.nextEventIdx < this.scenario.events.length &&
      this.scenario.events[this.nextEventIdx].t <= this.time
    ) {
      this.executeEvent(this.scenario.events[this.nextEventIdx], false);
      this.nextEventIdx++;
    }
  }

  private executeEvent(ev: MotionEvent, withAudioAndVfx: boolean) {
    if (ev.type === "move") {
      const ch = this.characters.get(ev.actor);
      if (!ch) return;
      if (ev.emotion) ch.setEmotion(ev.emotion);
      const speed = ev.speed ?? "walk";
      ch.setClip(speed, false);
      this.moves.set(ev.actor, {
        id: ev.actor,
        from: ch.group.position.clone(),
        to: new THREE.Vector3(ev.toX, ch.group.position.y, ev.toZ),
        start: this.time,
        dur: ev.dur,
        kind: "character",
        speed,
        easing: ev.easing,
      });
    } else if (ev.type === "action") {
      const ch = this.characters.get(ev.actor);
      if (!ch) return;
      if (ev.emotion) ch.setEmotion(ev.emotion);
      this.moves.delete(ev.actor);
      ch.setClip(ev.anim, true);
      this.actions.set(ev.actor, {
        id: ev.actor,
        anim: ev.anim,
        until: this.time + ev.dur,
        lookAt: ev.lookAt,
      });
      if (withAudioAndVfx) {
        if (ev.anim === "punch" || ev.anim === "kick") {
          this.audio.playPunchOrKick(ev.anim === "kick");
        } else if (ev.anim === "fire") {
          ch.triggerRecoil();
          this.audio.playGunshot(false);
          const m = ch.getMuzzleWorld();
          this.vfx.spawnMuzzleBlast(m);
        } else if (ev.anim === "fall") {
          this.vfx.spawnFootstepDust(ch.group.position, true);
        } else if (ev.anim === "throw") {
          const aim = ev.lookAt ? this.getActorPosition(ev.lookAt) : null;
          const yaw = ch.group.rotation.y;
          const from = ch.getFocusPoint().add(new THREE.Vector3(0, 0.3, 0));
          const to = aim
            ? new THREE.Vector3(aim.x, 0.2, aim.z)
            : new THREE.Vector3(ch.group.position.x + Math.sin(yaw) * 6.5, 0.2, ch.group.position.z + Math.cos(yaw) * 6.5);
          window.setTimeout(() => {
            if (this.disposed) return;
            this.vfx.spawnThrown(from, to, 0.95, (p) => this.triggerExplosionAt(p));
          }, 420);
        }
      }
    } else if (ev.type === "vehicle_move") {
      const vh = this.vehicles.get(ev.actor);
      if (!vh) return;
      const targetY = ev.toY ?? vh.group.position.y;
      this.moves.set(ev.actor, {
        id: ev.actor,
        from: vh.group.position.clone(),
        to: new THREE.Vector3(ev.toX, targetY, ev.toZ),
        start: this.time,
        dur: ev.dur,
        kind: "vehicle",
        easing: ev.easing,
      });
    } else if (ev.type === "fire") {
      const target = new THREE.Vector3(ev.targetX, 0.35, ev.targetZ);
      const ch = this.characters.get(ev.actor);
      const vh = this.vehicles.get(ev.actor);
      const weapon: WeaponId =
        ev.weapon ?? (vh ? VEHICLES[vh.assetId].defaultWeapon : "rifle");

      if (ch) {
        const dir = target.clone().sub(ch.group.position);
        ch.group.rotation.y = Math.atan2(dir.x, dir.z);
        ch.setClip("fire", true);
        ch.triggerRecoil();
        this.actions.set(ev.actor, { id: ev.actor, anim: "fire", until: this.time + (ev.dur ?? 1.0) });
        if (withAudioAndVfx) {
          const muzzle = ch.getMuzzleWorld();
          for (let b = 0; b < 3; b++) {
            window.setTimeout(() => {
              if (this.disposed) return;
              this.audio.playGunshot(false);
              this.vfx.spawnTracer(
                muzzle,
                target.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.4, 0.5, (Math.random() - 0.5) * 0.4)),
                () => this.vfx.spawnSmoke(target, 0xd8c4a4, 0.55, 0.6, new THREE.Vector3(0, 0.7, 0)),
              );
            }, b * 160);
          }
        }
      } else if (vh && VEHICLES[vh.assetId].armed) {
        vh.aimAtWorld(target);
        vh.triggerRecoil();
        if (withAudioAndVfx) {
          const muzzle = vh.getMuzzleWorld();
          if (weapon === "autocannon") {
            for (let b = 0; b < 5; b++) {
              window.setTimeout(() => {
                if (this.disposed) return;
                vh.triggerRecoil();
                this.audio.playGunshot(true);
                this.vfx.spawnTracer(
                  vh.getMuzzleWorld(),
                  target.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.8, 0.2, (Math.random() - 0.5) * 0.8)),
                  () => {
                    this.vfx.spawnSmoke(target, 0xffaa48, 0.7, 0.5, new THREE.Vector3(0, 0.8, 0));
                  },
                );
              }, b * 140);
            }
          } else if (weapon === "rocket_salvo") {
            for (let r = 0; r < 4; r++) {
              window.setTimeout(() => {
                if (this.disposed) return;
                this.audio.playMissileLaunch(1.1);
                const spread = target.clone().add(
                  new THREE.Vector3((Math.random() - 0.5) * 2.2, 0, (Math.random() - 0.5) * 2.2),
                );
                this.vfx.spawnMissile(vh.getMuzzleWorld(), spread, 1.15, 4.6, (pos) => {
                  this.triggerExplosionAt(pos);
                });
              }, r * 260);
            }
          } else if (weapon === "missile") {
            this.audio.playMissileLaunch(ev.dur ?? 1.25);
            this.shake = Math.max(this.shake, 0.18);
            this.vfx.spawnMissile(muzzle, target, ev.dur ?? 1.25, vh.flying ? 0.6 : 3.2, (pos) => {
              this.triggerExplosionAt(pos);
            });
          } else {
            this.audio.playCannon();
            this.shake = Math.max(this.shake, 0.28);
            this.vfx.spawnMissile(muzzle, target, ev.dur ?? 0.9, 1.4, (pos) => {
              this.triggerExplosionAt(pos);
            });
          }
        }
      }
    } else if (ev.type === "vfx") {
      const pos = new THREE.Vector3(ev.x, 0, ev.z);
      const scale = ev.scale ?? 1;
      const dur = ev.dur ?? 6;
      if (withAudioAndVfx) {
        if (ev.effect === "explosion") {
          this.triggerExplosionAt(pos);
        } else if (ev.effect === "glass_shatter") {
          this.audio.playGlassShatter();
          this.vfx.spawnGlassShatter(pos);
          this.destroyNearbyProps(pos, "glass_wall", 2.8);
        } else if (ev.effect === "crate_smash") {
          this.audio.playPunchOrKick(true);
          this.vfx.spawnCrateSmash(pos);
          this.destroyNearbyProps(pos, "wooden_crate", 2.8);
        } else if (ev.effect === "smoke_screen") {
          this.vfx.spawnSmokeScreen(pos);
        } else if (ev.effect === "fire") {
          this.vfx.spawnFire(pos, dur, scale);
        } else if (ev.effect === "flare") {
          this.audio.playMissileLaunch(0.8);
          this.vfx.spawnFlare(pos);
        } else if (ev.effect === "sparks") {
          this.audio.playGlassShatter();
          this.vfx.spawnSparks(pos, scale);
        } else if (ev.effect === "shockwave") {
          this.audio.playCannon();
          this.vfx.spawnShockwave(pos, scale);
        } else if (ev.effect === "lightning") {
          this.audio.playCannon();
          this.vfx.spawnLightning(pos, scale);
        } else if (ev.effect === "rain_heavy") {
          this.vfx.spawnHeavyRain(pos, scale, dur);
        } else if (ev.effect === "dust_storm") {
          this.vfx.spawnDustStorm(pos, scale, dur);
        } else if (ev.effect === "fog_bank") {
          this.vfx.spawnFogBank(pos, scale, dur);
        }
      } else {
        if (ev.effect === "glass_shatter") this.destroyNearbyProps(pos, "glass_wall", 2.8);
        if (ev.effect === "crate_smash") this.destroyNearbyProps(pos, "wooden_crate", 2.8);
      }
    } else if (ev.type === "camera") {
      this.cameraMode = ev.mode;
      this.cameraTargetId = ev.target ?? this.cameraTargetId;
      this.cameraStart = this.time;
      this.cameraDur = ev.dur;
      if (ev.focalLength) this.shotFocalLength = ev.focalLength;
    } else if (ev.type === "music") {
      if (withAudioAndVfx) {
        this.audio.setMusic(ev.track, ev.volume ?? 0.45, ev.fade ?? 1.2);
      }
    } else if (ev.type === "caption") {
      this.captions.push({ text: ev.text, until: this.time + ev.dur });
    }
  }

  private triggerExplosionAt(pos: THREE.Vector3) {
    this.audio.playExplosion();
    this.vfx.spawnExplosion(pos);
    this.shake = Math.max(this.shake, 0.62);
    for (const p of this.props.values()) {
      if (p.intact && PROPS[p.assetId].destructible && p.group.position.distanceTo(pos) < 3.4) {
        p.setIntact(false);
        if (p.assetId === "glass_wall") {
          this.audio.playGlassShatter();
          this.vfx.spawnGlassShatter(p.group.position);
        } else if (p.assetId !== "fuel_barrel") {
          this.vfx.spawnCrateSmash(p.group.position);
        }
      }
    }
  }

  private destroyNearbyProps(pos: THREE.Vector3, asset: PropAssetId, radius: number) {
    for (const p of this.props.values()) {
      if (p.intact && p.assetId === asset && p.group.position.distanceTo(pos) <= radius) {
        p.setIntact(false);
      }
    }
  }

  private updateActiveKinematics(dt: number, timeSec: number, emitVfx: boolean) {
    for (const [id, mv] of [...this.moves.entries()]) {
      const u = THREE.MathUtils.clamp((this.time - mv.start) / Math.max(0.05, mv.dur), 0, 1);
      const e = applyEasing(u, mv.easing);
      if (mv.kind === "character") {
        const ch = this.characters.get(id);
        if (ch) {
          ch.group.position.lerpVectors(mv.from, mv.to, e);
          const dir = mv.to.clone().sub(mv.from);
          dir.y = 0;
          if (dir.lengthSq() > 0.001) {
            const targetYaw = Math.atan2(dir.x, dir.z);
            let diff = targetYaw - ch.group.rotation.y;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            ch.group.rotation.y += diff * Math.min(1, dt * 8);
          }
          if (u >= 1) {
            this.moves.delete(id);
            if (!this.actions.has(id)) ch.setClip("idle", false);
          }
        }
      } else {
        const vh = this.vehicles.get(id);
        if (vh) {
          vh.group.position.lerpVectors(mv.from, mv.to, e);
          const dir = mv.to.clone().sub(mv.from);
          dir.y = 0;
          if (dir.lengthSq() > 0.001) {
            const targetYaw = Math.atan2(dir.x, dir.z);
            let diff = targetYaw - vh.group.rotation.y;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            vh.group.rotation.y += diff * Math.min(1, dt * 5);
          }
          if (emitVfx && !vh.flying && Math.random() < dt * 9) {
            this.vfx.spawnSmoke(
              vh.group.position.clone().setY(0.28),
              0xbca98e,
              0.85,
              1.1,
              new THREE.Vector3(0, 0.5, 0),
              0.9,
            );
          }
          if (u >= 1) this.moves.delete(id);
        }
      }
    }

    for (const [id, act] of [...this.actions.entries()]) {
      const ch = this.characters.get(id);
      if (!ch) continue;
      if (act.lookAt) {
        const otherPos = this.getActorPosition(act.lookAt);
        if (otherPos) {
          const dirX = otherPos.x - ch.group.position.x;
          const dirZ = otherPos.z - ch.group.position.z;
          const targetYaw = Math.atan2(dirX, dirZ);
          let diff = targetYaw - ch.group.rotation.y;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          ch.group.rotation.y += diff * Math.min(1, dt * 8);
        }
      }
      if (this.time >= act.until && act.anim !== "fall" && act.anim !== "crouch") {
        this.actions.delete(id);
        if (!this.moves.has(id)) ch.setClip("idle", false);
      }
    }

    for (const ch of this.characters.values()) {
      ch.update(
        dt,
        timeSec,
        emitVfx
          ? (pos, running) => {
              this.vfx.spawnFootstepDust(pos, running);
              if (this.playing) this.audio.playFootstep(running);
            }
          : undefined,
      );
    }
    for (const vh of this.vehicles.values()) vh.update(dt, timeSec);
    for (const pr of this.props.values()) pr.update(timeSec);
    this.syncGizmoTransform();
  }

  private getTargetFocus(): THREE.Vector3 {
    if (this.cameraTargetId) {
      const ch = this.characters.get(this.cameraTargetId);
      if (ch) return ch.getFocusPoint();
      const vh = this.vehicles.get(this.cameraTargetId);
      if (vh) return vh.getFocusPoint();
      const pr = this.props.get(this.cameraTargetId);
      if (pr) return pr.group.position.clone().setY(1.2);
    }
    return new THREE.Vector3(0, 1.3, 0);
  }

  private getTargetYaw(): number {
    if (this.cameraTargetId) {
      const ch = this.characters.get(this.cameraTargetId);
      if (ch) return ch.group.rotation.y;
      const vh = this.vehicles.get(this.cameraTargetId);
      if (vh) return vh.group.rotation.y;
    }
    return 0;
  }

  private getPartnerFocus(focus: THREE.Vector3): THREE.Vector3 {
    let best: THREE.Vector3 | null = null;
    let bestDist = Infinity;
    for (const [id, ch] of this.characters) {
      if (id === this.cameraTargetId) continue;
      const p = ch.getFocusPoint();
      const d = p.distanceTo(focus);
      if (d < bestDist) {
        bestDist = d;
        best = p;
      }
    }
    return best ?? focus.clone().add(new THREE.Vector3(2.4, 0, 0));
  }

  private evaluateCameraKeyframes(): { pos: THREE.Vector3; look: THREE.Vector3; fov: number } | null {
    const keys = this.scenario?.cameraKeys;
    if (!keys || keys.length === 0 || !this.playing) return null;
    const sorted = [...keys].sort((a, b) => a.t - b.t);
    if (this.time <= sorted[0].t) {
      const k = sorted[0];
      return {
        pos: new THREE.Vector3(k.x, k.y, k.z),
        look: new THREE.Vector3(k.lookX, k.lookY, k.lookZ),
        fov: focalLengthToFov(k.focalLength),
      };
    }
    const last = sorted[sorted.length - 1];
    if (this.time >= last.t) {
      return {
        pos: new THREE.Vector3(last.x, last.y, last.z),
        look: new THREE.Vector3(last.lookX, last.lookY, last.lookZ),
        fov: focalLengthToFov(last.focalLength),
      };
    }
    for (let i = 0; i < sorted.length - 1; i++) {
      const a = sorted[i];
      const b = sorted[i + 1];
      if (this.time >= a.t && this.time <= b.t) {
        const raw = (this.time - a.t) / Math.max(0.01, b.t - a.t);
        const e = applyEasing(raw, b.easing);
        return {
          pos: new THREE.Vector3(
            THREE.MathUtils.lerp(a.x, b.x, e),
            THREE.MathUtils.lerp(a.y, b.y, e),
            THREE.MathUtils.lerp(a.z, b.z, e),
          ),
          look: new THREE.Vector3(
            THREE.MathUtils.lerp(a.lookX, b.lookX, e),
            THREE.MathUtils.lerp(a.lookY, b.lookY, e),
            THREE.MathUtils.lerp(a.lookZ, b.lookZ, e),
          ),
          fov: focalLengthToFov(THREE.MathUtils.lerp(a.focalLength, b.focalLength, e)),
        };
      }
    }
    return null;
  }

  private updateCamera(dt: number, timeSec: number, instant = false) {
    const kf = this.evaluateCameraKeyframes();
    const desiredPos = new THREE.Vector3();
    const desiredLook = new THREE.Vector3();
    let roll = 0;
    let fov = focalLengthToFov(this.shotFocalLength);

    if (kf && this.cameraMode !== "free_orbit") {
      desiredPos.copy(kf.pos);
      desiredLook.copy(kf.look);
      fov = kf.fov;
    } else {
      const focus = this.getTargetFocus();
      desiredLook.copy(focus);
      const u = THREE.MathUtils.clamp((this.time - this.cameraStart) / Math.max(0.25, this.cameraDur), 0, 1);
      const e = u * u * (3 - 2 * u);

      switch (this.cameraMode) {
        case "free_orbit": {
          desiredLook.copy(this.orbitCenter);
          const horiz = Math.cos(this.orbitPitch) * this.orbitDist;
          desiredPos.set(
            desiredLook.x + Math.sin(this.orbitYaw) * horiz,
            desiredLook.y + Math.sin(this.orbitPitch) * this.orbitDist,
            desiredLook.z + Math.cos(this.orbitYaw) * horiz,
          );
          break;
        }
        case "establishing":
          desiredPos.set(focus.x + THREE.MathUtils.lerp(-5.5, 2.8, e), THREE.MathUtils.lerp(5.8, 3.6, e), focus.z + THREE.MathUtils.lerp(13.5, 9.2, e));
          break;
        case "follow_smooth":
          desiredPos.set(focus.x - 2.6, focus.y + 1.6, focus.z + 5.8);
          break;
        case "close_up":
          desiredPos.set(focus.x + THREE.MathUtils.lerp(1.4, 0.7, e), focus.y + 0.15, focus.z + THREE.MathUtils.lerp(2.7, 1.75, e));
          break;
        case "over_shoulder":
          desiredPos.set(focus.x - 1.5, focus.y + 0.35, focus.z + 2.1);
          desiredLook.set(focus.x + 1.6, focus.y - 0.05, focus.z - 1.5);
          break;
        case "low_hero":
          desiredPos.set(focus.x + 2.2, 0.75, focus.z + 4.4);
          desiredLook.y = focus.y + 0.4;
          break;
        case "crane_rise":
          desiredPos.set(focus.x + THREE.MathUtils.lerp(1.5, -2.5, e), THREE.MathUtils.lerp(2.4, 11.5, e), focus.z + THREE.MathUtils.lerp(6.5, 13.5, e));
          break;
        case "orbit_dramatic": {
          const ang = 0.6 + e * Math.PI * 1.15;
          desiredPos.set(focus.x + Math.sin(ang) * 6.2, focus.y + 1.5, focus.z + Math.cos(ang) * 6.2);
          break;
        }
        case "handheld_action":
          desiredPos.set(
            focus.x + 2.6 + Math.sin(timeSec * 3.1) * 0.24,
            focus.y + 0.65 + Math.cos(timeSec * 2.7) * 0.18,
            focus.z + 5.4 + Math.sin(timeSec * 2.2) * 0.2,
          );
          roll = Math.sin(timeSec * 2.4) * 0.035;
          break;
        case "top_tactical":
          desiredPos.set(focus.x + THREE.MathUtils.lerp(-2, 2, e), 15.5, focus.z + 8.5);
          break;
        case "dolly_track":
          desiredPos.set(focus.x + THREE.MathUtils.lerp(-4.5, 4.5, e), focus.y + 1.4, focus.z + 6.4);
          break;
        case "pull_back":
          desiredPos.set(focus.x + 0.6, focus.y + THREE.MathUtils.lerp(0.3, 3.2, e), focus.z + THREE.MathUtils.lerp(2.2, 12.5, e));
          break;
        case "push_in":
          desiredPos.set(focus.x + 0.4, focus.y + THREE.MathUtils.lerp(1.8, 0.2, e), focus.z + THREE.MathUtils.lerp(10.5, 2.4, e));
          break;
        case "whip_pan":
          desiredPos.set(focus.x + 1.2, focus.y + 0.6, focus.z + 5.2);
          desiredLook.x += Math.sin((1 - e) * 2.2) * 9 * (1 - e);
          break;
        case "birds_eye": {
          const ang = e * Math.PI * 0.9;
          desiredPos.set(focus.x + Math.sin(ang) * 1.5, 19, focus.z + Math.cos(ang) * 1.5);
          break;
        }
        case "ground_level":
          desiredPos.set(focus.x + THREE.MathUtils.lerp(-2.6, 1.2, e), 0.22, focus.z + 3.4);
          desiredLook.y = Math.max(0.5, focus.y - 0.5);
          break;
        case "pov": {
          const yaw = this.getTargetYaw();
          desiredPos.set(focus.x + Math.sin(yaw) * 0.24, focus.y + 0.2, focus.z + Math.cos(yaw) * 0.24);
          desiredLook.set(focus.x + Math.sin(yaw) * 8, focus.y - 0.1, focus.z + Math.cos(yaw) * 8);
          fov = 62;
          break;
        }
        case "two_shot": {
          const partner = this.getPartnerFocus(focus);
          const mid = focus.clone().add(partner).multiplyScalar(0.5);
          const dx = partner.x - focus.x;
          const dz = partner.z - focus.z;
          const len = Math.hypot(dx, dz) || 1;
          const side = dx >= 0 ? 1 : -1;
          const reach = Math.max(2.4, len) * 1.25 + 1.6;
          desiredPos.set(mid.x - (dz / len) * reach * side, mid.y + 0.35, mid.z + (dx / len) * reach * side);
          desiredLook.copy(mid);
          break;
        }
        case "vertigo":
          desiredPos.set(focus.x + 0.5, focus.y + 0.2, focus.z + THREE.MathUtils.lerp(9, 2.6, e));
          fov = THREE.MathUtils.lerp(24, 74, e);
          break;
        case "rear_follow": {
          const yaw = this.getTargetYaw();
          desiredPos.set(focus.x - Math.sin(yaw) * 4.6, focus.y + 1.3, focus.z - Math.cos(yaw) * 4.6);
          break;
        }
        case "side_profile":
          desiredPos.set(focus.x + 5.4, focus.y + 0.1, focus.z + 0.2);
          break;
        case "dutch_tension":
          desiredPos.set(focus.x + 2.8, focus.y + 0.9, focus.z + 4.6);
          roll = 0.21;
          break;
      }
    }

    const activeShot = this.getShotAt(this.time);
    const shotShake = activeShot?.camera.shake ?? 0;
    const totalShake = Math.max(this.shake, shotShake * 0.35);

    if (totalShake > 0.005) {
      desiredPos.x += (Math.random() - 0.5) * totalShake * 1.1;
      desiredPos.y += (Math.random() - 0.5) * totalShake * 0.9;
      desiredPos.z += (Math.random() - 0.5) * totalShake * 1.1;
    }

    if (instant || this.cameraMode === "free_orbit") {
      this.camera.position.copy(desiredPos);
    } else {
      this.camera.position.lerp(desiredPos, 1 - Math.exp(-4.5 * dt));
    }
    this.camera.lookAt(desiredLook);
    if (roll !== 0) this.camera.rotation.z += roll;
    if (Math.abs(this.camera.fov - (fov + this.baseFovOffset)) > 0.05) {
      this.camera.fov += (fov + this.baseFovOffset - this.camera.fov) * (instant ? 1 : Math.min(1, dt * 5));
      this.camera.updateProjectionMatrix();
    }
  }

  private step(dt: number, wallTime: number) {
    this.shake = Math.max(0, this.shake - dt * 1.15);
    this.env?.update(dt, wallTime);

    if (this.playing && this.scenario) {
      this.time += dt * this.speed;

      while (
        this.nextEventIdx < this.scenario.events.length &&
        this.scenario.events[this.nextEventIdx].t <= this.time
      ) {
        this.executeEvent(this.scenario.events[this.nextEventIdx], true);
        this.nextEventIdx++;
      }

      // Trigger imported local audio clips (voiceover, sfx, ambience, music)
      for (const clip of this.scenario.audioClips ?? []) {
        if (!this.firedAudioClipIds.has(clip.id) && this.time >= clip.t && this.time < clip.t + 0.35) {
          this.firedAudioClipIds.add(clip.id);
          void this.audio.playAudioClip(clip);
        }
      }

      // Auto-switch active shot look when playhead crosses into another shot
      const shot = this.getShotAt(this.time);
      if (shot && shot.id !== this.appliedShotKey) {
        this.appliedShotKey = shot.id;
        this.applyShotLook(shot);
      }

      // Handle Loop In/Out or Export end
      const settings = this.scenario.settings;
      if (this.recordingVideo && this.time >= this.exportRangeEnd) {
        this.time = this.exportRangeEnd;
        this.playing = false;
        this.audio.stopMusic(0.4);
        this.audio.stopAllClips();
        if (this.recorder && this.recorder.state === "recording") {
          this.recorder.stop();
        }
        this.emit();
      } else if (!this.recordingVideo && settings?.loopEnabled && this.time >= settings.loopEnd) {
        this.seek(settings.loopStart);
        this.play();
      } else if (this.time >= this.duration) {
        this.time = this.duration;
        this.playing = false;
        this.audio.stopMusic(0.6);
        this.audio.stopAllClips();
        if (this.recordingVideo && this.recorder && this.recorder.state === "recording") {
          this.recorder.stop();
        }
        this.emit();
      }
    }

    this.updateActiveKinematics(dt, wallTime, true);
    this.vfx.update(dt);
    this.updateCamera(dt, wallTime, false);
  }

  private emit() {
    const activeCaption = this.captions.filter((c) => c.until >= this.time).at(-1)?.text ?? null;
    const shot = this.getShotAt(this.time);
    const span = Math.max(0.1, this.exportRangeEnd - this.exportRangeStart);
    this.onSnapshot({
      time: this.time,
      duration: this.duration,
      playing: this.playing,
      caption: activeCaption,
      cameraMode: this.cameraMode,
      selectedId: this.selectedId,
      activeShotId: shot?.id ?? this.activeShotId,
      recordingVideo: this.recordingVideo,
      exportProgress:
        this.recordingVideo ? Math.min(99, Math.round(((this.time - this.exportRangeStart) / span) * 100)) : 0,
      transitionFade: this.computeTransitionFade(shot),
    });
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.resizeObserver.disconnect();
    this.audio.dispose();
    this.clearStage();
    this.env?.dispose();
    this.vfx.dispose();
    this.lighting.dispose();
    this.tex.dispose();
    this.envRt?.dispose();
    this.pmrem.dispose();
    this.pipeline.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
