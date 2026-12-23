import * as THREE from "three";
import {
  CANONICAL_SKELETON,
  arrayToQuat,
  fitRotationsFromPositions,
  forwardKinematics,
  jointIndex,
  legLength,
  quatFromBasis,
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
 * Humanoid retargeting.
 *
 * Method (the standard world-delta transfer used by Mixamo/Blender-style
 * retargeters, and by RGB MoCap for SMPL-family sources):
 *   deltaWorld(source joint, frame) = frameWorld * restWorld^-1
 *   targetFrameWorld = axisConvert * deltaWorld * axisConvert^-1 * targetRestWorld
 *   targetLocal = parentFrameWorld^-1 * targetFrameWorld
 * Because the source delta is relative to the source rest pose and is applied
 * on top of the target's own rest pose, targets in T-pose, A-pose or arms-down
 * rest all work without hand-tuned offsets, and the target's geometry/bind
 * pose is never modified — only bone node rotations (and the root bone
 * position) are written at playback/bake time.
 */

export function normalizeBoneName(name: string): string {
  let n = name.toLowerCase().replace(/[^a-z0-9]/g, "");
  // No bare "rig"/"b" prefixes: they would amputate "right..." bone names.
  const prefixes = ["mixamorig", "armature", "skeleton", "character", "bip001", "biped", "rootbone"];
  let changed = true;
  while (changed) {
    changed = false;
    for (const p of prefixes) {
      if (n.startsWith(p) && n.length > p.length + 2) {
        n = n.slice(p.length);
        changed = true;
      }
    }
  }
  return n;
}

/** canonical joint -> normalized-name aliases (Mixamo / UE4-5 / VRM / generic / PMX-ish romanised). */
export const CANONICAL_BONE_ALIASES: Record<string, string[]> = {
  pelvis: ["hips", "pelvis", "hip", "root", "center", "pelvis01"],
  spine: ["spine", "spine1", "spine01", "spine001", "abdomen", "waist"],
  chest: ["spine2", "spine02", "chest", "spine3", "spine03", "upperchest", "torso"],
  neck: ["neck", "neck1", "neck01"],
  head: ["head", "head1", "head01"],
  clavicleL: ["leftshoulder", "claviclel", "lclavicle", "shoulderl", "leftclavicle", "clavicalel"],
  upperArmL: ["leftarm", "upperarml", "larm", "leftupperarm", "armupperl", "lupperarm", "shoulderarml"],
  forearmL: ["leftforearm", "forearml", "lforearm", "leftlowerarm", "lowerarml", "forearmupperl"],
  handL: ["lefthand", "handl", "lhand", "leftwrist", "wristl", "handl01"],
  clavicleR: ["rightshoulder", "clavicler", "rclavicle", "shoulderr", "rightclavicle"],
  upperArmR: ["rightarm", "upperarmr", "rarm", "rightupperarm", "armupperr", "rupperarm"],
  forearmR: ["rightforearm", "forearmr", "rforearm", "rightlowerarm", "lowerarmr"],
  handR: ["righthand", "handr", "rhand", "rightwrist", "wristr"],
  thighL: ["leftupleg", "thighl", "lthigh", "leftthigh", "uplegl", "leftupperleg", "legupperl"],
  shinL: ["leftleg", "shinl", "lshin", "leftlowerleg", "calfl", "leftcalf", "lowerlegl", "legl"],
  footL: ["leftfoot", "footl", "lfoot", "leftankle", "anklel"],
  toeL: ["lefttoe", "lefttoes", "toel", "ltoe", "lefttoebase", "balll", "leftball"],
  thighR: ["rightupleg", "thighr", "rthigh", "rightthigh", "upregr", "rightupperleg", "legupperr"],
  shinR: ["rightleg", "shinr", "rshin", "rightlowerleg", "calfr", "rightcalf", "lowerlegr"],
  footR: ["rightfoot", "footr", "rfoot", "rightankle", "ankler"],
  toeR: ["righttoe", "toer", "rtoe", "righttoebase", "ballr", "rightball"],
};

export const REQUIRED_CANONICAL_JOINTS = [
  "pelvis", "spine", "chest", "neck", "head",
  "upperArmL", "forearmL", "handL", "upperArmR", "forearmR", "handR",
  "thighL", "shinL", "footL", "thighR", "shinR", "footR",
];

export interface BoneMappingResult {
  /** source joint name -> target bone name */
  mapping: Record<string, string>;
  /** per-source-joint confidence 0..1 */
  confidence: Record<string, number>;
  /** required canonical joints that could not be mapped (when source is canonical) */
  missingRequired: string[];
  /** all target bone names that were available */
  availableBones: string[];
}

/**
 * Automatic bone identification. Exact normalized matches win, then the
 * alias table, then substring heuristics. A target bone is used at most once.
 * Missing required bones are reported — callers must not silently accept an
 * incompatible skeleton (the studio opens the custom mapping editor instead).
 */
export function autoMapBones(sourceJoints: string[], targetBoneNames: string[]): BoneMappingResult {
  const byNorm = new Map<string, string>();
  for (const name of targetBoneNames) {
    const n = normalizeBoneName(name);
    if (!byNorm.has(n)) byNorm.set(n, name);
  }
  const used = new Set<string>();
  const mapping: Record<string, string> = {};
  const confidence: Record<string, number> = {};
  const isCanonical = sourceJoints.includes("pelvis") && sourceJoints.includes("upperArmL");

  const take = (source: string, normCandidate: string, conf: number): boolean => {
    const target = byNorm.get(normCandidate);
    if (!target || used.has(target)) return false;
    mapping[source] = target;
    confidence[source] = conf;
    used.add(target);
    return true;
  };

  for (const source of sourceJoints) {
    const normSource = normalizeBoneName(source);
    if (take(source, normSource, 1)) continue;
    const aliases = isCanonical ? CANONICAL_BONE_ALIASES[source] ?? [] : [];
    let found = false;
    for (const a of aliases) {
      if (take(source, a, 0.9)) { found = true; break; }
    }
    if (found) continue;
    // Substring heuristics (deliberately conservative).
    const side = source.endsWith("L") ? "l" : source.endsWith("R") ? "r" : null;
    const base = normSource.replace(/l$|r$/, "");
    for (const [norm, original] of byNorm) {
      if (used.has(original)) continue;
      if (side && !norm.includes(side)) continue;
      if (base.length >= 3 && norm.includes(base)) {
        mapping[source] = original;
        confidence[source] = 0.6;
        used.add(original);
        found = true;
        break;
      }
    }
    if (!found) confidence[source] = 0;
  }
  const missingRequired = isCanonical
    ? REQUIRED_CANONICAL_JOINTS.filter((j) => !mapping[j])
    : [];
  return { mapping, confidence, missingRequired, availableBones: targetBoneNames };
}

export interface TargetBone {
  name: string;
  node: THREE.Object3D;
  /** nearest bone ancestor name, or null */
  parentBoneName: string | null;
  restWorldPos: THREE.Vector3;
  restWorldQuat: THREE.Quaternion;
  restLocalQuat: THREE.Quaternion;
  restLocalPos: THREE.Vector3;
  /** world position/quaternion of the (possibly non-bone) parent node at bind */
  parentWorldPos: THREE.Vector3;
  parentWorldQuat: THREE.Quaternion;
  parentWorldScale: THREE.Vector3;
}

export function collectTargetBones(root: THREE.Object3D): TargetBone[] {
  root.updateMatrixWorld(true);
  const bones: TargetBone[] = [];
  const isBone = (o: THREE.Object3D) => (o as THREE.Bone).isBone === true;
  const nearestBoneAncestor = (o: THREE.Object3D): string | null => {
    let p = o.parent;
    while (p && p !== root) {
      if (isBone(p)) return p.name;
      p = p.parent;
    }
    return null;
  };
  root.traverse((o) => {
    if (!isBone(o) || !o.name) return;
    const parent = o.parent ?? root;
    const pwPos = new THREE.Vector3();
    const pwQuat = new THREE.Quaternion();
    const pwScale = new THREE.Vector3();
    parent.updateMatrixWorld(true);
    parent.matrixWorld.decompose(pwPos, pwQuat, pwScale);
    bones.push({
      name: o.name,
      node: o,
      parentBoneName: nearestBoneAncestor(o),
      restWorldPos: o.getWorldPosition(new THREE.Vector3()),
      restWorldQuat: o.getWorldQuaternion(new THREE.Quaternion()),
      restLocalQuat: o.quaternion.clone(),
      restLocalPos: o.position.clone(),
      parentWorldPos: pwPos,
      parentWorldQuat: pwQuat,
      parentWorldScale: pwScale,
    });
  });
  return bones;
}

export interface RestPoseInfo {
  pose: "T-pose" | "A-pose" | "arms-down" | "unknown";
  /** degrees between upper-arm direction and horizontal, per side (>0 above horizontal) */
  armElevationDeg: { L: number | null; R: number | null };
}

/** Classify rest pose from bind world positions keyed by canonical joint. */
export function detectRestPose(posByCanonical: Record<string, THREE.Vector3>): RestPoseInfo {
  const elevation = (side: "L" | "R"): number | null => {
    const shoulder = posByCanonical[`upperArm${side}`];
    const elbow = posByCanonical[`forearm${side}`];
    const pelvis = posByCanonical.pelvis;
    const chest = posByCanonical.chest ?? posByCanonical.spine;
    if (!shoulder || !elbow || !pelvis || !chest) return null;
    const up = chest.clone().sub(pelvis).normalize();
    const armDir = elbow.clone().sub(shoulder).normalize();
    // Angle from horizontal plane: 0 = horizontal (T), negative = hanging down.
    const angleFromHorizontal = 90 - THREE.MathUtils.radToDeg(armDir.angleTo(up));
    return angleFromHorizontal;
  };
  const L = elevation("L");
  const R = elevation("R");
  const vals = [L, R].filter((v): v is number => v !== null);
  let pose: RestPoseInfo["pose"] = "unknown";
  if (vals.length) {
    const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
    if (avg > -25) pose = "T-pose";
    else if (avg > -65) pose = "A-pose";
    else pose = "arms-down";
  }
  return { pose, armElevationDeg: { L, R } };
}

export function basisFromCanonicalPositions(pos: Map<string, THREE.Vector3>): THREE.Quaternion | null {
  const pelvis = pos.get("pelvis");
  const chest = pos.get("chest") ?? pos.get("spine");
  const shL = pos.get("upperArmL");
  const shR = pos.get("upperArmR");
  if (!pelvis || !chest || !shL || !shR) return null;
  const up = chest.clone().sub(pelvis);
  const xHint = shL.clone().sub(shR); // character-left direction (+X canonical)
  return quatFromBasis(xHint, up);
}

export interface RetargetOptions {
  mapping: Record<string, string>;
  /** "auto" = targetLeg/sourceLeg; number = explicit scale */
  rootScale?: number | "auto";
  inPlace?: boolean;
  /** explicit axis conversion; auto-computed from rest bases when omitted */
  axisConversion?: THREE.Quaternion;
}

export interface BakedFrame {
  boneLocalQuats: Map<string, THREE.Quaternion>;
  /** local position for the root bone only */
  rootBoneName: string | null;
  rootLocalPos: THREE.Vector3 | null;
}

export interface BakedRetarget {
  frames: BakedFrame[];
  rootBoneName: string | null;
  rootScale: number;
  axisConversion: THREE.Quaternion;
}

function canonicalLegLengthFromBones(
  posByCanonical: Record<string, THREE.Vector3>,
): number {
  const leg = (s: string) => {
    const a = posByCanonical[`thigh${s}`];
    const b = posByCanonical[`shin${s}`];
    const c = posByCanonical[`foot${s}`];
    if (!a || !b || !c) return 0;
    return a.distanceTo(b) + b.distanceTo(c);
  };
  return Math.max(leg("L"), leg("R"));
}

/**
 * Bake a motion asset onto a target bone set. Returns per-frame local
 * quaternions keyed by target bone name (plus root-bone local position).
 * Pure function of (motion, target bind pose, mapping) — no scene mutation.
 */
export function bakeRetarget(
  motion: MotionAsset,
  targetBones: TargetBone[],
  options: RetargetOptions,
): BakedRetarget {
  const sk = motion.skeleton;
  const boneByName = new Map(targetBones.map((b) => [b.name, b] as const));
  const srcRestPos = restWorldPositions(sk);
  const srcRootIdx = sk.joints.findIndex((j) => !j.parent);

  // Canonical-keyed rest positions for target axis basis / leg length.
  const tgtPosByCanonical: Record<string, THREE.Vector3> = {};
  for (const [srcName, tgtName] of Object.entries(options.mapping)) {
    const bone = boneByName.get(tgtName);
    if (bone) tgtPosByCanonical[srcName] = bone.restWorldPos;
  }
  const srcPosMap = new Map(sk.joints.map((j, i) => [j.name, srcRestPos[i]] as const));
  let axisConversion = options.axisConversion;
  if (!axisConversion) {
    const srcBasis = basisFromCanonicalPositions(srcPosMap);
    const tgtBasis = basisFromCanonicalPositions(new Map(Object.entries(tgtPosByCanonical)));
    axisConversion =
      srcBasis && tgtBasis
        ? tgtBasis.clone().multiply(srcBasis.clone().invert())
        : new THREE.Quaternion();
  }

  const srcLeg = legLength(sk);
  const tgtLeg = canonicalLegLengthFromBones(tgtPosByCanonical);
  const rootScale =
    options.rootScale === "auto" || options.rootScale === undefined
      ? srcLeg > 0 && tgtLeg > 0
        ? tgtLeg / srcLeg
        : 1
      : options.rootScale;

  const srcRootJointName = sk.joints[srcRootIdx]?.name;
  const rootBoneName = srcRootJointName ? options.mapping[srcRootJointName] ?? null : null;
  const rootBone = rootBoneName ? boneByName.get(rootBoneName) : undefined;

  // Anatomical bone frames (rest): Y = bone direction (joint -> primary
  // child), Z0 = character forward hint, X = Y x Z0. Transferring the source
  // world delta expressed in the source bone frame into the target bone
  // frame handles T-pose/A-pose targets whose bind rotations differ from the
  // source — including rigs that encode the rest pose in bone translations
  // only, where a plain world-delta transfer would bend elbows about the
  // wrong axis. Verified in scripts/mocap-verify.mjs §5.
  const frameQuat = (boneDir: THREE.Vector3, forwardHint: THREE.Vector3, leftHint: THREE.Vector3) => {
    const y = boneDir.clone().normalize();
    let x = new THREE.Vector3().crossVectors(y, forwardHint);
    if (x.lengthSq() < 1e-6) x = new THREE.Vector3().crossVectors(y, leftHint);
    if (x.lengthSq() < 1e-6) x = new THREE.Vector3().crossVectors(new THREE.Vector3(1, 0, 0), y);
    if (x.lengthSq() < 1e-6) return new THREE.Quaternion();
    x.normalize();
    const z = new THREE.Vector3().crossVectors(x, y);
    const m = new THREE.Matrix4().makeBasis(x, y, z);
    return new THREE.Quaternion().setFromRotationMatrix(m);
  };
  const srcBoneDir = (jointName: string): THREE.Vector3 => {
    const ji = jointIndex(sk, jointName);
    const j = sk.joints[ji];
    const childName = j.primaryChild;
    const ci = childName ? jointIndex(sk, childName) : -1;
    if (ci >= 0) return srcRestPos[ci].clone().sub(srcRestPos[ji]);
    if (j.parent) {
      const pi = jointIndex(sk, j.parent);
      return srcRestPos[ji].clone().sub(srcRestPos[pi]);
    }
    return new THREE.Vector3(0, 1, 0);
  };
  const srcFrameByJoint = new Map<string, THREE.Quaternion>();
  for (const j of sk.joints) {
    srcFrameByJoint.set(j.name, frameQuat(srcBoneDir(j.name), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0)));
  }
  const fwdTgt = new THREE.Vector3(0, 0, 1).applyQuaternion(axisConversion);
  const leftTgt = new THREE.Vector3(1, 0, 0).applyQuaternion(axisConversion);
  const tgtFrameByBone = new Map<string, THREE.Quaternion>();
  for (const [srcName, tgtName] of Object.entries(options.mapping)) {
    const bone = boneByName.get(tgtName);
    if (!bone) continue;
    // Target bone direction: toward the mapped primary child, else away from parent bone.
    let dir: THREE.Vector3 | null = null;
    const childSrcName = sk.joints[jointIndex(sk, srcName)]?.primaryChild;
    const childBone = childSrcName ? boneByName.get(options.mapping[childSrcName] ?? "") : undefined;
    if (childBone) dir = childBone.restWorldPos.clone().sub(bone.restWorldPos);
    if (!dir || dir.lengthSq() < 1e-10) {
      const parentBone = bone.parentBoneName ? boneByName.get(bone.parentBoneName) : undefined;
      dir = parentBone ? bone.restWorldPos.clone().sub(parentBone.restWorldPos) : new THREE.Vector3(0, 1, 0);
    }
    tgtFrameByBone.set(tgtName, frameQuat(dir, fwdTgt, leftTgt));
  }

  // Depth order so parents are computed before children.
  const depthOf = (b: TargetBone): number => {
    let d = 0;
    let cur: TargetBone | undefined = b;
    const seen = new Set<string>();
    while (cur?.parentBoneName && !seen.has(cur.name)) {
      seen.add(cur.name);
      d++;
      cur = boneByName.get(cur.parentBoneName);
    }
    return d;
  };
  const orderedBones = [...targetBones].sort((a, b) => depthOf(a) - depthOf(b));

  const frames: BakedFrame[] = motion.frames.map((fr) => {
    const localQuats = sk.joints.map((_, i) => arrayToQuat(fr.q[i] ?? [0, 0, 0, 1]));
    const { worldQuats } = forwardKinematics(sk, new THREE.Vector3(...fr.root), localQuats);
    // Source-local index -> target bone name (only mapped joints participate).
    const frameWorld = new Map<string, THREE.Quaternion>();
    const boneLocalQuats = new Map<string, THREE.Quaternion>();

    const parentFrameWorld = (bone: TargetBone): THREE.Quaternion => {
      if (!bone.parentBoneName) return bone.parentWorldQuat;
      const parentBone = boneByName.get(bone.parentBoneName);
      if (!parentBone) return bone.parentWorldQuat;
      const pw = frameWorld.get(parentBone.name);
      return pw ?? parentBone.restWorldQuat;
    };

    for (const bone of orderedBones) {
      const srcName = Object.keys(options.mapping).find((k) => options.mapping[k] === bone.name);
      let worldQ: THREE.Quaternion;
      if (srcName) {
        const si = jointIndex(sk, srcName);
        const srcWorld = worldQuats[si];
        // Source rest world is identity in our representation.
        const delta = srcWorld.clone();
        const fSrc = srcFrameByJoint.get(srcName) ?? new THREE.Quaternion();
        const fTgt = tgtFrameByBone.get(bone.name) ?? new THREE.Quaternion();
        // Express delta in the source bone frame, re-express in target bone frame.
        const inFrame = fSrc.clone().invert().multiply(delta).multiply(fSrc.clone());
        const deltaTgt = fTgt.clone().multiply(inFrame).multiply(fTgt.clone().invert());
        worldQ = deltaTgt.multiply(bone.restWorldQuat);
      } else {
        worldQ = parentFrameWorld(bone).clone().multiply(bone.restLocalQuat);
      }
      frameWorld.set(bone.name, worldQ.clone());
      const pfw = parentFrameWorld(bone);
      boneLocalQuats.set(bone.name, pfw.clone().invert().multiply(worldQ));
    }

    let rootLocalPos: THREE.Vector3 | null = null;
    if (rootBone) {
      const srcRestRoot = srcRestPos[srcRootIdx];
      const offset = new THREE.Vector3(...fr.root).sub(srcRestRoot);
      const worldOffset = offset.clone().applyQuaternion(axisConversion).multiplyScalar(rootScale);
      if (options.inPlace) {
        worldOffset.x = 0;
        worldOffset.z = 0;
      }
      const desiredWorldPos = rootBone.restWorldPos.clone().add(worldOffset);
      const invParentQuat = rootBone.parentWorldQuat.clone().invert();
      const local = desiredWorldPos.sub(rootBone.parentWorldPos).applyQuaternion(invParentQuat);
      const s = rootBone.parentWorldScale;
      rootLocalPos = new THREE.Vector3(
        s.x !== 0 ? local.x / s.x : local.x,
        s.y !== 0 ? local.y / s.y : local.y,
        s.z !== 0 ? local.z / s.z : local.z,
      );
    }
    return { boneLocalQuats, rootBoneName: rootBone ? rootBone.name : null, rootLocalPos };
  });

  return { frames, rootBoneName: rootBone ? rootBone.name : null, rootScale, axisConversion };
}

/** Apply one baked frame onto real bone nodes. Bind pose is restored by re-applying rest locals when needed (caller keeps copies). */
export function applyBakedFrame(baked: BakedRetarget, frameIndex: number, bonesByName: Map<string, TargetBone>): void {
  const fr = baked.frames[Math.min(frameIndex, baked.frames.length - 1)];
  if (!fr) return;
  fr.boneLocalQuats.forEach((q, name) => {
    const bone = bonesByName.get(name);
    if (bone) bone.node.quaternion.copy(q);
  });
  if (fr.rootBoneName && fr.rootLocalPos) {
    const bone = bonesByName.get(fr.rootBoneName);
    if (bone) bone.node.position.copy(fr.rootLocalPos);
  }
}

export function restoreBindPose(bones: TargetBone[]): void {
  for (const b of bones) {
    b.node.quaternion.copy(b.restLocalQuat);
    b.node.position.copy(b.restLocalPos);
  }
}

/**
 * Normalize an arbitrary-skeleton motion (e.g. BVH import) onto the canonical
 * skeleton by fitting rotations to its FK joint positions. Needed so the
 * correction pipeline (which reasons about footL/handR/etc.) can run.
 * `mapping` is canonical -> source joint name.
 */
export function normalizeToCanonical(
  motion: MotionAsset,
  mapping: Record<string, string>,
): MotionAsset {
  const src = motion.skeleton;
  const srcScale = legLength(src);
  const canonScale = legLength(CANONICAL_SKELETON);
  const k = srcScale > 0 && canonScale > 0 ? canonScale / srcScale : 1;
  const scaled: SkeletonDef = {
    id: CANONICAL_SKELETON.id,
    joints: CANONICAL_SKELETON.joints.map((j) => ({
      ...j,
      restOffset: [j.restOffset[0] * 1, j.restOffset[1] * 1, j.restOffset[2] * 1] as [number, number, number],
    })),
  };
  void scaled;
  const frames = motion.frames.map((fr) => {
    const localQuats = src.joints.map((_, i) => arrayToQuat(fr.q[i] ?? [0, 0, 0, 1]));
    const { positions } = forwardKinematics(src, new THREE.Vector3(...fr.root), localQuats);
    const posMap = new Map<string, THREE.Vector3>();
    const extra = new Map<string, THREE.Vector3>();
    for (const [canon, srcName] of Object.entries(mapping)) {
      const si = jointIndex(src, srcName);
      if (si >= 0) posMap.set(canon, positions[si].clone().multiplyScalar(k));
    }
    // Root position scaled around origin (source rest root height differs).
    const rootPos = new THREE.Vector3(...fr.root).multiplyScalar(k);
    const rootJoint = src.joints.findIndex((j) => !j.parent);
    if (rootJoint >= 0 && positions[rootJoint]) {
      rootPos.copy(positions[rootJoint]).multiplyScalar(k);
    }
    const basisHints: Record<string, { x: THREE.Vector3; up: THREE.Vector3 }> = {};
    const hipL = posMap.get("thighL");
    const hipR = posMap.get("thighR");
    const spineP = posMap.get("spine");
    const pelvisP = posMap.get("pelvis");
    if (hipL && hipR && spineP && pelvisP) {
      basisHints.pelvis = { x: hipL.clone().sub(hipR), up: spineP.clone().sub(pelvisP) };
    }
    const locals = fitRotationsFromPositions(CANONICAL_SKELETON, posMap, { extraPoints: extra, basisHints });
    const rootIdx = CANONICAL_SKELETON.joints.findIndex((j) => !j.parent);
    return {
      t: fr.t,
      root: [rootPos.x, rootPos.y, rootPos.z] as [number, number, number],
      rootQ: quatToArray(locals[rootIdx]) as [number, number, number, number],
      q: locals.map((q) => quatToArray(q)),
      c: CANONICAL_SKELETON.joints.map(() => 1),
    };
  });
  return createMotionAsset({
    name: motion.name,
    source: { ...motion.source, model: motion.source.model },
    fps: motion.fps,
    skeleton: CANONICAL_SKELETON,
    frames,
    contacts: [],
    provenance: [...motion.provenance, `Normalized to canonical skeleton (scale ${k.toFixed(3)})`],
  });
}

/**
 * Optional target-space foot locking on a baked retarget: for frames inside a
 * foot-contact interval, run two-bone CCD on the real target bone nodes so the
 * foot bone reaches the locked world target (converted from the canonical
 * corrected motion), then write the adjusted local quaternions back into the
 * baked frames. Bone lengths are never stretched — unreachable targets simply
 * extend the leg straight (same rule as RGB MoCap).
 */
export function applyTargetFootLock(
  rootObject: THREE.Object3D,
  bones: TargetBone[],
  baked: BakedRetarget,
  mapping: Record<string, string>,
  contacts: ContactInterval[],
  lockedFootWorldByFrame: Map<number, { joint: string; pos: THREE.Vector3 }[]>,
  featherFrames = 2,
): void {
  const bonesByName = new Map(bones.map((b) => [b.name, b] as const));
  const chainFor = (side: "L" | "R") => {
    const thigh = bonesByName.get(mapping[`thigh${side}`] ?? "");
    const shin = bonesByName.get(mapping[`shin${side}`] ?? "");
    const foot = bonesByName.get(mapping[`foot${side}`] ?? "");
    return thigh && shin && foot ? { thigh, shin, foot } : null;
  };
  const footContacts = contacts.filter((c) => c.kind === "foot");
  if (!footContacts.length) return;

  const worldPosOf = (bone: TargetBone) => bone.node.getWorldPosition(new THREE.Vector3());
  const worldQuatOf = (bone: TargetBone) => bone.node.getWorldQuaternion(new THREE.Quaternion());

  baked.frames.forEach((fr, fi) => {
    const targets = lockedFootWorldByFrame.get(fi);
    if (!targets?.length) return;
    applyBakedFrame(baked, fi, bonesByName);
    for (const target of targets) {
      const side = target.joint.endsWith("L") ? "L" : "R";
      const chain = chainFor(side);
      if (!chain) continue;
      // Feather: blend target with current foot pos near interval edges.
      const contact = footContacts.find(
        (c) => c.joint === target.joint && fi >= c.startFrame && fi <= c.endFrame,
      );
      let weight = 1;
      if (contact) {
        const edge = Math.min(fi - contact.startFrame, contact.endFrame - fi);
        weight = THREE.MathUtils.clamp(edge / Math.max(1, featherFrames), 0, 1);
      }
      rootObject.updateMatrixWorld(true);
      const current = worldPosOf(chain.foot);
      const goal = current.clone().lerp(target.pos, weight);
      for (let iter = 0; iter < 10; iter++) {
        rootObject.updateMatrixWorld(true);
        // Shin first, then thigh (CCD from effector upward).
        for (const jointBone of [chain.shin, chain.thigh]) {
          const jPos = worldPosOf(jointBone);
          const ePos = worldPosOf(chain.foot);
          const v1 = ePos.clone().sub(jPos);
          const v2 = goal.clone().sub(jPos);
          if (v1.lengthSq() < 1e-10 || v2.lengthSq() < 1e-10) continue;
          const qAlign = new THREE.Quaternion().setFromUnitVectors(v1.normalize(), v2.normalize());
          const parentQ = jointBone.node.parent
            ? jointBone.node.parent.getWorldQuaternion(new THREE.Quaternion())
            : new THREE.Quaternion();
          const newWorld = qAlign.multiply(worldQuatOf(jointBone));
          jointBone.node.quaternion.copy(parentQ.invert().multiply(newWorld));
          rootObject.updateMatrixWorld(true);
        }
        if (worldPosOf(chain.foot).distanceTo(goal) < 0.005) break;
      }
      // Write back locals for this chain.
      for (const b of [chain.thigh, chain.shin]) {
        fr.boneLocalQuats.set(b.name, b.node.quaternion.clone());
      }
    }
  });
  restoreBindPose(bones);
  rootObject.updateMatrixWorld(true);
}
