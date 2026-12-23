import * as THREE from "three";

/**
 * Canonical source skeleton for RWS2 Motion Capture.
 *
 * Conventions (matches src/motion/humanoid.ts):
 * - Right-handed, Y up, character faces +Z, character's LEFT is +X.
 * - Rest rotations are identity for every joint; rest pose = standing,
 *   arms hanging down (SMPL-like rest). This makes local rotations in a
 *   motion asset directly comparable and lets the retargeter work purely
 *   with world-space deltas from rest, so T-pose / A-pose targets need no
 *   special casing.
 * - Positions are metres for a ~1.70 m figure.
 */
export interface SkeletonJointDef {
  name: string;
  parent: string | null;
  /** Offset from the parent joint, in the parent's rest frame (metres). */
  restOffset: [number, number, number];
  /** Primary child used to aim this bone when fitting rotations from points. */
  primaryChild?: string;
  endEffector?: boolean;
}

export interface SkeletonDef {
  id: string;
  joints: SkeletonJointDef[];
}

const J = (
  name: string,
  parent: string | null,
  restOffset: [number, number, number],
  primaryChild?: string,
  endEffector?: boolean,
): SkeletonJointDef => ({ name, parent, restOffset, primaryChild, endEffector });

export const CANONICAL_SKELETON: SkeletonDef = {
  id: "rws2-canonical-21",
  joints: [
    J("pelvis", null, [0, 0.95, 0], "spine"),
    J("spine", "pelvis", [0, 0.1, 0], "chest"),
    J("chest", "spine", [0, 0.14, 0], "neck"),
    J("neck", "chest", [0, 0.28, 0], "head"),
    J("head", "neck", [0, 0.1, 0], undefined, true),
    J("clavicleL", "chest", [0.05, 0.24, 0], "upperArmL"),
    J("upperArmL", "clavicleL", [0.13, 0.02, 0], "forearmL"),
    J("forearmL", "upperArmL", [0, -0.28, 0], "handL"),
    J("handL", "forearmL", [0, -0.26, 0], "handL_tip", true),
    J("clavicleR", "chest", [-0.05, 0.24, 0], "upperArmR"),
    J("upperArmR", "clavicleR", [-0.13, 0.02, 0], "forearmR"),
    J("forearmR", "upperArmR", [0, -0.28, 0], "handR"),
    J("handR", "forearmR", [0, -0.26, 0], "handR_tip", true),
    J("thighL", "pelvis", [0.09, -0.03, 0], "shinL"),
    J("shinL", "thighL", [0, -0.42, 0], "footL"),
    J("footL", "shinL", [0, -0.42, 0], "toeL", true),
    J("toeL", "footL", [0, -0.05, 0.13]),
    J("thighR", "pelvis", [-0.09, -0.03, 0], "shinR"),
    J("shinR", "thighR", [0, -0.42, 0], "footR"),
    J("footR", "shinR", [0, -0.42, 0], "toeR", true),
    J("toeR", "footR", [0, -0.05, 0.13]),
  ],
};

export const CANONICAL_JOINT_NAMES: string[] = CANONICAL_SKELETON.joints.map((j) => j.name);

export function jointIndex(skeleton: SkeletonDef, name: string): number {
  return skeleton.joints.findIndex((j) => j.name === name);
}

export function childrenOf(skeleton: SkeletonDef, name: string): string[] {
  return skeleton.joints.filter((j) => j.parent === name).map((j) => j.name);
}

/** Topological order (parents before children). */
export function skeletonOrder(skeleton: SkeletonDef): number[] {
  const order: number[] = [];
  const seen = new Set<string>();
  const visit = (i: number) => {
    const j = skeleton.joints[i];
    if (seen.has(j.name)) return;
    if (j.parent) {
      const p = jointIndex(skeleton, j.parent);
      if (p >= 0) visit(p);
      else throw new Error(`Skeleton ${skeleton.id}: unknown parent ${j.parent} for ${j.name}`);
    }
    seen.add(j.name);
    order.push(i);
  };
  skeleton.joints.forEach((_, i) => visit(i));
  return order;
}

/** Rest world positions (root at its restOffset, which is a world position). */
export function restWorldPositions(skeleton: SkeletonDef): THREE.Vector3[] {
  const out: THREE.Vector3[] = skeleton.joints.map(() => new THREE.Vector3());
  for (const i of skeletonOrder(skeleton)) {
    const j = skeleton.joints[i];
    const off = new THREE.Vector3(...j.restOffset);
    if (!j.parent) out[i].copy(off);
    else out[i].copy(out[jointIndex(skeleton, j.parent)]).add(off);
  }
  return out;
}

export interface FkResult {
  positions: THREE.Vector3[];
  worldQuats: THREE.Quaternion[];
}

/**
 * Forward kinematics. `localQuats[i]` is joint i's rotation relative to its
 * parent (identity = rest). Root world position is `rootPosition`.
 */
export function forwardKinematics(
  skeleton: SkeletonDef,
  rootPosition: THREE.Vector3,
  localQuats: THREE.Quaternion[],
): FkResult {
  const positions: THREE.Vector3[] = skeleton.joints.map(() => new THREE.Vector3());
  const worldQuats: THREE.Quaternion[] = skeleton.joints.map(() => new THREE.Quaternion());
  for (const i of skeletonOrder(skeleton)) {
    const j = skeleton.joints[i];
    const local = localQuats[i] ?? new THREE.Quaternion();
    if (!j.parent) {
      worldQuats[i].copy(local);
      positions[i].copy(rootPosition);
    } else {
      const p = jointIndex(skeleton, j.parent);
      worldQuats[i].copy(worldQuats[p]).multiply(local);
      positions[i]
        .copy(positions[p])
        .add(new THREE.Vector3(...j.restOffset).applyQuaternion(worldQuats[p]));
    }
  }
  return { positions, worldQuats };
}

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();

/** Build a world quaternion from a lateral (character-left, +X) hint and an up hint. */
export function quatFromBasis(xHint: THREE.Vector3, upHint: THREE.Vector3, fallback?: THREE.Quaternion): THREE.Quaternion {
  const y = upHint.clone();
  if (y.lengthSq() < 1e-8) return fallback ? fallback.clone() : new THREE.Quaternion();
  y.normalize();
  const x = xHint.clone().addScaledVector(y, -xHint.clone().dot(y));
  if (x.lengthSq() < 1e-8) return fallback ? fallback.clone() : new THREE.Quaternion();
  x.normalize();
  const z = new THREE.Vector3().crossVectors(x, y);
  _m.makeBasis(x, y, z);
  return new THREE.Quaternion().setFromRotationMatrix(_m);
}

function shortestArc(from: THREE.Vector3, to: THREE.Vector3): THREE.Quaternion {
  const f = from.clone().normalize();
  const t = to.clone().normalize();
  const dot = THREE.MathUtils.clamp(f.dot(t), -1, 1);
  if (dot > 0.9999) return new THREE.Quaternion();
  if (dot < -0.9999) {
    const axis = Math.abs(f.x) < 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    axis.crossVectors(f, axis).normalize();
    return new THREE.Quaternion().setFromAxisAngle(axis, Math.PI);
  }
  return new THREE.Quaternion().setFromUnitVectors(f, t);
}

export interface FitOptions {
  /**
   * Extra virtual points keyed e.g. "handL_tip" used to aim end effectors.
   * Missing entries fall back to continuing the parent bone direction.
   */
  extraPoints?: Map<string, THREE.Vector3>;
  /** World quaternions for joints with a lateral-axis hint (pelvis/chest/head). */
  basisHints?: Partial<Record<string, { x: THREE.Vector3; up: THREE.Vector3 }>>;
}

/**
 * Fit local joint rotations so the skeleton bones point at the given joint
 * positions. This is the standard "aim each bone at its child joint" IK fit
 * used to lift landmark positions to rotations: shortest-arc alignment per
 * joint, top-down. Twist is the minimal rotation (parallel-transport-like),
 * which is the documented approximation for the browser backend — it is NOT
 * a learned SMPL/GVHMR reconstruction (see docs/MOCAP-FEASIBILITY.md).
 */
export function fitRotationsFromPositions(
  skeleton: SkeletonDef,
  positions: Map<string, THREE.Vector3>,
  options: FitOptions = {},
): THREE.Quaternion[] {
  const local: THREE.Quaternion[] = skeleton.joints.map(() => new THREE.Quaternion());
  const world: THREE.Quaternion[] = skeleton.joints.map(() => new THREE.Quaternion());
  const posOf = (name: string): THREE.Vector3 | undefined =>
    positions.get(name) ?? options.extraPoints?.get(name);

  for (const i of skeletonOrder(skeleton)) {
    const j = skeleton.joints[i];
    const parentWorld = j.parent ? world[jointIndex(skeleton, j.parent)] : new THREE.Quaternion();
    const hint = options.basisHints?.[j.name];
    let worldQ: THREE.Quaternion;
    if (hint) {
      worldQ = quatFromBasis(hint.x, hint.up, parentWorld);
    } else {
      // Aim primary bone at its child point.
      worldQ = parentWorld.clone();
      const childName = j.primaryChild;
      const myPos = posOf(j.name);
      const childPos = childName ? posOf(childName) : undefined;
      if (myPos && childPos) {
        const desired = childPos.clone().sub(myPos);
        if (desired.lengthSq() > 1e-10) {
          // The bone direction at rest is the primary child's restOffset
          // (e.g. thigh -> shin offset), NOT this joint's own offset from its
          // parent (which for thigh/clavicle is a lateral placement).
          const childIdx = childName ? jointIndex(skeleton, childName) : -1;
          const restDir =
            childIdx >= 0
              ? new THREE.Vector3(...skeleton.joints[childIdx].restOffset)
              : new THREE.Vector3(...j.restOffset);
          const currentDir = restDir.normalize().applyQuaternion(parentWorld);
          const align = shortestArc(currentDir, desired.normalize());
          worldQ = align.multiply(parentWorld);
        }
      }
    }
    world[i].copy(worldQ);
    local[i].copy(parentWorld.clone().invert().multiply(worldQ));
    // Anti-flip: keep consecutive quaternions in the same hemisphere as parent chain (local w >= 0 is fine for assets; exporter handles signs).
    if (local[i].w < 0 && j.parent) {
      // Flipping a local quaternion sign is the same rotation; normalize sign vs identity parent chain not needed. Keep as-is.
    }
  }
  return local;
}

/** Median bone length between two named points across a landmark sequence. */
export function medianBoneLength(frames: Map<string, THREE.Vector3>[], a: string, b: string): number {
  const vals: number[] = [];
  for (const f of frames) {
    const pa = f.get(a);
    const pb = f.get(b);
    if (pa && pb) vals.push(pa.distanceTo(pb));
  }
  if (!vals.length) return 0;
  vals.sort((x, y) => x - y);
  return vals[Math.floor(vals.length / 2)];
}

export function legLength(skeleton: SkeletonDef): number {
  const rest = restWorldPositions(skeleton);
  const sum = (side: string) => {
    const thigh = jointIndex(skeleton, `thigh${side}`);
    const shin = jointIndex(skeleton, `shin${side}`);
    const foot = jointIndex(skeleton, `foot${side}`);
    if (thigh < 0 || shin < 0 || foot < 0) return 0;
    return rest[thigh].distanceTo(rest[shin]) + rest[shin].distanceTo(rest[foot]);
  };
  return Math.max(sum("L"), sum("R"));
}

export function quatToArray(q: THREE.Quaternion): [number, number, number, number] {
  return [q.x, q.y, q.z, q.w];
}

export function arrayToQuat(a: ArrayLike<number>): THREE.Quaternion {
  return new THREE.Quaternion(a[0] ?? 0, a[1] ?? 0, a[2] ?? 0, a[3] ?? 1).normalize();
}

export function slerpArray(
  a: ArrayLike<number>,
  b: ArrayLike<number>,
  t: number,
  _out = new THREE.Quaternion(),
): THREE.Quaternion {
  return _out.copy(arrayToQuat(a)).slerp(arrayToQuat(b), t);
}

export { _v1 as _scratchV1, _v2 as _scratchV2, _v3 as _scratchV3, _q as _scratchQ };
