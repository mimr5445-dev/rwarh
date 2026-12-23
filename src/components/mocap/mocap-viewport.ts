import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";
import { ArticulatedHumanoid } from "@/motion/humanoid";
import type { CharacterAssetId } from "@/motion/catalog";
import {
  forwardKinematics,
  jointIndex,
  restWorldPositions,
} from "@/mocap/skeleton";
import { sampleMotionAt, type MotionAsset } from "@/mocap/format";
import {
  applyBakedFrame,
  autoMapBones,
  bakeRetarget,
  collectTargetBones,
  detectRestPose,
  restoreBindPose,
  type BakedRetarget,
  type TargetBone,
} from "@/mocap/retarget";

/**
 * 3D viewport for the Motion Capture Studio.
 *
 * Two character modes, one playback path:
 *  - Built-in RWS2 characters (ArticulatedHumanoid): poses are applied as
 *    canonical world quaternions via applyExternalPose().
 *  - Imported GLB humanoids: the motion is baked to per-bone local quaternions
 *    with bakeRetarget() (cached per motion+mapping) and applied to the real
 *    glTF bones — geometry/bind pose untouched.
 * The skeleton overlay draws the canonical FK joints in scene space.
 */

export type CameraPreset = "front" | "side" | "rear" | "top" | "free";

export interface GlbCharacterInfo {
  boneNames: string[];
  autoMapping: Record<string, string>;
  missingRequired: string[];
  restPose: string;
  triangleCount: number;
}

function radialTexture(inner: string, outer: string, size = 128): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner);
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class MocapViewport {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private container: HTMLElement;
  private builtin: ArticulatedHumanoid | null = null;
  private builtinShadowTex: THREE.Texture;
  private builtinGlowTex: THREE.Texture;
  private glbRoot: THREE.Object3D | null = null;
  private glbBones: TargetBone[] = [];
  private glbBonesByName = new Map<string, TargetBone>();
  private glbMapping: Record<string, string> | null = null;
  private baked: BakedRetarget | null = null;
  private bakedKey = "";
  private overlay: THREE.LineSegments;
  private overlayPoints: THREE.Points;
  private contactMarkers: THREE.Mesh[] = [];
  private resizeObserver: ResizeObserver;
  private disposed = false;
  showOverlay = true;
  private cameraTarget = new THREE.Vector3(0, 1, 0);

  constructor(container: HTMLElement) {
    this.container = container;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.width = "100%";
    this.renderer.domElement.style.height = "100%";
    this.renderer.domElement.style.display = "block";

    this.scene.background = new THREE.Color(0x0d1017);
    this.scene.fog = new THREE.Fog(0x0d1017, 8, 22);

    this.camera = new THREE.PerspectiveCamera(42, 1, 0.05, 100);
    this.camera.position.set(2.6, 1.6, 3.2);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.copy(this.cameraTarget);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.maxPolarAngle = Math.PI * 0.55;
    this.controls.minDistance = 0.8;
    this.controls.maxDistance = 12;

    const hemi = new THREE.HemisphereLight(0xdfe8ff, 0x1a140f, 0.75);
    const key = new THREE.DirectionalLight(0xffe3c2, 2.2);
    key.position.set(3.5, 5.5, 3);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = -4;
    key.shadow.camera.right = 4;
    key.shadow.camera.top = 4;
    key.shadow.camera.bottom = -4;
    key.shadow.bias = -0.0004;
    const rim = new THREE.DirectionalLight(0x7fb2ff, 1.1);
    rim.position.set(-3, 2.5, -3.5);
    this.scene.add(hemi, key, rim);

    // Ground: shadow catcher + grid + soft centre disc.
    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(9, 48),
      new THREE.ShadowMaterial({ opacity: 0.35 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    const grid = new THREE.GridHelper(12, 24, 0x3a4358, 0x232a3a);
    grid.position.y = 0.002;
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.55;
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(1.15, 40),
      new THREE.MeshBasicMaterial({ color: 0xf5924d, transparent: true, opacity: 0.07 }),
    );
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = 0.004;
    this.scene.add(ground, grid, disc);

    this.builtinShadowTex = radialTexture("rgba(0,0,0,0.55)", "rgba(0,0,0,0)");
    this.builtinGlowTex = radialTexture("rgba(245,146,77,0.35)", "rgba(245,146,77,0)");

    // Skeleton overlay (positions filled per frame).
    const overlayGeo = new THREE.BufferGeometry();
    overlayGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(3 * 2 * 64), 3));
    this.overlay = new THREE.LineSegments(
      overlayGeo,
      new THREE.LineBasicMaterial({ color: 0xffb066, transparent: true, opacity: 0.9 }),
    );
    this.overlay.frustumCulled = false;
    const pointsGeo = new THREE.BufferGeometry();
    pointsGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(3 * 64), 3));
    this.overlayPoints = new THREE.Points(
      pointsGeo,
      new THREE.PointsMaterial({ color: 0xffd9ae, size: 0.035, sizeAttenuation: true }),
    );
    this.overlayPoints.frustumCulled = false;
    this.scene.add(this.overlay, this.overlayPoints);

    for (let i = 0; i < 2; i++) {
      const marker = new THREE.Mesh(
        new THREE.RingGeometry(0.07, 0.1, 24),
        new THREE.MeshBasicMaterial({ color: 0x5ee08a, transparent: true, opacity: 0.9, side: THREE.DoubleSide }),
      );
      marker.rotation.x = -Math.PI / 2;
      marker.position.y = 0.012;
      marker.visible = false;
      this.contactMarkers.push(marker);
      this.scene.add(marker);
    }

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();
  }

  resize() {
    const w = this.container.clientWidth || 2;
    const h = this.container.clientHeight || 2;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  setCameraPreset(preset: CameraPreset) {
    const t = this.cameraTarget;
    const dist = 3.4;
    if (preset === "front") this.camera.position.set(t.x, t.y + 0.35, t.z + dist);
    else if (preset === "rear") this.camera.position.set(t.x, t.y + 0.35, t.z - dist);
    else if (preset === "side") this.camera.position.set(t.x + dist, t.y + 0.35, t.z);
    else if (preset === "top") this.camera.position.set(t.x, t.y + dist + 1.2, t.z + 0.02);
    this.controls.target.copy(t);
    this.controls.update();
  }

  setBuiltinCharacter(assetId: CharacterAssetId, label?: string) {
    this.clearGlb();
    if (this.builtin) {
      this.scene.remove(this.builtin.group);
      this.builtin.dispose();
      this.builtin = null;
    }
    const human = new ArticulatedHumanoid(`mocap-${assetId}`, assetId, label, this.builtinShadowTex, this.builtinGlowTex);
    human.setExternalPoseMode(true);
    human.group.position.set(0, 0, 0);
    this.builtin = human;
    this.scene.add(human.group);
  }

  private clearGlb() {
    if (this.glbRoot) {
      this.scene.remove(this.glbRoot);
      this.glbRoot = null;
    }
    this.glbBones = [];
    this.glbBonesByName = new Map();
    this.glbMapping = null;
    this.baked = null;
    this.bakedKey = "";
  }

  async loadGlb(buffer: ArrayBuffer): Promise<GlbCharacterInfo> {
    this.clearGlb();
    if (this.builtin) {
      this.scene.remove(this.builtin.group);
      this.builtin.dispose();
      this.builtin = null;
    }
    const loader = new GLTFLoader();
    const gltf = await loader.parseAsync(buffer, "");
    const root = gltf.scene;
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.castShadow = true;
        mesh.receiveShadow = false;
      }
    });
    this.scene.add(root);
    this.glbRoot = root;
    this.glbBones = collectTargetBones(root);
    this.glbBonesByName = new Map(this.glbBones.map((b) => [b.name, b] as const));

    const sourceJoints = ["pelvis", "spine", "chest", "neck", "head", "clavicleL", "upperArmL", "forearmL", "handL", "clavicleR", "upperArmR", "forearmR", "handR", "thighL", "shinL", "footL", "toeL", "thighR", "shinR", "footR", "toeR"];
    const auto = autoMapBones(sourceJoints, this.glbBones.map((b) => b.name));
    this.glbMapping = auto.mapping;

    // Normalize GLB scale/height: place feet near ground if the bind pose floats.
    root.updateMatrixWorld(true);
    let minY = Infinity;
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh && mesh.geometry) {
        mesh.geometry.computeBoundingBox();
        const bb = mesh.geometry.boundingBox!.clone().applyMatrix4(mesh.matrixWorld);
        minY = Math.min(minY, bb.min.y);
      }
    });
    if (Number.isFinite(minY) && Math.abs(minY) > 0.001 && Math.abs(minY) < 5) {
      root.position.y -= minY;
    }

    const posByCanonical: Record<string, THREE.Vector3> = {};
    for (const [canon, boneName] of Object.entries(auto.mapping)) {
      const bone = this.glbBonesByName.get(boneName);
      if (bone) posByCanonical[canon] = bone.restWorldPos.clone();
    }
    const rest = detectRestPose(posByCanonical);
    let triangles = 0;
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh && mesh.geometry) {
        const geo = mesh.geometry;
        triangles += (geo.index ? geo.index.count : geo.attributes.position.count) / 3;
      }
    });
    return {
      boneNames: this.glbBones.map((b) => b.name),
      autoMapping: auto.mapping,
      missingRequired: auto.missingRequired,
      restPose: rest.pose,
      triangleCount: Math.round(triangles),
    };
  }

  getGlbBones(): TargetBone[] {
    return this.glbBones;
  }

  setGlbMapping(mapping: Record<string, string> | null) {
    this.glbMapping = mapping;
    this.baked = null;
    this.bakedKey = "";
    if (this.glbBones.length) restoreBindPose(this.glbBones);
  }

  private ensureBaked(motion: MotionAsset): BakedRetarget | null {
    if (!this.glbRoot || !this.glbMapping) return null;
    const key = `${motion.id}|${motion.updatedAt}|${JSON.stringify(this.glbMapping)}`;
    if (this.baked && this.bakedKey === key) return this.baked;
    try {
      // Re-collect bind pose in case the scene graph moved since load.
      const bones = collectTargetBones(this.glbRoot);
      this.glbBones = bones;
      this.glbBonesByName = new Map(bones.map((b) => [b.name, b] as const));
      this.baked = bakeRetarget(motion, bones, { mapping: this.glbMapping, rootScale: "auto" });
      this.bakedKey = key;
      return this.baked;
    } catch {
      return null;
    }
  }

  /** Apply motion at clip-local time. focusContacts: feet currently in contact (for markers). */
  applyMotion(motion: MotionAsset | null, timeSec: number, activeContactFeet: string[] = []) {
    this.overlay.visible = this.showOverlay;
    this.overlayPoints.visible = this.showOverlay;
    if (!motion || !motion.frames.length) {
      this.contactMarkers.forEach((m) => (m.visible = false));
      return;
    }
    const sampled = sampleMotionAt(motion, timeSec);
    const fk = forwardKinematics(motion.skeleton, sampled.rootPosition, sampled.localQuats);
    const rest = restWorldPositions(motion.skeleton);
    const rootIdx = motion.skeleton.joints.findIndex((j) => !j.parent);

    if (this.builtin && !this.glbRoot) {
      const worldByName = new Map<string, THREE.Quaternion>();
      motion.skeleton.joints.forEach((j, i) => worldByName.set(j.name, fk.worldQuats[i]));
      const offset = sampled.rootPosition.clone().sub(rest[rootIdx]);
      this.builtin.applyExternalPose({ x: offset.x, y: offset.y, z: offset.z }, worldByName);
      this.updateOverlay(motion, fk.positions, null);
      this.updateContactMarkers(motion, fk.positions, activeContactFeet, null);
    } else if (this.glbRoot) {
      const baked = this.ensureBaked(motion);
      if (baked) {
        // Interpolate between baked frames.
        const fi = THREE.MathUtils.clamp(timeSec * motion.fps, 0, baked.frames.length - 1);
        const i0 = Math.floor(fi);
        const i1 = Math.min(baked.frames.length - 1, i0 + 1);
        const k = fi - i0;
        if (i0 === i1 || k < 0.001) {
          applyBakedFrame(baked, i0, this.glbBonesByName);
        } else {
          const f0 = baked.frames[i0];
          const f1 = baked.frames[i1];
          f0.boneLocalQuats.forEach((q0, name) => {
            const bone = this.glbBonesByName.get(name);
            const q1 = f1.boneLocalQuats.get(name);
            if (bone) bone.node.quaternion.copy(q0).slerp(q1 ?? q0, k);
          });
          if (f0.rootBoneName && f0.rootLocalPos && f1.rootLocalPos) {
            const bone = this.glbBonesByName.get(f0.rootBoneName);
            if (bone) bone.node.position.copy(f0.rootLocalPos).lerp(f1.rootLocalPos, k);
          }
        }
        this.glbRoot.updateMatrixWorld(true);
        this.updateOverlay(motion, fk.positions, baked);
        this.updateContactMarkers(motion, fk.positions, activeContactFeet, baked);
      }
    }
  }

  private toScenePoint(motion: MotionAsset, canonicalPos: THREE.Vector3, baked: BakedRetarget | null): THREE.Vector3 {
    if (!baked) return canonicalPos;
    const sk = motion.skeleton;
    const rest = restWorldPositions(sk);
    const rootIdx = sk.joints.findIndex((j) => !j.parent);
    const offset = canonicalPos.clone().sub(rest[rootIdx]).multiplyScalar(baked.rootScale);
    offset.applyQuaternion(baked.axisConversion);
    const rootBone = this.glbBonesByName.get(baked.rootBoneName ?? "");
    const base = rootBone ? rootBone.restWorldPos : new THREE.Vector3(0, rest[rootIdx].y, 0);
    return base.add(offset);
  }

  private updateOverlay(motion: MotionAsset, positions: THREE.Vector3[], baked: BakedRetarget | null) {
    if (!this.showOverlay) return;
    const sk = motion.skeleton;
    const lineAttr = this.overlay.geometry.getAttribute("position") as THREE.BufferAttribute;
    const pointAttr = this.overlayPoints.geometry.getAttribute("position") as THREE.BufferAttribute;
    let li = 0;
    let pi = 0;
    const scenePos = positions.map((p) => this.toScenePoint(motion, p, baked));
    sk.joints.forEach((j, i) => {
      const p = scenePos[i];
      if (p) {
        pointAttr.setXYZ(pi++, p.x, p.y, p.z);
      }
      if (j.parent) {
        const parentIdx = jointIndex(sk, j.parent);
        const a = scenePos[parentIdx];
        const b = scenePos[i];
        if (a && b && li + 1 < 64) {
          lineAttr.setXYZ(li * 2, a.x, a.y, a.z);
          lineAttr.setXYZ(li * 2 + 1, b.x, b.y, b.z);
          li++;
        }
      }
    });
    lineAttr.needsUpdate = true;
    pointAttr.needsUpdate = true;
    this.overlay.geometry.setDrawRange(0, li * 2);
    this.overlayPoints.geometry.setDrawRange(0, pi);
  }

  private updateContactMarkers(
    motion: MotionAsset,
    positions: THREE.Vector3[],
    activeFeet: string[],
    baked: BakedRetarget | null,
  ) {
    this.contactMarkers.forEach((marker, idx) => {
      const footName = activeFeet[idx];
      const ji = footName ? jointIndex(motion.skeleton, footName) : -1;
      if (!footName || ji < 0 || !positions[ji]) {
        marker.visible = false;
        return;
      }
      const p = this.toScenePoint(motion, positions[ji], baked);
      marker.position.set(p.x, 0.012, p.z);
      marker.visible = true;
    });
  }

  /** Export the GLB character + baked animation as a binary .glb (download-ready bytes). */
  async exportGlb(motion: MotionAsset): Promise<ArrayBuffer> {
    if (!this.glbRoot) throw new Error("GLB export needs an imported GLB character");
    const baked = this.ensureBaked(motion);
    if (!baked) throw new Error("Character is not mapped yet — complete the bone mapping first");
    restoreBindPose(this.glbBones);
    const times = motion.frames.map((f) => f.t);
    const tracks: THREE.KeyframeTrack[] = [];
    const boneNames = new Set<string>();
    baked.frames.forEach((f) => f.boneLocalQuats.forEach((_, n) => boneNames.add(n)));
    for (const name of boneNames) {
      const values: number[] = [];
      for (const f of baked.frames) {
        const q = f.boneLocalQuats.get(name);
        values.push(q?.x ?? 0, q?.y ?? 0, q?.z ?? 0, q?.w ?? 1);
      }
      tracks.push(new THREE.QuaternionKeyframeTrack(`${name}.quaternion`, times, values));
    }
    if (baked.rootBoneName) {
      const values: number[] = [];
      for (const f of baked.frames) {
        const p = f.rootLocalPos ?? new THREE.Vector3();
        values.push(p.x, p.y, p.z);
      }
      tracks.push(new THREE.VectorKeyframeTrack(`${baked.rootBoneName}.position`, times, values));
    }
    const clip = new THREE.AnimationClip(`${motion.name} (RWS2 Mocap)`, -1, tracks);
    const cloned = SkeletonUtils.clone(this.glbRoot);
    const exportScene = new THREE.Scene();
    exportScene.add(cloned);
    const exporter = new GLTFExporter();
    const result = await exporter.parseAsync(exportScene, { binary: true, animations: [clip] });
    if (!(result instanceof ArrayBuffer)) throw new Error("GLTFExporter did not produce binary output");
    return result;
  }

  render(dt: number) {
    if (this.disposed) return;
    this.controls.update();
    if (this.builtin) this.builtin.update(dt, performance.now() / 1000);
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.disposed = true;
    this.resizeObserver.disconnect();
    this.controls.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
