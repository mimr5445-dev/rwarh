import * as THREE from "three";
import {
  CANONICAL_SKELETON,
  arrayToQuat,
  fitRotationsFromPositions,
  jointIndex,
  quatToArray,
  type SkeletonDef,
} from "./skeleton";
import {
  bvhToMotion,
  createMotionAsset,
  parseMotionJson,
  validateMotionAsset,
  type MotionAsset,
} from "./format";

/**
 * Inference backend architecture.
 *
 * The rest of the studio (retargeting, correction, playback, export) depends
 * only on the MotionAsset format — never on a specific model. Backends:
 *
 * 1. `mediapipe-pose` (on-device, default): MediaPipe PoseLandmarker
 *    (BlazePose) running in the browser via WebGL/GPU delegate or WASM CPU.
 *    Gives 33 landmarks (2D + metric world landmarks centred on the hips).
 *    We lift those to canonical joint rotations with a geometric fit.
 *    HONEST LIMIT: this is a 2.5D landmark lifting, not a learned temporal
 *    SMPL reconstruction. Root depth/travel and twist are estimated. It is
 *    NOT equivalent to FlowHMR/ExMR/GVHMR (see docs/MOCAP-FEASIBILITY.md).
 * 2. `external-gpu` (opt-in only): user-configured local/LAN endpoint running
 *    the RGB MoCap CLI worker (tools/mocap-bridge). The video is sent only
 *    when the user explicitly enables this backend and presses reconstruct.
 *    Returns BVH (or a ready rws2-motion JSON).
 * 3. `bvh-file`: import an existing BVH from any mocap tool.
 */

export interface BackendProgress {
  phase: string;
  percent: number;
  framesDone: number;
  framesTotal: number;
  message?: string;
}

export interface ReconstructRequest {
  videoBlob: Blob;
  fileName: string;
  videoMeta: { width: number; height: number; duration: number; fps: number };
  trim: { inSec: number; outSec: number };
  targetFps: number;
  personIndex: number;
  modelId: string;
  /** only for external backend, and only when the user enabled it */
  endpoint?: string;
  signal: AbortSignal;
  onProgress: (p: BackendProgress) => void;
}

export interface BackendAvailability {
  available: boolean;
  detail: string;
}

export interface InferenceBackend {
  id: string;
  name: string;
  /** what this backend really is (shown in the UI, no marketing) */
  honesty: string;
  isAvailable(req?: Partial<ReconstructRequest>): Promise<BackendAvailability>;
  reconstruct(req: ReconstructRequest): Promise<MotionAsset>;
}

/* ---------------------------------------------------------- landmarks -- */

export interface LandmarkPoint {
  x: number;
  y: number;
  z: number;
  visibility?: number;
}

export interface LandmarkFrame {
  /** 33 MediaPipe world landmarks (metric, hip-centred) */
  world: LandmarkPoint[];
  /** 33 MediaPipe image landmarks (normalized 0..1) */
  image: LandmarkPoint[];
  /** seconds from trim start */
  t: number;
}

/**
 * MediaPipe world landmarks -> canonical frame.
 * MediaPipe world space: origin at hip centre, +X to the image right,
 * +Y down, +Z away from the camera (verified empirically, see
 * docs/MOCAP-VALIDATION.md). Canonical: +X = character left, +Y up,
 * +Z = character forward (toward a viewer in front of the character).
 * For a character facing the camera this is exactly (-x, -y, -z).
 */
export function mediapipeWorldToCanonical(p: LandmarkPoint): THREE.Vector3 {
  return new THREE.Vector3(-p.x, -p.y, -p.z);
}

const MP = {
  nose: 0,
  leftEar: 7,
  rightEar: 8,
  leftShoulder: 11,
  rightShoulder: 12,
  leftElbow: 13,
  rightElbow: 14,
  leftWrist: 15,
  rightWrist: 16,
  leftPinky: 17,
  rightPinky: 18,
  leftIndex: 19,
  rightIndex: 20,
  leftMiddle: 21,
  rightMiddle: 22,
  leftHip: 23,
  rightHip: 24,
  leftKnee: 25,
  rightKnee: 26,
  leftAnkle: 27,
  rightAnkle: 28,
  leftHeel: 29,
  rightHeel: 30,
  leftFootIndex: 31,
  rightFootIndex: 32,
};

function medianOf(values: number[]): number {
  if (!values.length) return 0;
  const s = [...values].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}

function medianFilterSeries(values: number[], window = 5): number[] {
  const half = Math.floor(window / 2);
  return values.map((_, i) => {
    const slice = values.slice(Math.max(0, i - half), Math.min(values.length, i + half + 1));
    return medianOf(slice);
  });
}

interface CanonicalFramePoints {
  positions: Map<string, THREE.Vector3>;
  extra: Map<string, THREE.Vector3>;
  basisHints: Record<string, { x: THREE.Vector3; up: THREE.Vector3 }>;
  confidence: Map<string, number>;
  pelvisHeight: number;
  imageHipCenterX: number;
  imageHeight: number;
}

function landmarksFrameToCanonical(frame: LandmarkFrame): CanonicalFramePoints {
  const W = (i: number) => mediapipeWorldToCanonical(frame.world[i] ?? { x: 0, y: 0, z: 0 });
  const vis = (i: number) => frame.image[i]?.visibility ?? frame.world[i]?.visibility ?? 1;
  const midHip = W(MP.leftHip).add(W(MP.rightHip)).multiplyScalar(0.5);
  const midShoulder = W(MP.leftShoulder).add(W(MP.rightShoulder)).multiplyScalar(0.5);
  const spine = midHip.clone().lerp(midShoulder, 0.38);
  const chest = midHip.clone().lerp(midShoulder, 0.72);
  const nose = W(MP.nose);
  const midEar = W(MP.leftEar).add(W(MP.rightEar)).multiplyScalar(0.5);
  const neck = midShoulder.clone().lerp(nose, 0.18);
  const head = midEar.clone().lerp(nose, 0.45);
  const clavL = chest.clone().lerp(W(MP.leftShoulder), 0.5);
  const clavR = chest.clone().lerp(W(MP.rightShoulder), 0.5);

  const positions = new Map<string, THREE.Vector3>([
    ["pelvis", midHip.clone()],
    ["spine", spine],
    ["chest", chest],
    ["neck", neck],
    ["head", head],
    ["clavicleL", clavL],
    ["upperArmL", W(MP.leftShoulder)],
    ["forearmL", W(MP.leftElbow)],
    ["handL", W(MP.leftWrist)],
    ["clavicleR", clavR],
    ["upperArmR", W(MP.rightShoulder)],
    ["forearmR", W(MP.rightElbow)],
    ["handR", W(MP.rightWrist)],
    ["thighL", W(MP.leftHip)],
    ["shinL", W(MP.leftKnee)],
    ["footL", W(MP.leftAnkle)],
    ["toeL", W(MP.leftFootIndex)],
    ["thighR", W(MP.rightHip)],
    ["shinR", W(MP.rightKnee)],
    ["footR", W(MP.rightAnkle)],
    ["toeR", W(MP.rightFootIndex)],
  ]);
  const handTipL = W(MP.leftPinky).add(W(MP.leftIndex)).add(W(MP.leftMiddle)).multiplyScalar(1 / 3);
  const handTipR = W(MP.rightPinky).add(W(MP.rightIndex)).add(W(MP.rightMiddle)).multiplyScalar(1 / 3);
  const extra = new Map<string, THREE.Vector3>([
    ["handL_tip", handTipL],
    ["handR_tip", handTipR],
    ["head_tip", nose.clone().add(nose.clone().sub(midEar))],
  ]);

  const avgVis = (...idx: number[]) => idx.reduce((a, i) => a + vis(i), 0) / idx.length;
  const confidence = new Map<string, number>([
    ["pelvis", avgVis(MP.leftHip, MP.rightHip)],
    ["spine", avgVis(MP.leftHip, MP.rightHip, MP.leftShoulder, MP.rightShoulder)],
    ["chest", avgVis(MP.leftShoulder, MP.rightShoulder)],
    ["neck", avgVis(MP.leftShoulder, MP.rightShoulder, MP.nose)],
    ["head", avgVis(MP.nose, MP.leftEar, MP.rightEar)],
    ["clavicleL", avgVis(MP.leftShoulder)],
    ["upperArmL", vis(MP.leftShoulder)],
    ["forearmL", vis(MP.leftElbow)],
    ["handL", vis(MP.leftWrist)],
    ["clavicleR", avgVis(MP.rightShoulder)],
    ["upperArmR", vis(MP.rightShoulder)],
    ["forearmR", vis(MP.rightElbow)],
    ["handR", vis(MP.rightWrist)],
    ["thighL", vis(MP.leftHip)],
    ["shinL", vis(MP.leftKnee)],
    ["footL", vis(MP.leftAnkle)],
    ["toeL", vis(MP.leftFootIndex)],
    ["thighR", vis(MP.rightHip)],
    ["shinR", vis(MP.rightKnee)],
    ["footR", vis(MP.rightAnkle)],
    ["toeR", vis(MP.rightFootIndex)],
  ]);

  const basisHints: CanonicalFramePoints["basisHints"] = {
    pelvis: {
      x: positions.get("thighL")!.clone().sub(positions.get("thighR")!),
      up: spine.clone().sub(midHip),
    },
    chest: {
      x: W(MP.leftShoulder).sub(W(MP.rightShoulder)),
      up: neck.clone().sub(chest),
    },
    head: {
      x: W(MP.leftEar).sub(W(MP.rightEar)),
      up: head.clone().sub(neck),
    },
  };

  // Pelvis height above the lowest ankle (world landmarks are hip-centred).
  const ankleRelY = Math.min(
    vis(MP.leftAnkle) > 0.3 ? W(MP.leftAnkle).y : 0,
    vis(MP.rightAnkle) > 0.3 ? W(MP.rightAnkle).y : 0,
    0,
  );
  const pelvisHeight = THREE.MathUtils.clamp(-ankleRelY, 0.3, 1.2);

  const imgHipX = ((frame.image[MP.leftHip]?.x ?? 0.5) + (frame.image[MP.rightHip]?.x ?? 0.5)) / 2;
  const coreIdx = [MP.nose, MP.leftShoulder, MP.rightShoulder, MP.leftHip, MP.rightHip, MP.leftAnkle, MP.rightAnkle];
  const ys = coreIdx.map((i) => frame.image[i]?.y ?? 0.5);
  const imageHeight = Math.max(0.05, Math.max(...ys) - Math.min(...ys));

  return { positions, extra, basisHints, confidence, pelvisHeight, imageHipCenterX: imgHipX, imageHeight };
}

/** Interpolate low-visibility joint positions across time (occlusion fill). */
function fillOccludedFrames(canonical: CanonicalFramePoints[]): void {
  const names = [...(canonical[0]?.positions.keys() ?? [])];
  for (const name of names) {
    const isGood = (i: number) => (canonical[i].confidence.get(name) ?? 1) >= 0.25;
    for (let i = 0; i < canonical.length; i++) {
      if (isGood(i)) continue;
      let prev = -1;
      for (let j = i - 1; j >= 0; j--) if (isGood(j)) { prev = j; break; }
      let next = -1;
      for (let j = i + 1; j < canonical.length; j++) if (isGood(j)) { next = j; break; }
      const target = canonical[i].positions.get(name);
      if (!target) continue;
      if (prev >= 0 && next >= 0) {
        const a = canonical[prev].positions.get(name)!;
        const b = canonical[next].positions.get(name)!;
        target.copy(a).lerp(b, (i - prev) / (next - prev));
      } else if (prev >= 0) {
        target.copy(canonical[prev].positions.get(name)!);
      } else if (next >= 0) {
        target.copy(canonical[next].positions.get(name)!);
      }
    }
  }
}

export interface LandmarksToMotionMeta {
  name: string;
  fps: number;
  video?: MotionAsset["source"]["video"];
  trim?: { inSec: number; outSec: number };
  modelNotes?: string;
}

/**
 * Pure lifting: MediaPipe landmark frames -> canonical-skeleton MotionAsset.
 * Exported separately from the browser backend so it can be unit-tested with
 * synthetic landmarks and with landmarks extracted by the Python tool
 * (tools/mediapipe_landmarks.py) from a real video.
 */
export function landmarksToMotion(landmarkFrames: LandmarkFrame[], meta: LandmarksToMotionMeta): MotionAsset {
  if (landmarkFrames.length < 2) throw new Error("Pose estimation returned fewer than 2 usable frames");
  const canonical = landmarkFrames.map(landmarksFrameToCanonical);
  fillOccludedFrames(canonical);

  // Person-scale estimates (medians over the clip).
  const heights = canonical.map((c) => {
    const head = c.positions.get("head");
    const ankleL = c.positions.get("footL");
    const ankleR = c.positions.get("footR");
    if (!head || !ankleL || !ankleR) return 0;
    return head.distanceTo(new THREE.Vector3(0, Math.min(ankleL.y, ankleR.y), 0)) + 0.25;
  });
  const personHeight = medianOf(heights.filter((h) => h > 0.5)) || 1.7;
  const legScale = personHeight / 1.72; // canonical figure ≈1.72 m with head top
  const skeleton: SkeletonDef = {
    id: CANONICAL_SKELETON.id,
    joints: CANONICAL_SKELETON.joints.map((j) => ({
      ...j,
      restOffset: [j.restOffset[0] * legScale, j.restOffset[1] * legScale, j.restOffset[2] * legScale] as [
        number, number, number,
      ],
    })),
  };

  const metersPerImageUnit = medianOf(canonical.map((c) => personHeight / Math.max(0.1, c.imageHeight)));
  const smoothedPelvisH = medianFilterSeries(canonical.map((c) => c.pelvisHeight), 5);
  const smoothedHipX = medianFilterSeries(canonical.map((c) => c.imageHipCenterX), 5);
  const aspect = meta.video ? meta.video.width / Math.max(1, meta.video.height) : 16 / 9;

  // Temporal continuity limiter: landmark flips (e.g. wrist pointing at the
  // camera) can make the shortest-arc fit snap >90° in one frame. Clamp the
  // per-frame local rotation step to a generous physical bound scaled by fps
  // (50°/frame at 30fps ≈ 1500°/s); the correction pipeline's Gaussian
  // smoothing removes the remaining jitter. This bounds — never hides — the
  // estimate's discontinuities.
  const maxStepRad = THREE.MathUtils.degToRad(50 * (30 / meta.fps));
  let prevLocals: THREE.Quaternion[] | null = null;
  const frames = canonical.map((c, i) => {
    const locals = fitRotationsFromPositions(skeleton, c.positions, {
      extraPoints: c.extra,
      basisHints: c.basisHints,
    });
    if (prevLocals) {
      locals.forEach((q, j) => {
        const prev = prevLocals![j];
        const angle = prev.angleTo(q);
        if (angle > maxStepRad) q.copy(prev).slerp(q, maxStepRad / angle);
      });
    }
    prevLocals = locals.map((q) => q.clone());
    const rootIdx = jointIndex(skeleton, "pelvis");
    // Root world position: hips are the origin of MP world space, so height
    // comes from ankle-relative geometry and XZ from the 2D hip centre.
    // Depth (Z) travel is not recoverable from single-view landmarks and is
    // held at 0 — documented limitation of this backend.
    // Image-right is canonical +X in camera space (see axis note above).
    const rootX = (smoothedHipX[i] - 0.5) * metersPerImageUnit * aspect;
    const root = new THREE.Vector3(rootX, smoothedPelvisH[i] * legScale + 0.03, 0);
    const conf = CANONICAL_SKELETON.joints.map((j) => THREE.MathUtils.clamp(c.confidence.get(j.name) ?? 1, 0, 1));
    return {
      t: landmarkFrames[i].t,
      root: [root.x, root.y, root.z] as [number, number, number],
      rootQ: quatToArray(locals[rootIdx]) as [number, number, number, number],
      q: locals.map((q) => quatToArray(q)),
      c: conf,
    };
  });
  void arrayToQuat;

  return createMotionAsset({
    name: meta.name,
    source: {
      kind: "mediapipe-pose",
      video: meta.video,
      trim: meta.trim,
      model: {
        backend: "mediapipe-pose",
        modelId: "pose_landmarker_full (BlazePose)",
        modelVersion: "tasks-vision 0.10.14",
        notes:
          meta.modelNotes ??
          "2.5D landmark lifting fitted to the canonical skeleton. NOT a learned SMPL/GVHMR reconstruction: root depth held at 0, twist is minimal-rotation.",
      },
    },
    fps: meta.fps,
    skeleton,
    frames,
    provenance: [`Lifted from ${landmarkFrames.length} MediaPipe Pose frames at ${meta.fps} fps`],
  });
}

/* ------------------------------------------------- MediaPipe (browser) -- */

const MEDIAPIPE_VERSION = "0.10.14";
const MEDIAPIPE_BUNDLE_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MEDIAPIPE_VERSION}/vision_bundle.mjs`;
const MEDIAPIPE_WASM_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MEDIAPIPE_VERSION}/wasm`;
const POSE_MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task";
const POSE_MODEL_LITE_URL =
  "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";

interface PoseLandmarkerLike {
  detectForVideo(source: HTMLCanvasElement | HTMLVideoElement, timestampMs: number): {
    landmarks?: LandmarkPoint[][];
    worldLandmarks?: LandmarkPoint[][];
  };
  close?: () => void;
}

async function loadPoseLandmarker(delegate: "GPU" | "CPU", lite: boolean): Promise<PoseLandmarkerLike> {
  const mod = (await import(/* webpackIgnore: true */ MEDIAPIPE_BUNDLE_URL)) as {
    FilesetVision: { setWasmPath(p: string): void };
    PoseLandmarker: {
      createFromOptions(vision: unknown, options: unknown): Promise<PoseLandmarkerLike>;
    };
  };
  mod.FilesetVision.setWasmPath(MEDIAPIPE_WASM_URL);
  return mod.PoseLandmarker.createFromOptions(mod.FilesetVision, {
    baseOptions: {
      modelAssetPath: lite ? POSE_MODEL_LITE_URL : POSE_MODEL_URL,
      delegate,
    },
    runningMode: "VIDEO",
    numPoses: 1,
    minPoseDetectionConfidence: 0.5,
    minPosePresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
  });
}

function seekVideo(video: HTMLVideoElement, timeSec: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const onSeeked = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error("Video seek failed during frame extraction"));
    };
    const onAbort = () => {
      cleanup();
      reject(new DOMException("Aborted", "AbortError"));
    };
    const cleanup = () => {
      video.removeEventListener("seeked", onSeeked);
      video.removeEventListener("error", onError);
      signal.removeEventListener("abort", onAbort);
    };
    signal.addEventListener("abort", onAbort);
    video.addEventListener("seeked", onSeeked);
    video.addEventListener("error", onError);
    video.currentTime = timeSec;
    // Some browsers fire seeked before listener attach if already there; the
    // assignment above is async in practice, but guard with readyState check.
    if (Math.abs(video.currentTime - timeSec) < 1 / 240 && video.readyState >= 2) {
      // Let the normal seeked path handle it; this is only a fast-path flag.
    }
  });
}

export class MediaPipePoseBackend implements InferenceBackend {
  id = "mediapipe-pose";
  name = "On-device pose (MediaPipe)";
  honesty =
    "تشغيل محلي على الجهاز عبر MediaPipe BlazePose ثم رفع هندسي للعظام. تقدير 2.5D وليس FlowHMR/GVHMR؛ العمق (Z) للجذر ثابت.";

  async isAvailable(): Promise<BackendAvailability> {
    if (typeof window === "undefined") return { available: false, detail: "Browser-only backend" };
    try {
      const probe = await fetch(MEDIAPIPE_WASM_URL + "/", { method: "HEAD", mode: "no-cors" });
      void probe;
      return { available: true, detail: "MediaPipe Tasks Vision متاح (يُحمّل وقت التشغيل من CDN)" };
    } catch {
      return {
        available: true,
        detail: "سيحاول التحميل من CDN عند التشغيل؛ تحقق من الاتصال إن فشل",
      };
    }
  }

  async reconstruct(req: ReconstructRequest): Promise<MotionAsset> {
    const url = URL.createObjectURL(req.videoBlob);
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.src = url;
    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error("Could not decode the selected video"));
      req.signal.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true });
    });
    try {
      const lite = req.modelId === "lite";
      let landmarker: PoseLandmarkerLike;
      try {
        req.onProgress({ phase: "load", percent: 2, framesDone: 0, framesTotal: 0, message: "تحميل نموذج MediaPipe (GPU)…" });
        landmarker = await loadPoseLandmarker("GPU", lite);
      } catch {
        req.onProgress({ phase: "load", percent: 2, framesDone: 0, framesTotal: 0, message: "GPU غير متاح — التبديل إلى CPU…" });
        landmarker = await loadPoseLandmarker("CPU", lite);
      }

      const start = req.trim.inSec;
      const end = Math.min(req.trim.outSec, video.duration || req.trim.outSec);
      const fps = req.targetFps;
      const total = Math.max(1, Math.floor((end - start) * fps));
      const scale = Math.min(1, 960 / Math.max(1, video.videoWidth));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(2, Math.round(video.videoWidth * scale));
      canvas.height = Math.max(2, Math.round(video.videoHeight * scale));
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) throw new Error("Canvas 2D unavailable for frame extraction");

      const frames: LandmarkFrame[] = [];
      let lastProgress = -1;
      for (let i = 0; i < total; i++) {
        if (req.signal.aborted) throw new DOMException("Aborted", "AbortError");
        const t = start + i / fps;
        await seekVideo(video, t, req.signal);
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const result = landmarker.detectForVideo(canvas, Math.round(t * 1000));
        const world = result.worldLandmarks?.[0];
        const image = result.landmarks?.[0];
        if (world && image && world.length >= 33 && image.length >= 33) {
          frames.push({ world, image, t: i / fps });
        }
        const percent = Math.round(((i + 1) / total) * 100);
        if (percent !== lastProgress) {
          lastProgress = percent;
          req.onProgress({
            phase: "reconstruct",
            percent,
            framesDone: i + 1,
            framesTotal: total,
            message: `استخراج الوضعيات ${i + 1}/${total}`,
          });
        }
      }
      landmarker.close?.();
      if (frames.length < 2)
        throw new Error("No person detected in the trimmed range. Try a clearer full-body segment or the lite/full model setting.");
      req.onProgress({ phase: "lift", percent: 100, framesDone: frames.length, framesTotal: total, message: "رفع العلامات إلى هيكل ثلاثي الأبعاد…" });
      return landmarksToMotion(frames, {
        name: req.fileName.replace(/\.[^.]+$/, ""),
        fps,
        video: { name: req.fileName, width: video.videoWidth, height: video.videoHeight, duration: video.duration, fps: req.videoMeta.fps },
        trim: req.trim,
        modelNotes: lite
          ? "MediaPipe PoseLandmarker Lite (on-device) + geometric lifting. Root depth held at 0."
          : "MediaPipe PoseLandmarker Full (on-device, GPU delegate when available) + geometric lifting. Root depth held at 0.",
      });
    } finally {
      URL.revokeObjectURL(url);
      video.removeAttribute("src");
    }
  }
}

/* ------------------------------------------------------- external GPU -- */

/**
 * Opt-in external GPU backend. Talks to the local bridge in
 * tools/mocap-bridge (see docs/MOCAP.md for the protocol). Nothing is sent
 * anywhere unless the user configured an endpoint and started reconstruction.
 */
export class ExternalGpuBackend implements InferenceBackend {
  id = "external-gpu";
  name = "External GPU (RGB MoCap bridge)";
  honesty =
    "يرسل الفيديو فقط إلى نقطة النهاية التي حددتها أنت (حاسوبك المحلي مثلاً) لتشغيل RGB MoCap CLI بـ CUDA. لا يعمل على Android وحده.";

  async isAvailable(req?: Partial<ReconstructRequest>): Promise<BackendAvailability> {
    if (!req?.endpoint) return { available: false, detail: "لم تُضبط نقطة نهاية بعد" };
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 3000);
      const res = await fetch(`${req.endpoint.replace(/\/$/, "")}/health`, { signal: ctrl.signal });
      clearTimeout(timer);
      if (!res.ok) return { available: false, detail: `Health check HTTP ${res.status}` };
      const body = (await res.json().catch(() => ({}))) as { ok?: boolean; detail?: string };
      return { available: body.ok !== false, detail: body.detail ?? "Bridge reachable" };
    } catch (e) {
      return { available: false, detail: `لا يمكن الوصول إلى الجسر: ${e instanceof Error ? e.message : String(e)}` };
    }
  }

  async reconstruct(req: ReconstructRequest): Promise<MotionAsset> {
    if (!req.endpoint) throw new Error("External GPU backend: endpoint is not configured (opt-in required)");
    const endpoint = req.endpoint.replace(/\/$/, "");
    const form = new FormData();
    form.append("video", req.videoBlob, req.fileName);
    form.append(
      "config",
      JSON.stringify({
        model: req.modelId || "flowhmr",
        fps: req.targetFps,
        personIndex: req.personIndex,
        trim: req.trim,
      }),
    );
    req.onProgress({ phase: "upload", percent: 5, framesDone: 0, framesTotal: 0, message: "إرسال إلى جسر GPU الخارجي…" });
    const res = await fetch(`${endpoint}/reconstruct`, {
      method: "POST",
      body: form,
      signal: req.signal,
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error(`External GPU bridge failed (HTTP ${res.status}): ${text.slice(0, 300)}`);
    }
    req.onProgress({ phase: "lift", percent: 90, framesDone: 0, framesTotal: 0, message: "استلام الحركة وتحويلها…" });
    const contentType = res.headers.get("content-type") ?? "";
    const text = await res.text();
    if (contentType.includes("application/json") || text.trimStart().startsWith("{")) {
      const v = validateMotionAsset(JSON.parse(text));
      if (!v.ok) throw new Error(`Bridge returned an invalid motion asset: ${v.errors.join("; ")}`);
      req.onProgress({ phase: "done", percent: 100, framesDone: v.asset!.frames.length, framesTotal: v.asset!.frames.length });
      return v.asset!;
    }
    // BVH text from the RGB MoCap CLI export.
    const motion = bvhToMotion(text, {
      kind: "rgbmocap-bridge",
      fileName: req.fileName,
      name: req.fileName.replace(/\.[^.]+$/, ""),
      model: {
        backend: "external-gpu",
        modelId: req.modelId || "flowhmr",
        modelVersion: "via RGB MoCap CLI (user GPU)",
      },
    });
    req.onProgress({ phase: "done", percent: 100, framesDone: motion.frames.length, framesTotal: motion.frames.length });
    return motion;
  }
}

export { parseMotionJson };
