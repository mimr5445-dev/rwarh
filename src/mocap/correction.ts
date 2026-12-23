import * as THREE from "three";
import {
  arrayToQuat,
  forwardKinematics,
  jointIndex,
  quatToArray,
  restWorldPositions,
  type SkeletonDef,
} from "./skeleton";
import {
  createMotionAsset,
  type ContactInterval,
  type MotionAsset,
} from "./format";

/**
 * Motion correction pipeline — independent of AI inference (mirrors the
 * RGB MoCap separation: original reconstruction is preserved, correction is a
 * separate, reversible pass with its own saved settings/contacts).
 *
 * Steps: contact detection -> temporal smoothing -> anatomical joint limits
 * -> floor alignment -> foot/hand contact locking with two-bone CCD IK.
 * Every run appends a CorrectionRecord with before/after quality metrics.
 */

export interface CorrectionSettings {
  footLock: boolean;
  handLock: boolean;
  floorAlign: boolean;
  jointLimits: boolean;
  smoothSigmaFrames: number; // 0 = off; ~1.5 at 30fps ≈ 50ms Gaussian
  smoothRoot: boolean;
  /** weak | normal | strong — feather width + max pelvis compensation */
  lockPreset: "weak" | "normal" | "strong";
}

export const DEFAULT_CORRECTION_SETTINGS: CorrectionSettings = {
  footLock: true,
  handLock: false,
  floorAlign: true,
  jointLimits: true,
  smoothSigmaFrames: 1.2,
  smoothRoot: true,
  lockPreset: "normal",
};

export interface CorrectionMetrics {
  footSlideMeanMps: number;
  footContacts: number;
  jitterMeanRadPerSec2: number;
  clampedJoints: number;
}

interface WorkingFrame {
  t: number;
  root: THREE.Vector3;
  locals: THREE.Quaternion[];
  confidence?: number[];
}

function toWorking(motion: MotionAsset): WorkingFrame[] {
  return motion.frames.map((fr) => ({
    t: fr.t,
    root: new THREE.Vector3(...fr.root),
    locals: motion.skeleton.joints.map((_, i) => arrayToQuat(fr.q[i] ?? [0, 0, 0, 1])),
    confidence: fr.c ? [...fr.c] : undefined,
  }));
}

function cloneMotion(motion: MotionAsset): MotionAsset {
  return JSON.parse(JSON.stringify(motion)) as MotionAsset;
}

function fkFrame(skeleton: SkeletonDef, wf: WorkingFrame) {
  return forwardKinematics(skeleton, wf.root, wf.locals);
}

/* ------------------------------------------------------------------ *
 * Contact detection
 * ------------------------------------------------------------------ */

export interface ContactDetectOptions {
  /** ankle height above estimated floor (m) that still counts as contact */
  footHeightThreshold?: number;
  handHeightThreshold?: number;
  maxSpeedMps?: number;
  minContactFrames?: number;
  mergeGapFrames?: number;
}

function percentile(values: number[], p: number): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor(p * sorted.length)));
  return sorted[idx];
}

export function estimateFloorY(motion: MotionAsset): number {
  const sk = motion.skeleton;
  const footL = jointIndex(sk, "footL");
  const footR = jointIndex(sk, "footR");
  const vals: number[] = [];
  for (let f = 0; f < motion.frames.length; f += 3) {
    const fr = motion.frames[f];
    const locals = sk.joints.map((_, i) => arrayToQuat(fr.q[i] ?? [0, 0, 0, 1]));
    const { positions } = forwardKinematics(sk, new THREE.Vector3(...fr.root), locals);
    if (footL >= 0) vals.push(positions[footL].y);
    if (footR >= 0) vals.push(positions[footR].y);
  }
  return percentile(vals, 0.05);
}

export function detectContacts(motion: MotionAsset, opts: ContactDetectOptions = {}): ContactInterval[] {
  const footH = opts.footHeightThreshold ?? 0.1;
  const handH = opts.handHeightThreshold ?? 0.18;
  const maxSpeed = opts.maxSpeedMps ?? 0.9;
  const minFrames = opts.minContactFrames ?? 3;
  const mergeGap = opts.mergeGapFrames ?? 3;
  const sk = motion.skeleton;
  const fps = motion.fps;
  const floorY = estimateFloorY(motion);

  const positions: THREE.Vector3[][] = motion.frames.map((fr) => {
    const locals = sk.joints.map((_, i) => arrayToQuat(fr.q[i] ?? [0, 0, 0, 1]));
    return forwardKinematics(sk, new THREE.Vector3(...fr.root), locals).positions;
  });

  const detectForJoint = (jointName: string, kind: "foot" | "hand", heightThresh: number): ContactInterval[] => {
    const ji = jointIndex(sk, jointName);
    if (ji < 0) return [];
    const flags: boolean[] = positions.map((pos, f) => {
      const p = pos[ji];
      const prev = positions[Math.max(0, f - 1)][ji];
      const next = positions[Math.min(positions.length - 1, f + 1)][ji];
      const speed = prev.distanceTo(next) * fps * 0.5;
      const h = kind === "foot" ? p.y - floorY : p.y - floorY;
      return h < heightThresh && speed < maxSpeed;
    });
    const intervals: ContactInterval[] = [];
    let start = -1;
    for (let f = 0; f <= flags.length; f++) {
      const on = f < flags.length && flags[f];
      if (on && start < 0) start = f;
      if (!on && start >= 0) {
        intervals.push({ joint: jointName, startFrame: start, endFrame: f - 1, source: "auto", kind });
        start = -1;
      }
    }
    // Merge short gaps, drop short intervals.
    const merged: ContactInterval[] = [];
    for (const it of intervals) {
      const last = merged[merged.length - 1];
      if (last && it.startFrame - last.endFrame - 1 <= mergeGap) last.endFrame = it.endFrame;
      else merged.push({ ...it });
    }
    return merged.filter((it) => it.endFrame - it.startFrame + 1 >= minFrames);
  };

  return [
    ...detectForJoint("footL", "foot", footH),
    ...detectForJoint("footR", "foot", footH),
    ...detectForJoint("handL", "hand", handH),
    ...detectForJoint("handR", "hand", handH),
  ];
}

/* ------------------------------------------------------------------ *
 * Smoothing
 * ------------------------------------------------------------------ */

function gaussianKernel(sigma: number): number[] {
  if (sigma <= 0) return [1];
  const radius = Math.max(1, Math.ceil(sigma * 3));
  const k: number[] = [];
  for (let i = -radius; i <= radius; i++) k.push(Math.exp(-(i * i) / (2 * sigma * sigma)));
  return k;
}

export function smoothWorkingFrames(frames: WorkingFrame[], sigmaFrames: number, smoothRoot: boolean): void {
  if (sigmaFrames <= 0 || frames.length < 3) return;
  const kernel = gaussianKernel(sigmaFrames);
  const radius = (kernel.length - 1) / 2;
  const jointCount = frames[0].locals.length;

  const newLocals: THREE.Quaternion[][] = frames.map((f) => f.locals.map((q) => q.clone()));
  for (let f = 0; f < frames.length; f++) {
    for (let j = 0; j < jointCount; j++) {
      const sx = { x: 0, y: 0, z: 0, w: 0 };
      const center = frames[f].locals[j];
      for (let ki = 0; ki < kernel.length; ki++) {
        const idx = THREE.MathUtils.clamp(f + ki - radius, 0, frames.length - 1);
        const q = frames[idx].locals[j];
        const sign = q.x * center.x + q.y * center.y + q.z * center.z + q.w * center.w < 0 ? -1 : 1;
        const w = kernel[ki];
        sx.x += sign * q.x * w;
        sx.y += sign * q.y * w;
        sx.z += sign * q.z * w;
        sx.w += sign * q.w * w;
      }
      const len = Math.hypot(sx.x, sx.y, sx.z, sx.w) || 1;
      newLocals[f][j].set(sx.x / len, sx.y / len, sx.z / len, sx.w / len);
    }
  }
  frames.forEach((f, i) => {
    f.locals = newLocals[i];
  });

  if (smoothRoot) {
    const roots = frames.map((f) => f.root.clone());
    frames.forEach((f, i) => {
      const acc = new THREE.Vector3();
      let wsum = 0;
      for (let ki = 0; ki < kernel.length; ki++) {
        const idx = THREE.MathUtils.clamp(i + ki - radius, 0, frames.length - 1);
        acc.addScaledVector(roots[idx], kernel[ki]);
        wsum += kernel[ki];
      }
      f.root.copy(acc.multiplyScalar(1 / wsum));
    });
  }
}

/* ------------------------------------------------------------------ *
 * Anatomical joint limits (knee / elbow hinges)
 * ------------------------------------------------------------------ */

const KNEE_MIN = -0.08;
const KNEE_MAX = 2.45;
const ELBOW_MIN = -0.15;
const ELBOW_MAX = 2.55;

function rotateJointByWorldAxis(
  skeleton: SkeletonDef,
  wf: WorkingFrame,
  jointIdx: number,
  axisWorld: THREE.Vector3,
  angleRad: number,
): void {
  const { worldQuats } = fkFrame(skeleton, wf);
  const joint = skeleton.joints[jointIdx];
  const align = new THREE.Quaternion().setFromAxisAngle(axisWorld.clone().normalize(), angleRad);
  const newWorld = align.multiply(worldQuats[jointIdx]);
  const parentWorld = joint.parent
    ? worldQuats[jointIndex(skeleton, joint.parent)]
    : new THREE.Quaternion();
  wf.locals[jointIdx].copy(parentWorld.clone().invert().multiply(newWorld));
}

export function applyJointLimitsWorking(
  skeleton: SkeletonDef,
  frames: WorkingFrame[],
): { clampedPerFrame: number } {
  let clamped = 0;
  const hinge = (
    wf: WorkingFrame,
    parentName: string,
    jointName: string,
    endName: string,
    flexionSign: number,
    min: number,
    max: number,
  ) => {
    const pi = jointIndex(skeleton, parentName);
    const ji = jointIndex(skeleton, jointName);
    const ei = jointIndex(skeleton, endName);
    if (pi < 0 || ji < 0 || ei < 0) return;
    const { positions, worldQuats } = fkFrame(skeleton, wf);
    const a = positions[ji].clone().sub(positions[pi]).normalize();
    const b = positions[ei].clone().sub(positions[ji]).normalize();
    const side = new THREE.Vector3(1, 0, 0).applyQuaternion(worldQuats[pi]);
    const cross = new THREE.Vector3().crossVectors(a, b);
    const signed = Math.atan2(cross.dot(side) * flexionSign, THREE.MathUtils.clamp(a.dot(b), -1, 1));
    if (signed < min || signed > max) {
      const target = THREE.MathUtils.clamp(signed, min, max);
      // Rotating joint by (target-signed) about side*sign bends toward target.
      rotateJointByWorldAxis(skeleton, wf, ji, side.multiplyScalar(flexionSign), target - signed);
      clamped++;
    }
  };

  for (const wf of frames) {
    hinge(wf, "thighL", "shinL", "footL", 1, KNEE_MIN, KNEE_MAX);
    hinge(wf, "thighR", "shinR", "footR", 1, KNEE_MIN, KNEE_MAX);
    hinge(wf, "upperArmL", "forearmL", "handL", -1, ELBOW_MIN, ELBOW_MAX);
    hinge(wf, "upperArmR", "forearmR", "handR", -1, ELBOW_MIN, ELBOW_MAX);
  }
  return { clampedPerFrame: clamped };
}

/* ------------------------------------------------------------------ *
 * Floor alignment + contact locking (CCD)
 * ------------------------------------------------------------------ */

function median(values: number[]): number {
  if (!values.length) return 0;
  const s = [...values].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}

export function floorAlignWorking(
  skeleton: SkeletonDef,
  frames: WorkingFrame[],
  contacts: ContactInterval[],
): number {
  const rest = restWorldPositions(skeleton);
  const footL = jointIndex(skeleton, "footL");
  const footR = jointIndex(skeleton, "footR");
  const restAnkleY = footL >= 0 ? rest[footL].y : 0.08;
  const contactYs: number[] = [];
  const footContacts = contacts.filter((c) => c.kind === "foot");
  for (const wf of frames) {
    const { positions } = fkFrame(skeleton, wf);
    if (footL >= 0) contactYs.push(positions[footL].y);
    if (footR >= 0) contactYs.push(positions[footR].y);
  }
  // Use only contact frames when available; fall back to all frames percentile.
  let floorEstimate: number;
  if (footContacts.length && footL >= 0 && footR >= 0) {
    const ys: number[] = [];
    for (const c of footContacts) {
      const ji = c.joint === "footL" ? footL : footR;
      for (let f = c.startFrame; f <= Math.min(c.endFrame, frames.length - 1); f++) {
        ys.push(fkFrame(skeleton, frames[f]).positions[ji].y);
      }
    }
    floorEstimate = ys.length ? percentile(ys, 0.1) : percentile(contactYs, 0.05);
  } else {
    floorEstimate = percentile(contactYs, 0.05);
  }
  const shift = restAnkleY - floorEstimate;
  // Clamp absurd shifts (bad reconstructions) to ±0.5 m.
  const clampedShift = THREE.MathUtils.clamp(shift, -0.5, 0.5);
  for (const wf of frames) wf.root.y += clampedShift;
  return clampedShift;
}

function featherWeight(frameIdx: number, start: number, end: number, feather: number): number {
  const edge = Math.min(frameIdx - start, end - frameIdx);
  const t = THREE.MathUtils.clamp(edge / Math.max(1, feather), 0, 1);
  return t * t * (3 - 2 * t); // smoothstep
}

function ccdSolve(
  skeleton: SkeletonDef,
  wf: WorkingFrame,
  chainJointNames: string[], // from proximal to distal, excluding effector
  effectorName: string,
  target: THREE.Vector3,
  iterations = 12,
): void {
  const effectorIdx = jointIndex(skeleton, effectorName);
  if (effectorIdx < 0) return;
  for (let iter = 0; iter < iterations; iter++) {
    let reached = false;
    for (let ci = chainJointNames.length - 1; ci >= 0; ci--) {
      const ji = jointIndex(skeleton, chainJointNames[ci]);
      if (ji < 0) continue;
      const { positions, worldQuats } = fkFrame(skeleton, wf);
      const jPos = positions[ji];
      const ePos = positions[effectorIdx];
      const v1 = ePos.clone().sub(jPos);
      const v2 = target.clone().sub(jPos);
      if (v1.lengthSq() < 1e-10 || v2.lengthSq() < 1e-10) continue;
      const align = new THREE.Quaternion().setFromUnitVectors(v1.normalize(), v2.normalize());
      const joint = skeleton.joints[ji];
      const parentWorld = joint.parent
        ? worldQuats[jointIndex(skeleton, joint.parent)]
        : new THREE.Quaternion();
      const newWorld = align.multiply(worldQuats[ji]);
      wf.locals[ji].copy(parentWorld.clone().invert().multiply(newWorld));
    }
    const { positions } = fkFrame(skeleton, wf);
    if (positions[effectorIdx].distanceTo(target) < 0.004) {
      reached = true;
      break;
    }
    void reached;
  }
}

export function lockContactsWorking(
  skeleton: SkeletonDef,
  frames: WorkingFrame[],
  contacts: ContactInterval[],
  opts: { foot: boolean; hand: boolean; preset: "weak" | "normal" | "strong" },
): void {
  const feather = opts.preset === "weak" ? 4 : opts.preset === "strong" ? 1 : 2;
  const maxPelvisCompensation = opts.preset === "weak" ? 0.05 : opts.preset === "strong" ? 0.25 : 0.15;
  const rest = restWorldPositions(skeleton);

  const lockChain = (
    contact: ContactInterval,
    chainNames: (side: string) => string[],
    effectorName: string,
  ) => {
    const ei = jointIndex(skeleton, effectorName);
    if (ei < 0) return;
    const side = effectorName.endsWith("L") ? "L" : "R";
    const chain = chainNames(side).filter((n) => jointIndex(skeleton, n) >= 0);
    const start = Math.max(0, contact.startFrame);
    const end = Math.min(frames.length - 1, contact.endFrame);
    if (end < start) return;
    // Locked target = median effector position across the interval.
    const xs: number[] = [];
    const ys: number[] = [];
    const zs: number[] = [];
    for (let f = start; f <= end; f++) {
      const p = fkFrame(skeleton, frames[f]).positions[ei];
      xs.push(p.x);
      ys.push(p.y);
      zs.push(p.z);
    }
    const locked = new THREE.Vector3(median(xs), median(ys), median(zs));
    const chainLen = chain.reduce((sum, n) => {
      const idx = jointIndex(skeleton, n);
      const nextName = chainNames(side)[chainNames(side).indexOf(n) + 1] ?? effectorName;
      const nextIdx = jointIndex(skeleton, nextName);
      return idx >= 0 && nextIdx >= 0 ? sum + rest[idx].distanceTo(rest[nextIdx]) : sum;
    }, 0);
    void chainLen;
    for (let f = start; f <= end; f++) {
      const wf = frames[f];
      const w = featherWeight(f, start, end, feather);
      if (w <= 0.01) continue;
      const current = fkFrame(skeleton, wf).positions[ei].clone();
      const target = current.clone().lerp(locked, w);
      // If target is unreachable, lower the root a bounded amount toward it.
      const proximalIdx = jointIndex(skeleton, chain[0]);
      if (proximalIdx >= 0) {
        const proxPos = fkFrame(skeleton, wf).positions[proximalIdx];
        const dist = proxPos.distanceTo(target);
        // Approx chain length from rest distances between chain joints+effector.
        let len = 0;
        const seq = [...chain, effectorName];
        for (let s = 0; s + 1 < seq.length; s++) {
          len += rest[jointIndex(skeleton, seq[s])].distanceTo(rest[jointIndex(skeleton, seq[s + 1])]);
        }
        if (len > 0 && dist > len * 0.995) {
          const excess = Math.min(dist - len * 0.99, maxPelvisCompensation);
          const dir = target.clone().sub(proxPos).normalize();
          wf.root.addScaledVector(dir, excess * w);
        }
      }
      ccdSolve(skeleton, wf, chain, effectorName, target);
    }
  };

  for (const c of contacts) {
    if (c.kind === "foot" && opts.foot) {
      const side = c.joint === "footL" ? "L" : "R";
      lockChain(c, (s) => [`thigh${s}`, `shin${s}`], `foot${side}`);
    } else if (c.kind === "hand" && opts.hand) {
      const side = c.joint === "handL" ? "L" : "R";
      lockChain(c, (s) => [`clavicle${s}`, `upperArm${s}`, `forearm${s}`], `hand${side}`);
    }
  }
}

/* ------------------------------------------------------------------ *
 * Metrics
 * ------------------------------------------------------------------ */

export function computeCorrectionMetrics(motion: MotionAsset, contacts: ContactInterval[]): CorrectionMetrics {
  const sk = motion.skeleton;
  const fps = motion.fps;
  const positions: THREE.Vector3[][] = motion.frames.map((fr) => {
    const locals = sk.joints.map((_, i) => arrayToQuat(fr.q[i] ?? [0, 0, 0, 1]));
    return forwardKinematics(sk, new THREE.Vector3(...fr.root), locals).positions;
  });
  let slideSum = 0;
  let slideCount = 0;
  for (const c of contacts.filter((x) => x.kind === "foot")) {
    const ji = jointIndex(sk, c.joint);
    if (ji < 0) continue;
    for (let f = Math.max(1, c.startFrame); f <= Math.min(c.endFrame, positions.length - 1); f++) {
      const dx = positions[f][ji].x - positions[f - 1][ji].x;
      const dz = positions[f][ji].z - positions[f - 1][ji].z;
      slideSum += Math.hypot(dx, dz) * fps;
      slideCount++;
    }
  }
  // Jitter: mean change in angular velocity (rad/s^2).
  let jitterSum = 0;
  let jitterCount = 0;
  const nj = sk.joints.length;
  for (let j = 0; j < nj; j++) {
    let prevAngle = 0;
    for (let f = 1; f < motion.frames.length; f++) {
      const qa = arrayToQuat(motion.frames[f - 1].q[j] ?? [0, 0, 0, 1]);
      const qb = arrayToQuat(motion.frames[f].q[j] ?? [0, 0, 0, 1]);
      const delta = qa.angleTo(qb);
      if (f > 1) {
        jitterSum += Math.abs(delta - prevAngle) * fps * fps;
        jitterCount++;
      }
      prevAngle = delta;
    }
  }
  return {
    footSlideMeanMps: slideCount ? slideSum / slideCount : 0,
    footContacts: contacts.filter((c) => c.kind === "foot").length,
    jitterMeanRadPerSec2: jitterCount ? jitterSum / jitterCount : 0,
    clampedJoints: 0,
  };
}

/* ------------------------------------------------------------------ *
 * Full pipeline
 * ------------------------------------------------------------------ */

export interface CorrectionResult {
  motion: MotionAsset;
  contacts: ContactInterval[];
  metricsBefore: CorrectionMetrics;
  metricsAfter: CorrectionMetrics;
  floorShiftM: number;
  clampedCount: number;
}

export function runCorrectionPipeline(
  raw: MotionAsset,
  settings: CorrectionSettings = DEFAULT_CORRECTION_SETTINGS,
  existingContacts?: ContactInterval[],
): CorrectionResult {
  const contacts = existingContacts?.length ? existingContacts : detectContacts(raw);
  const metricsBefore = computeCorrectionMetrics(raw, contacts);
  const working = toWorking(raw);
  const sk = raw.skeleton;

  smoothWorkingFrames(working, settings.smoothSigmaFrames, settings.smoothRoot);
  let clampedCount = 0;
  let floorShift = 0;
  if (settings.jointLimits) {
    clampedCount = applyJointLimitsWorking(sk, working).clampedPerFrame;
  }
  if (settings.floorAlign) {
    floorShift = floorAlignWorking(sk, working, contacts);
  }
  if (settings.footLock || settings.handLock) {
    lockContactsWorking(sk, working, contacts, {
      foot: settings.footLock,
      hand: settings.handLock,
      preset: settings.lockPreset,
    });
  }

  const frames = working.map((wf, i) => {
    const rootIdx = sk.joints.findIndex((j) => !j.parent);
    return {
      t: wf.t,
      root: [wf.root.x, wf.root.y, wf.root.z] as [number, number, number],
      rootQ: quatToArray(wf.locals[rootIdx]) as [number, number, number, number],
      q: wf.locals.map((q) => quatToArray(q)),
      c: wf.confidence,
    };
    void i;
  });

  const corrected = createMotionAsset({
    name: raw.name,
    source: raw.source,
    fps: raw.fps,
    skeleton: raw.skeleton,
    frames,
    contacts,
    correctionHistory: [...raw.correctionHistory],
    provenance: [...raw.provenance, `Corrected (${settings.lockPreset} lock preset)`],
  });
  const metricsAfter = computeCorrectionMetrics(corrected, contacts);
  metricsAfter.clampedJoints = clampedCount;
  corrected.correctionHistory.push({
    at: new Date().toISOString(),
    label: `Correction pipeline (foot=${settings.footLock}, hand=${settings.handLock}, floor=${settings.floorAlign}, limits=${settings.jointLimits}, sigma=${settings.smoothSigmaFrames}f)`,
    params: { ...settings },
    metrics: {
      footSlideBeforeMps: metricsBefore.footSlideMeanMps,
      footSlideAfterMps: metricsAfter.footSlideMeanMps,
      jitterBefore: metricsBefore.jitterMeanRadPerSec2,
      jitterAfter: metricsAfter.jitterMeanRadPerSec2,
      clampedJoints: clampedCount,
      floorShiftM: floorShift,
    },
  });
  return { motion: corrected, contacts, metricsBefore, metricsAfter, floorShiftM: floorShift, clampedCount };
}

export { cloneMotion };
