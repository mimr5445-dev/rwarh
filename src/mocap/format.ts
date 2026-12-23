import * as THREE from "three";
import {
  CANONICAL_SKELETON,
  arrayToQuat,
  forwardKinematics,
  quatToArray,
  skeletonOrder,
  type SkeletonDef,
} from "./skeleton";

/**
 * RWS2 reusable motion asset format (`rws2-motion`, version 1).
 *
 * One asset = one reconstructed performance, independent of any character:
 * source skeleton definition, per-frame local joint quaternions, root motion,
 * per-joint confidence, contact intervals and correction history. The same
 * asset can be retargeted onto many characters (see retarget.ts) and exported
 * to BVH. Original (raw) and corrected motions are kept as separate assets by
 * the project store (src/mocap/project.ts) — correction never mutates the raw
 * asset, mirroring RGB MoCap's "originals are preserved" rule.
 */

export type MotionSourceKind =
  | "mediapipe-pose"
  | "external-gpu"
  | "bvh-file"
  | "rgbmocap-bridge"
  | "demo"
  | "manual";

export interface MotionFrame {
  /** seconds from clip start */
  t: number;
  root: [number, number, number];
  rootQ: [number, number, number, number];
  /** local quaternion per skeleton joint, aligned with skeleton.joints */
  q: number[][];
  /** confidence 0..1 per joint (optional) */
  c?: number[];
}

export interface ContactInterval {
  /** canonical joint name, e.g. footL / handR */
  joint: string;
  startFrame: number;
  endFrame: number;
  source: "auto" | "manual";
  kind: "foot" | "hand" | "body";
}

export interface CorrectionRecord {
  at: string;
  label: string;
  params: Record<string, unknown>;
  metrics?: Record<string, number>;
}

export interface MotionAsset {
  format: "rws2-motion";
  version: 1;
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  source: {
    kind: MotionSourceKind;
    fileName?: string;
    video?: { name: string; width: number; height: number; duration: number; fps: number };
    model?: { backend: string; modelId: string; modelVersion: string; notes?: string };
    trim?: { inSec: number; outSec: number };
  };
  fps: number;
  coordinateSystem: { up: "Y"; forward: "+Z"; handedness: "right"; units: "m" };
  skeleton: SkeletonDef;
  frames: MotionFrame[];
  contacts: ContactInterval[];
  retarget?: {
    profileName?: string;
    mapping: Record<string, string>;
    restPose: string;
    rootScale: number;
  };
  correctionHistory: CorrectionRecord[];
  provenance: string[];
}

export function newMotionId(): string {
  return `motion-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function createMotionAsset(partial: Partial<MotionAsset> & { frames: MotionFrame[] }): MotionAsset {
  const now = new Date().toISOString();
  return {
    format: "rws2-motion",
    version: 1,
    id: partial.id ?? newMotionId(),
    name: partial.name ?? "Untitled motion",
    createdAt: partial.createdAt ?? now,
    updatedAt: partial.updatedAt ?? now,
    source: partial.source ?? { kind: "manual" },
    fps: partial.fps ?? 30,
    coordinateSystem: { up: "Y", forward: "+Z", handedness: "right", units: "m" },
    skeleton: partial.skeleton ?? CANONICAL_SKELETON,
    frames: partial.frames,
    contacts: partial.contacts ?? [],
    retarget: partial.retarget,
    correctionHistory: partial.correctionHistory ?? [],
    provenance: partial.provenance ?? [],
  };
}

export function motionDuration(motion: MotionAsset): number {
  if (!motion.frames.length) return 0;
  return motion.frames[motion.frames.length - 1].t;
}

export interface SampledFrame {
  rootPosition: THREE.Vector3;
  /** local quaternions aligned with skeleton.joints */
  localQuats: THREE.Quaternion[];
}

/** Interpolate (lerp root, slerp rotations) the motion at `timeSec`. */
export function sampleMotionAt(motion: MotionAsset, timeSec: number): SampledFrame {
  const frames = motion.frames;
  if (!frames.length) {
    return {
      rootPosition: new THREE.Vector3(...motion.skeleton.joints[0]?.restOffset ?? [0, 1, 0]),
      localQuats: motion.skeleton.joints.map(() => new THREE.Quaternion()),
    };
  }
  const t = THREE.MathUtils.clamp(timeSec, frames[0].t, frames[frames.length - 1].t);
  let i = frames.findIndex((f) => f.t >= t);
  if (i < 0) i = frames.length - 1;
  if (i === 0) return frameToSampled(frames[0], motion.skeleton.joints.length);
  const b = frames[i];
  const a = frames[i - 1];
  const span = Math.max(1e-6, b.t - a.t);
  const k = THREE.MathUtils.clamp((t - a.t) / span, 0, 1);
  const rootPosition = new THREE.Vector3(...a.root).lerp(new THREE.Vector3(...b.root), k);
  const localQuats = a.q.map((qa, j) => {
    const qb = b.q[j] ?? qa;
    return arrayToQuat(qa).slerp(arrayToQuat(qb), k);
  });
  // Root joint is joints[0] in canonical order, but keep general: frames store
  // root separately AND joints[0] quat as rootQ; sampled[0] must equal slerped rootQ.
  const rootIdx = motion.skeleton.joints.findIndex((j) => !j.parent);
  if (rootIdx >= 0) {
    localQuats[rootIdx] = arrayToQuat(a.rootQ).slerp(arrayToQuat(b.rootQ), k);
  }
  return { rootPosition, localQuats };
}

export function frameToSampled(frame: MotionFrame, jointCount: number): SampledFrame {
  const localQuats = frame.q.map((qa) => arrayToQuat(qa));
  while (localQuats.length < jointCount) localQuats.push(new THREE.Quaternion());
  return { rootPosition: new THREE.Vector3(...frame.root), localQuats };
}

/** FK world positions for a sampled frame (handy for overlays/IK checks). */
export function sampledPositions(motion: MotionAsset, sampled: SampledFrame): THREE.Vector3[] {
  return forwardKinematics(motion.skeleton, sampled.rootPosition, sampled.localQuats).positions;
}

function roundArr(a: number[], digits = 5): number[] {
  const f = 10 ** digits;
  return a.map((v) => Math.round(v * f) / f);
}

export function serializeMotion(motion: MotionAsset): string {
  const clone: MotionAsset = {
    ...motion,
    frames: motion.frames.map((fr) => ({
      t: Math.round(fr.t * 1000) / 1000,
      root: roundArr([...fr.root]) as MotionFrame["root"],
      rootQ: roundArr([...fr.rootQ]) as MotionFrame["rootQ"],
      q: fr.q.map((qa) => roundArr(qa)),
      c: fr.c ? roundArr(fr.c, 3) : undefined,
    })),
  };
  return JSON.stringify(clone);
}

export interface ValidationResult {
  ok: boolean;
  errors: string[];
  asset?: MotionAsset;
}

export function validateMotionAsset(raw: unknown): ValidationResult {
  const errors: string[] = [];
  if (!raw || typeof raw !== "object") return { ok: false, errors: ["Motion file is not an object"] };
  const m = raw as MotionAsset;
  if (m.format !== "rws2-motion") errors.push(`format must be "rws2-motion", got ${String(m.format)}`);
  if (m.version !== 1) errors.push(`unsupported motion version ${String(m.version)} (expected 1)`);
  if (!m.skeleton?.joints?.length) errors.push("skeleton.joints is missing");
  if (!m.frames?.length) errors.push("frames is empty");
  if (!(m.fps > 0)) errors.push("fps must be > 0");
  if (errors.length) return { ok: false, errors };

  const names = new Set<string>();
  m.skeleton.joints.forEach((j, i) => {
    if (!j.name) errors.push(`skeleton joint ${i} has no name`);
    if (names.has(j.name)) errors.push(`duplicate skeleton joint ${j.name}`);
    names.add(j.name);
    if (j.parent && !m.skeleton.joints.some((p) => p.name === j.parent))
      errors.push(`joint ${j.name} has unknown parent ${j.parent}`);
    if (!Array.isArray(j.restOffset) || j.restOffset.length !== 3)
      errors.push(`joint ${j.name} restOffset must be [x,y,z]`);
  });
  const nj = m.skeleton.joints.length;
  m.frames.forEach((fr, i) => {
    if (!Array.isArray(fr.q) || fr.q.length !== nj)
      errors.push(`frame ${i}: q must have ${nj} entries, got ${fr.q?.length}`);
    if (!Array.isArray(fr.root) || fr.root.length !== 3) errors.push(`frame ${i}: root must be [x,y,z]`);
    if (!Array.isArray(fr.rootQ) || fr.rootQ.length !== 4) errors.push(`frame ${i}: rootQ must be [x,y,z,w]`);
    if (fr.c && fr.c.length !== nj) errors.push(`frame ${i}: confidence length mismatch`);
  });
  if (errors.length) return { ok: false, errors: errors.slice(0, 20) };
  return { ok: true, errors: [], asset: m };
}

export function parseMotionJson(text: string): MotionAsset {
  const raw = JSON.parse(text) as unknown;
  const v = validateMotionAsset(raw);
  if (!v.ok) throw new Error(`Invalid motion asset: ${v.errors.join("; ")}`);
  return v.asset!;
}

/* ------------------------------------------------------------------ BVH -- */

/**
 * Export to BVH (rotation order ZXY in channels, degrees). Compatible with
 * Blender / MMD / three.js BVHLoader. Joint names and hierarchy come from the
 * asset's own skeleton, so a BVH-sourced asset round-trips.
 */
export function motionToBvh(motion: MotionAsset): string {
  const sk = motion.skeleton;
  const rootIdx = sk.joints.findIndex((j) => !j.parent);
  const lines: string[] = ["HIERARCHY"];
  const children = new Map<string, string[]>();
  sk.joints.forEach((j) => {
    if (j.parent) {
      if (!children.has(j.parent)) children.set(j.parent, []);
      children.get(j.parent)!.push(j.name);
    }
  });
  const writeJoint = (idx: number, depth: number) => {
    const j = sk.joints[idx];
    const pad = "  ".repeat(depth);
    lines.push(`${pad}JOINT ${j.name}`);
    lines.push(`${pad}{`);
    const off = j.parent ? j.restOffset : [0, 0, 0];
    lines.push(`${pad}  OFFSET ${off.map((v) => v.toFixed(5)).join(" ")}`);
    if (!j.parent) lines.push(`${pad}  CHANNELS 6 Xposition Yposition Zposition Zrotation Xrotation Yrotation`);
    else lines.push(`${pad}  CHANNELS 3 Zrotation Xrotation Yrotation`);
    for (const c of children.get(j.name) ?? []) writeJoint(sk.joints.findIndex((x) => x.name === c), depth + 1);
    lines.push(`${pad}}`);
  };
  const root = sk.joints[rootIdx];
  lines.push("ROOT", root.name, "{", `  OFFSET ${root.restOffset.map((v) => v.toFixed(5)).join(" ")}`);
  lines.push("  CHANNELS 6 Xposition Yposition Zposition Zrotation Xrotation Yrotation");
  for (const c of children.get(root.name) ?? [])
    writeJoint(sk.joints.findIndex((x) => x.name === c), 1);
  lines.push("}");
  lines.push("MOTION");
  lines.push(`Frames: ${motion.frames.length}`);
  lines.push(`Frame Time: ${(1 / motion.fps).toFixed(6)}`);
  const order = skeletonOrder(sk);
  for (const fr of motion.frames) {
    const values: number[] = [];
    const rootQ = arrayToQuat(fr.rootQ);
    const eRoot = new THREE.Euler().setFromQuaternion(rootQ, "ZXY");
    values.push(fr.root[0], fr.root[1], fr.root[2]);
    values.push(THREE.MathUtils.radToDeg(eRoot.z), THREE.MathUtils.radToDeg(eRoot.x), THREE.MathUtils.radToDeg(eRoot.y));
    for (const i of order) {
      if (i === rootIdx) continue;
      const q = arrayToQuat(fr.q[i] ?? [0, 0, 0, 1]);
      const e = new THREE.Euler().setFromQuaternion(q, "ZXY");
      values.push(THREE.MathUtils.radToDeg(e.z), THREE.MathUtils.radToDeg(e.x), THREE.MathUtils.radToDeg(e.y));
    }
    lines.push(values.map((v) => v.toFixed(4)).join(" "));
  }
  return lines.join("\n") + "\n";
}

interface BvhJointNode {
  name: string;
  offset: [number, number, number];
  channels: string[];
  children: BvhJointNode[];
  endSite?: [number, number, number];
}

function parseBvhHierarchy(tokens: string[]): { root: BvhJointNode; channelPlan: { node: BvhJointNode; channel: string }[] } {
  let pos = 0;
  const channelPlan: { node: BvhJointNode; channel: string }[] = [];
  const parseJoint = (isRoot: boolean): BvhJointNode => {
    // tokens[pos] is ROOT or JOINT
    pos++; // keyword
    const name = tokens[pos++];
    const node: BvhJointNode = { name, offset: [0, 0, 0], channels: [], children: [] };
    // expect {
    if (tokens[pos] === "{") pos++;
    while (pos < tokens.length) {
      const tok = tokens[pos];
      if (tok === "OFFSET") {
        node.offset = [parseFloat(tokens[pos + 1]), parseFloat(tokens[pos + 2]), parseFloat(tokens[pos + 3])];
        pos += 4;
      } else if (tok === "CHANNELS") {
        const n = parseInt(tokens[pos + 1], 10);
        node.channels = tokens.slice(pos + 2, pos + 2 + n);
        pos += 2 + n;
        for (const ch of node.channels) channelPlan.push({ node, channel: ch });
      } else if (tok === "JOINT") {
        node.children.push(parseJoint(false));
      } else if (tok === "End") {
        // End Site { OFFSET ... }
        pos++; // End
        if (tokens[pos] === "Site") pos++;
        if (tokens[pos] === "{") pos++;
        if (tokens[pos] === "OFFSET") {
          node.endSite = [parseFloat(tokens[pos + 1]), parseFloat(tokens[pos + 2]), parseFloat(tokens[pos + 3])];
          pos += 4;
        }
        if (tokens[pos] === "}") pos++;
        break;
      } else if (tok === "}") {
        pos++;
        break;
      } else {
        pos++;
      }
    }
    void isRoot;
    return node;
  };
  if (tokens[pos] === "HIERARCHY") pos++;
  if (tokens[pos] !== "ROOT") throw new Error("BVH: expected ROOT");
  const root = parseJoint(true);
  return { root, channelPlan };
}

/**
 * Import BVH text into a motion asset. Joint names are kept verbatim (the
 * retargeter's aliasing maps them); the root keeps its OFFSET as the first
 * frame's world position base (BVH root position channels are absolute).
 */
export function bvhToMotion(text: string, meta?: Partial<MotionAsset["source"]> & { name?: string }): MotionAsset {
  const motionIdx = text.indexOf("MOTION");
  if (motionIdx < 0) throw new Error("BVH: no MOTION section");
  const hierTokens = text.slice(0, motionIdx).replace(/[{}]/g, " $& ").split(/\s+/).filter(Boolean);
  const { root, channelPlan } = parseBvhHierarchy(hierTokens);
  const motionText = text.slice(motionIdx);
  const frameCountMatch = motionText.match(/Frames:\s*(\d+)/);
  const frameTimeMatch = motionText.match(/Frame Time:\s*([0-9.eE+-]+)/);
  const frameCount = frameCountMatch ? parseInt(frameCountMatch[1], 10) : 0;
  const frameTime = frameTimeMatch ? parseFloat(frameTimeMatch[1]) : 1 / 30;
  const fps = frameTime > 0 ? 1 / frameTime : 30;
  const dataLines = motionText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => /^-?[\d]/.test(l) && l.includes(" "));
  if (!frameCount || dataLines.length < frameCount)
    throw new Error(`BVH: expected ${frameCount} frames, found ${dataLines.length}`);

  const joints: SkeletonDef["joints"] = [];
  const flatten = (node: BvhJointNode, parent: string | null) => {
    joints.push({
      name: node.name,
      parent,
      restOffset: parent === null ? [...node.offset] as [number, number, number] : [...node.offset] as [number, number, number],
      primaryChild: node.children[0]?.name,
    });
    node.children.forEach((c) => flatten(c, node.name));
  };
  flatten(root, null);
  const skeleton: SkeletonDef = { id: `bvh-${root.name}-${joints.length}j`, joints };
  const idxOf = new Map(joints.map((j, i) => [j.name, i] as const));

  const frames: MotionFrame[] = [];
  for (let f = 0; f < frameCount; f++) {
    const values = dataLines[f].split(/\s+/).map(Number);
    const rootPos: [number, number, number] = [0, 0, 0];
    const eulers = new Map<string, { x: number; y: number; z: number; order: string }>();
    channelPlan.forEach((entry, ci) => {
      const v = values[ci] ?? 0;
      if (entry.node === root && entry.channel.endsWith("position")) {
        if (entry.channel.startsWith("X")) rootPos[0] = v;
        else if (entry.channel.startsWith("Y")) rootPos[1] = v;
        else rootPos[2] = v;
      } else if (entry.channel.endsWith("rotation")) {
        const rec = eulers.get(entry.node.name) ?? { x: 0, y: 0, z: 0, order: "" };
        const axis = entry.channel[0].toLowerCase() as "x" | "y" | "z";
        rec[axis] = THREE.MathUtils.degToRad(v);
        rec.order += entry.channel[0].toUpperCase();
        eulers.set(entry.node.name, rec);
      }
    });
    const q: number[][] = joints.map(() => [0, 0, 0, 1]);
    eulers.forEach((rec, name) => {
      const i = idxOf.get(name);
      if (i === undefined) return;
      const order = (rec.order || "XYZ") as THREE.EulerOrder;
      const e = new THREE.Euler(rec.x, rec.y, rec.z, order);
      q[i] = quatToArray(new THREE.Quaternion().setFromEuler(e));
    });
    const rootI = idxOf.get(root.name) ?? 0;
    frames.push({ t: f / fps, root: rootPos, rootQ: q[rootI] as MotionFrame["rootQ"], q });
  }
  return createMotionAsset({
    name: meta?.name ?? "BVH motion",
    source: { kind: meta?.kind ?? "bvh-file", fileName: meta?.fileName, model: meta?.model },
    fps,
    skeleton,
    frames,
    provenance: ["Imported from BVH"],
  });
}

export { quatToArray };
