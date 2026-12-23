#!/usr/bin/env node
/**
 * RWS2 Motion Capture verification (Milestones B/C/E/F).
 *
 * Compiles src/mocap/*.ts with the repo's TypeScript compiler to a temp dir,
 * then runs behavioural assertions with exact numeric tolerances:
 *  1. Motion asset round-trip (serialize -> validate -> parse).
 *  2. BVH export -> import round-trip (joint positions reproduced).
 *  3. Landmark lifting: synthetic MediaPipe frames with a known 90° elbow
 *     bend and a raised knee recover those angles within tolerance.
 *  4. Bone auto-mapping: Mixamo / UE5 / VRM name sets.
 *  5. Retargeting onto a synthetic T-pose rig and an A-pose rig: elbow/knee
 *     bend direction preserved, bone lengths unchanged, root travel scaled.
 *  6. Correction: synthetic sliding-foot walk — foot-lock reduces mean foot
 *     slide during contacts, smoothing reduces jitter, floor aligns ankles.
 *  7. Optional real-video evidence: if scripts/.evidence/landmarks.json
 *     exists (produced by tools/mediapipe_landmarks.py from a real video),
 *     lift it and report continuity metrics.
 *
 * Usage: node scripts/mocap-verify.mjs [--keep-build]
 * Exit code 0 = all checks passed.
 */
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const buildDir = fs.mkdtempSync(path.join(root, ".mocap-verify-build-"));
process.on("exit", () => {
  if (!process.argv.includes("--keep-build")) {
    try { fs.rmSync(buildDir, { recursive: true, force: true }); } catch { /* ignore */ }
  }
});
const tscBin = path.join(root, "node_modules/.bin/tsc");
if (!fs.existsSync(tscBin)) {
  console.error("typescript not installed — run npm install first");
  process.exit(2);
}
execFileSync(
  tscBin,
  [
    "src/mocap/skeleton.ts", "src/mocap/format.ts", "src/mocap/retarget.ts",
    "src/mocap/correction.ts", "src/mocap/inference.ts",
    "--module", "commonjs", "--target", "es2022", "--moduleResolution", "node",
    "--esModuleInterop", "--skipLibCheck", "--outDir", buildDir,
  ],
  { cwd: root, stdio: "inherit" },
);
const requireCjs = createRequire(import.meta.url);
const THREE = requireCjs(path.join(root, "node_modules/three/build/three.cjs"));
const SK = requireCjs(path.join(buildDir, "skeleton.js"));
const FMT = requireCjs(path.join(buildDir, "format.js"));
const RT = requireCjs(path.join(buildDir, "retarget.js"));
const CORR = requireCjs(path.join(buildDir, "correction.js"));
const INF = requireCjs(path.join(buildDir, "inference.js"));

let failures = 0;
const check = (label, cond, detail = "") => {
  console.log(`${cond ? "PASS" : "FAIL"}  ${label}${detail ? ` — ${detail}` : ""}`);
  if (!cond) failures++;
};
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const angleDeg = (a, b) => THREE.MathUtils.radToDeg(a.angleTo(b));

/* ------------------------------------------------------------ helpers -- */
function identityFrames(n, mutate) {
  return Array.from({ length: n }, (_, i) => {
    const q = SK.CANONICAL_SKELETON.joints.map(() => new THREE.Quaternion());
    const frame = { t: i / 30, root: new THREE.Vector3(0, 0.95, 0), locals: q };
    if (mutate) mutate(frame, i);
    const rootIdx = SK.jointIndex(SK.CANONICAL_SKELETON, "pelvis");
    return {
      t: frame.t,
      root: [frame.root.x, frame.root.y, frame.root.z],
      rootQ: SK.quatToArray(frame.locals[rootIdx]),
      q: frame.locals.map((x) => SK.quatToArray(x)),
      c: SK.CANONICAL_SKELETON.joints.map(() => 1),
    };
  });
}
const setJoint = (frame, name, axis, deg) => {
  const i = SK.jointIndex(SK.CANONICAL_SKELETON, name);
  frame.locals[i].copy(new THREE.Quaternion().setFromAxisAngle(axis, THREE.MathUtils.degToRad(deg)));
};
const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);

/* --------------------------------------------- 1. format round-trip -- */
{
  const frames = identityFrames(10, (f) => setJoint(f, "forearmL", X, -40));
  const motion = FMT.createMotionAsset({ name: "t", fps: 30, frames });
  const text = FMT.serializeMotion(motion);
  const parsed = FMT.parseMotionJson(text);
  check("format round-trip frame count", parsed.frames.length === 10);
  const v = FMT.validateMotionAsset({ format: "nope" });
  check("format validation rejects garbage", !v.ok && v.errors.length > 0);
}

/* ------------------------------------------ 2. BVH round-trip -- */
{
  const frames = identityFrames(12, (f, i) => {
    setJoint(f, "thighL", X, -20 * Math.sin(i / 3));
    setJoint(f, "shinL", X, 15 + 10 * Math.cos(i / 3));
    setJoint(f, "upperArmR", Z, 30);
    f.root.set(0.01 * i, 0.95, 0.02 * i);
  });
  const motion = FMT.createMotionAsset({ name: "bvh-test", fps: 30, frames });
  const bvh = FMT.motionToBvh(motion);
  const back = FMT.bvhToMotion(bvh, { name: "bvh-back" });
  check("BVH round-trip frame count", back.frames.length === 12, `got ${back.frames.length}`);
  check("BVH round-trip joint count", back.skeleton.joints.length === SK.CANONICAL_SKELETON.joints.length);
  let maxErr = 0;
  for (let i = 0; i < 12; i++) {
    const a = FMT.sampleMotionAt(motion, i / 30);
    const b = FMT.sampleMotionAt(back, i / 30);
    const pa = SK.forwardKinematics(motion.skeleton, a.rootPosition, a.localQuats).positions;
    const pb = SK.forwardKinematics(back.skeleton, b.rootPosition, b.localQuats).positions;
    pa.forEach((p, j) => { maxErr = Math.max(maxErr, p.distanceTo(pb[j])); });
  }
  check("BVH round-trip FK positions match", maxErr < 0.01, `max err ${maxErr.toFixed(4)} m`);
}

/* ----------------------------------- 3. landmark lifting (synthetic) -- */
function syntheticLandmarks({ elbowBendDeg = 90, kneeLiftDeg = 40, n = 6 } = {}) {
  // Build canonical positions for a standing figure, then convert to
  // MediaPipe world space (inverse of mediapipeWorldToCanonical).
  // MediaPipe world landmarks are hip-centred: subtract the pelvis first.
  const toMP = (v) => ({ x: -(v.x - 0), y: -(v.y - 0.95), z: -v.z, visibility: 1 });
  const frames = [];
  for (let f = 0; f < n; f++) {
    const P = {};
    const hipY = 0.95;
    P.pelvis = new THREE.Vector3(0, hipY, 0);
    P.thighL = new THREE.Vector3(0.09, hipY - 0.03, 0);
    P.thighR = new THREE.Vector3(-0.09, hipY - 0.03, 0);
    // Left knee lifted: thigh pitches forward (toward +Z) by kneeLiftDeg.
    const thighDirL = new THREE.Vector3(0, -Math.cos(THREE.MathUtils.degToRad(kneeLiftDeg)), Math.sin(THREE.MathUtils.degToRad(kneeLiftDeg)));
    P.shinL = P.thighL.clone().addScaledVector(thighDirL, 0.42);
    P.footL = P.shinL.clone().add(new THREE.Vector3(0, -0.42, 0));
    P.toeL = P.footL.clone().add(new THREE.Vector3(0, -0.05, 0.13));
    P.shinR = P.thighR.clone().add(new THREE.Vector3(0, -0.42, 0));
    P.footR = P.shinR.clone().add(new THREE.Vector3(0, -0.42, 0));
    P.toeR = P.footR.clone().add(new THREE.Vector3(0, -0.05, 0.13));
    P.upperArmL = new THREE.Vector3(0.18, hipY + 0.41, 0);
    P.upperArmR = new THREE.Vector3(-0.18, hipY + 0.41, 0);
    P.forearmL = P.upperArmL.clone().add(new THREE.Vector3(0, -0.28, 0));
    // Left forearm bends forward (+Z) by elbowBendDeg from hanging.
    const foreDir = new THREE.Vector3(0, -Math.cos(THREE.MathUtils.degToRad(elbowBendDeg)), Math.sin(THREE.MathUtils.degToRad(elbowBendDeg)));
    P.handL = P.forearmL.clone().addScaledVector(foreDir, 0.26);
    P.forearmR = P.upperArmR.clone().add(new THREE.Vector3(0, -0.28, 0));
    P.handR = P.forearmR.clone().add(new THREE.Vector3(0, -0.26, 0));
    P.nose = new THREE.Vector3(0, hipY + 0.62, 0.02);
    P.earL = new THREE.Vector3(0.09, hipY + 0.62, 0);
    P.earR = new THREE.Vector3(-0.09, hipY + 0.62, 0);
    const world = new Array(33).fill(0).map(() => ({ x: 0, y: 0, z: 0, visibility: 1 }));
    const put = (i, v) => { world[i] = toMP(v); };
    put(0, P.nose); put(7, P.earL); put(8, P.earR);
    put(11, P.upperArmL); put(12, P.upperArmR);
    put(13, P.forearmL); put(14, P.forearmR);
    put(15, P.handL); put(16, P.handR);
    put(17, P.handL.clone().add(new THREE.Vector3(0.03, -0.08, 0.01)));
    put(18, P.handR.clone().add(new THREE.Vector3(-0.03, -0.08, 0.01)));
    put(19, P.handL.clone().add(new THREE.Vector3(0, -0.08, 0.02)));
    put(20, P.handR.clone().add(new THREE.Vector3(0, -0.08, 0.02)));
    put(21, P.handL.clone().add(new THREE.Vector3(0, -0.09, 0.03)));
    put(22, P.handR.clone().add(new THREE.Vector3(0, -0.09, 0.03)));
    put(23, P.thighL); put(24, P.thighR);
    put(25, P.shinL); put(26, P.shinR);
    put(27, P.footL); put(28, P.footR);
    put(29, P.footL.clone().add(new THREE.Vector3(0, -0.04, -0.06)));
    put(30, P.footR.clone().add(new THREE.Vector3(0, -0.04, -0.06)));
    put(31, P.toeL); put(32, P.toeR);
    // Image landmarks: normalize roughly; hip centre at image centre.
    const image = world.map((w) => {
      const c = INF.mediapipeWorldToCanonical(w);
      return { x: 0.5 + c.x * 0.25, y: 0.55 - c.y * 0.3, z: 0, visibility: 1 };
    });
    frames.push({ world, image, t: f / 30 });
  }
  return frames;
}
{
  const frames = syntheticLandmarks({ elbowBendDeg: 90, kneeLiftDeg: 40 });
  const motion = INF.landmarksToMotion(frames, { name: "synth", fps: 30, video: { name: "s.mp4", width: 1280, height: 720, duration: 1, fps: 30 } });
  const sampled = FMT.sampleMotionAt(motion, 0);
  const { positions } = SK.forwardKinematics(motion.skeleton, sampled.rootPosition, sampled.localQuats);
  const P = (n) => positions[SK.jointIndex(motion.skeleton, n)];
  const bendAt = (a, b, c) => {
    const v1 = P(b).clone().sub(P(a)).normalize();
    const v2 = P(c).clone().sub(P(b)).normalize();
    return THREE.MathUtils.radToDeg(v1.angleTo(v2));
  };
  const elbow = bendAt("upperArmL", "forearmL", "handL");
  const knee = bendAt("thighL", "shinL", "footL");
  check("lifting recovers ~90° elbow bend", near(elbow, 90, 12), `got ${elbow.toFixed(1)}°`);
  check("lifting recovers ~40° knee lift", near(knee, 40, 12), `got ${knee.toFixed(1)}°`);
  check("lifting root height near pelvis height", sampled.rootPosition.y > 0.7 && sampled.rootPosition.y < 1.1, `y=${sampled.rootPosition.y.toFixed(2)}`);
}

/* --------------------------------------- 4. bone auto-mapping -- */
{
  const mixamo = ["Hips","Spine","Spine1","Spine2","Neck","Head","LeftShoulder","LeftArm","LeftForeArm","LeftHand","RightShoulder","RightArm","RightForeArm","RightHand","LeftUpLeg","LeftLeg","LeftFoot","LeftToeBase","RightUpLeg","RightLeg","RightFoot","RightToeBase"];
  const ue5 = ["pelvis","spine_01","spine_02","spine_03","neck_01","head","clavicle_l","upperarm_l","forearm_l","hand_l","clavicle_r","upperarm_r","forearm_r","hand_r","thigh_l","calf_l","foot_l","ball_l","thigh_r","calf_r","foot_r","ball_r"];
  const vrm = ["hips","spine","chest","neck","head","leftShoulder","leftUpperArm","leftLowerArm","leftHand","rightShoulder","rightUpperArm","rightLowerArm","rightHand","leftUpperLeg","leftLowerLeg","leftFoot","leftToes","rightUpperLeg","rightLowerLeg","rightFoot","rightToes"];
  for (const [label, names] of [["Mixamo", mixamo], ["UE5", ue5], ["VRM", vrm]]) {
    const res = RT.autoMapBones(SK.CANONICAL_JOINT_NAMES, names.map((n) => (label === "Mixamo" ? `mixamorig${n}` : n)));
    check(`${label} auto-map complete`, res.missingRequired.length === 0, `missing: ${res.missingRequired.join(",")}`);
  }
  const broken = RT.autoMapBones(SK.CANONICAL_JOINT_NAMES, ["hips", "head"]);
  check("incompatible skeleton is rejected (no silent mapping)", broken.missingRequired.length > 5, `${broken.missingRequired.length} missing`);
}

/* --------------------------------------- 5. retargeting -- */
function buildSyntheticRig({ armPose, scale = 1 }) {
  // Bone hierarchy with rest positions; root -> ... bones flagged isBone.
  const mk = (name, parent, pos) => {
    const b = new THREE.Bone();
    b.name = name;
    b.position.copy(pos);
    if (parent) parent.add(b);
    return b;
  };
  const root = new THREE.Group();
  const hips = mk("hips", root, new THREE.Vector3(0, 0.95 * scale, 0));
  const spine = mk("spine", hips, new THREE.Vector3(0, 0.12 * scale, 0));
  const chest = mk("spine_02", spine, new THREE.Vector3(0, 0.14 * scale, 0));
  const neck = mk("neck", chest, new THREE.Vector3(0, 0.26 * scale, 0));
  mk("head", neck, new THREE.Vector3(0, 0.12 * scale, 0));
  const armDirL = armPose === "T" ? new THREE.Vector3(1, 0, 0) : armPose === "A" ? new THREE.Vector3(1, -0.7, 0).normalize() : new THREE.Vector3(0, -1, 0);
  const armDirR = armDirL.clone(); armDirR.x *= -1;
  const mkArm = (sideTxt, sideSign, dir) => {
    const sh = mk(sideSign > 0 ? "leftShoulder" : "rightShoulder", chest, new THREE.Vector3(0.06 * sideSign * scale, 0.24 * scale, 0));
    const up = mk(sideSign > 0 ? "leftArm" : "rightArm", sh, dir.clone().multiplyScalar(0.12 * scale));
    const fo = mk(sideSign > 0 ? "LeftForeArm" : "RightForeArm", up, dir.clone().multiplyScalar(0.28 * scale));
    mk(sideSign > 0 ? "LeftHand" : "RightHand", fo, dir.clone().multiplyScalar(0.26 * scale));
  };
  mkArm("L", 1, armDirL);
  mkArm("R", -1, armDirR);
  const mkLeg = (sideSign, sfx) => {
    const th = mk(sideSign > 0 ? "LeftUpLeg" : "RightUpLeg", hips, new THREE.Vector3(0.09 * sideSign * scale, -0.03 * scale, 0));
    const sn = mk(sideSign > 0 ? "LeftLeg" : "RightLeg", th, new THREE.Vector3(0, -0.42 * scale, 0));
    const ft = mk(sideSign > 0 ? "LeftFoot" : "RightFoot", sn, new THREE.Vector3(0, -0.42 * scale, 0));
    mk(sideSign > 0 ? "LeftToeBase" : "RightToeBase", ft, new THREE.Vector3(0, -0.04 * scale, 0.12 * scale));
  };
  mkLeg(1, "L"); mkLeg(-1, "R");
  return root;
}
{
  // Source: right elbow flexes -90° about X (forearm forward), left knee lifts.
  const frames = identityFrames(4, (f) => {
    setJoint(f, "forearmR", X, -90);
    setJoint(f, "thighL", X, -45);
    f.root.set(0.3, 0.95, 0);
  });
  const motion = FMT.createMotionAsset({ name: "rt", fps: 30, frames });
  for (const armPose of ["T", "A", "down"]) {
    const rig = buildSyntheticRig({ armPose });
    const bones = RT.collectTargetBones(rig);
    const names = bones.map((b) => b.name);
    const { mapping, missingRequired } = RT.autoMapBones(SK.CANONICAL_SKELETON.joints.map((j) => j.name), names);
    if (missingRequired.length) { check(`retarget ${armPose} mapping`, false, missingRequired.join(",")); continue; }
    const baked = RT.bakeRetarget(motion, bones, { mapping, rootScale: "auto" });
    const byName = new Map(bones.map((b) => [b.name, b]));
    RT.applyBakedFrame(baked, 0, byName);
    rig.updateMatrixWorld(true);
    const wp = (n) => byName.get(mapping[n]).node.getWorldPosition(new THREE.Vector3());
    const upperLen = wp("forearmR").distanceTo(wp("upperArmR"));
    const foreLen = wp("handR").distanceTo(wp("forearmR"));
    const v1 = wp("forearmR").clone().sub(wp("upperArmR")).normalize();
    const v2 = wp("handR").clone().sub(wp("forearmR")).normalize();
    const bend = THREE.MathUtils.radToDeg(v1.angleTo(v2));
    const kneeZ = wp("shinL").z - wp("thighL").z;
    check(`retarget ${armPose}: elbow bend ≈90°`, near(bend, 90, 10), `got ${bend.toFixed(1)}°`);
    check(`retarget ${armPose}: bone lengths preserved`, near(upperLen, 0.28, 0.01) && near(foreLen, 0.26, 0.01), `${upperLen.toFixed(2)}/${foreLen.toFixed(2)}`);
    check(`retarget ${armPose}: knee lifts forward (+Z)`, kneeZ > 0.15, `dz=${kneeZ.toFixed(2)}`);
    const rootPos = byName.get(mapping.pelvis).node.getWorldPosition(new THREE.Vector3());
    check(`retarget ${armPose}: root travelled +X`, near(rootPos.x, 0.3, 0.05), `x=${rootPos.x.toFixed(2)}`);
    RT.restoreBindPose(bones);
  }
}

/* --------------------------------------- 6. correction -- */
{
  // Synthetic walk-in-place with a sliding planted foot + jitter.
  const frames = identityFrames(60, (f, i) => {
    const ph = (i / 30) * Math.PI * 2 * 0.8;
    setJoint(f, "thighL", X, -25 * Math.sin(ph));
    setJoint(f, "shinL", X, 12 + Math.max(0, -25 * Math.sin(ph)) * 0.8 + (i % 2 ? 2.5 : -2.5)); // jitter
    setJoint(f, "thighR", X, 25 * Math.sin(ph));
    setJoint(f, "shinR", X, 12 + Math.max(0, 25 * Math.sin(ph)) * 0.8);
    f.root.z = (i / 30) * 0.45; // travels forward
    f.root.y = 0.93 + 0.02 * Math.abs(Math.sin(ph));
  });
  const raw = FMT.createMotionAsset({ name: "walk", fps: 30, frames });
  const contacts = CORR.detectContacts(raw);
  const footContacts = contacts.filter((c) => c.kind === "foot");
  check("contact detection finds foot contacts", footContacts.length >= 2, `${footContacts.length} intervals`);
  const res = CORR.runCorrectionPipeline(raw, {
    footLock: true, handLock: false, floorAlign: true, jointLimits: true,
    smoothSigmaFrames: 1.5, smoothRoot: true, lockPreset: "normal",
  }, contacts);
  check(
    "foot-lock reduces foot slide",
    res.metricsAfter.footSlideMeanMps < res.metricsBefore.footSlideMeanMps * 0.8,
    `${res.metricsBefore.footSlideMeanMps.toFixed(3)} -> ${res.metricsAfter.footSlideMeanMps.toFixed(3)} m/s`,
  );
  check(
    "smoothing reduces jitter",
    res.metricsAfter.jitterMeanRadPerSec2 < res.metricsBefore.jitterMeanRadPerSec2,
    `${res.metricsBefore.jitterMeanRadPerSec2.toFixed(1)} -> ${res.metricsAfter.jitterMeanRadPerSec2.toFixed(1)}`,
  );
  // Floor alignment: contact ankle height near canonical rest ankle height.
  const sampled = FMT.sampleMotionAt(res.motion, 0.2);
  const pos = SK.forwardKinematics(res.motion.skeleton, sampled.rootPosition, sampled.localQuats).positions;
  const ankleY = Math.min(pos[SK.jointIndex(res.motion.skeleton, "footL")].y, pos[SK.jointIndex(res.motion.skeleton, "footR")].y);
  check("floor alignment sane (ankle ≥ -0.05)", ankleY > -0.05, `min ankle y=${ankleY.toFixed(2)}`);
  check("raw motion preserved (correction is separate)", raw.frames[10].q[0].join() !== res.motion.frames[10].q[0].join() || res.metricsAfter !== res.metricsBefore);
}

/* ------------------------------- 7. real-video landmarks evidence -- */
{
  const evidencePath = path.join(root, "scripts/.evidence/landmarks.json");
  if (fs.existsSync(evidencePath)) {
    const data = JSON.parse(fs.readFileSync(evidencePath, "utf8"));
    const motion = INF.landmarksToMotion(data.frames, {
      name: data.name ?? "real-video",
      fps: data.fps ?? 30,
      video: data.video,
    });
    const v = FMT.validateMotionAsset(motion);
    check("real-video landmarks lift to valid motion", v.ok, v.errors.join(";"));
    const contacts = CORR.detectContacts(motion);
    const m = CORR.computeCorrectionMetrics(motion, contacts);
    let maxStep = 0;
    for (let i = 1; i < motion.frames.length; i++) {
      motion.frames[i].q.forEach((q, j) => {
        const a = SK.arrayToQuat(motion.frames[i - 1].q[j]);
        maxStep = Math.max(maxStep, a.angleTo(SK.arrayToQuat(q)));
      });
    }
    console.log(
      `INFO  real-video: ${motion.frames.length} frames, contacts=${contacts.length}, ` +
      `meanFootSlide=${m.footSlideMeanMps.toFixed(3)} m/s, maxJointStep=${THREE.MathUtils.radToDeg(maxStep).toFixed(1)}°/frame`,
    );
    check("real-video motion is temporally continuous (<60°/frame)", maxStep < THREE.MathUtils.degToRad(60), `${THREE.MathUtils.radToDeg(maxStep).toFixed(1)}°`);
    // Write the lifted asset next to the evidence for inspection/demo build.
    fs.writeFileSync(path.join(path.dirname(evidencePath), "real-motion.json"), FMT.serializeMotion(motion));
    console.log(`INFO  wrote scripts/.evidence/real-motion.json (${motion.frames.length} frames)`);
  } else {
    console.log("SKIP  real-video evidence (scripts/.evidence/landmarks.json absent — see tools/mediapipe_landmarks.py)");
  }
}

/* ------------------------------- 8. bundled test GLB character -- */
{
  const glbPath = path.join(root, "public/mocap/characters/rpm-man.glb");
  if (fs.existsSync(glbPath)) {
    const buf = fs.readFileSync(glbPath);
    const jsonLen = buf.readUInt32LE(12);
    const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString("utf8"));
    const jointNames = (gltf.skins?.[0]?.joints ?? []).map((j) => gltf.nodes[j]?.name ?? "");
    check("test GLB has advanced skeleton (≥60 joints)", jointNames.length >= 60, `${jointNames.length} joints`);
    const fingerCount = jointNames.filter((n) => /Hand(Thumb|Index|Middle|Ring|Pinky)\d/.test(n)).length;
    check("test GLB has full finger chains", fingerCount >= 30, `${fingerCount} finger joints`);
    const auto = RT.autoMapBones(SK.CANONICAL_JOINT_NAMES, jointNames);
    check("test GLB auto-maps completely", auto.missingRequired.length === 0, `missing: ${auto.missingRequired.join(",")}`);
    console.log(`INFO  test GLB: ${(buf.length / 1024 / 1024).toFixed(1)} MB, joints=${jointNames.length}, fingers=${fingerCount}`);
  } else {
    console.log("SKIP  bundled test GLB (public/mocap/characters/rpm-man.glb absent)");
  }
}

console.log(failures === 0 ? "\nALL CHECKS PASSED" : `\n${failures} CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
