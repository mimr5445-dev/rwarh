// المسرح ثلاثي الأبعاد: تحميل الأصول، بناء المكان، وتحريك الأصدقاء من الحالة المحسوبة عند الزمن t.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";
import { buildEnvironment } from "./environments";
import { SPECIES, type Actor, type Mood, type Project, type SceneId } from "./model";
import type { SceneState } from "./evaluate";

const BASE = import.meta.env.BASE_URL;
const MODEL_PATH = (id: string) => `${BASE}assets/models/${id}.glb`;

const HEADS = ["Head", "head", "Neck3", "Neck2"];
const EARS = ["Ear3.L", "Ear3.R", "Ear2.L", "Ear2.R", "Ear1.L", "Ear1.R"];
const TAILS = ["Tail1", "Tail2", "Tail3", "Tail4"];

export const MOOD_CONFIG: Record<
  Mood,
  {
    skyTop: number;
    skyHorizon: number;
    sun: number;
    sunIntensity: number;
    hemiSky: number;
    hemiGround: number;
    hemiIntensity: number;
    fog: number;
    fogNear: number;
    fogFar: number;
    stars: number;
    sunDir: [number, number, number];
  }
> = {
  day: {
    skyTop: 0x77c9f2,
    skyHorizon: 0xf3fbff,
    sun: 0xfff4d6,
    sunIntensity: 2.5,
    hemiSky: 0xcdeeff,
    hemiGround: 0x88a866,
    hemiIntensity: 1.15,
    fog: 0xe7f6f4,
    fogNear: 20,
    fogFar: 58,
    stars: 0,
    sunDir: [4, 8, 6],
  },
  sunset: {
    skyTop: 0x8087cd,
    skyHorizon: 0xffc89a,
    sun: 0xffc58f,
    sunIntensity: 2.35,
    hemiSky: 0xffd7bb,
    hemiGround: 0x6d6a48,
    hemiIntensity: 0.95,
    fog: 0xf6c7a2,
    fogNear: 18,
    fogFar: 52,
    stars: 0,
    sunDir: [-5, 3.2, 5],
  },
  night: {
    skyTop: 0x121a3d,
    skyHorizon: 0x4b5f97,
    sun: 0xc7d8ff,
    sunIntensity: 1.0,
    hemiSky: 0x415a8f,
    hemiGround: 0x1d2a26,
    hemiIntensity: 0.62,
    fog: 0x27335a,
    fogNear: 16,
    fogFar: 48,
    stars: 1,
    sunDir: [-4, 7, 4],
  },
};

const SCENE_LIGHT: Record<SceneId, { intensity: number; ambient: number }> = {
  forest: { intensity: 1, ambient: 1 },
  garden: { intensity: 1.05, ambient: 1.05 },
  room: { intensity: 0.8, ambient: 0.9 },
  beach: { intensity: 1.15, ambient: 1.15 },
  snow: { intensity: 1.1, ambient: 1.2 },
  camp: { intensity: 0.95, ambient: 0.95 },
};

function gradientMap(): THREE.DataTexture {
  const data = new Uint8Array([70, 130, 195, 255]);
  const tex = new THREE.DataTexture(data, data.length, 1, THREE.RedFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

function toonMaterial(base: THREE.Material, map: THREE.DataTexture, color?: number): THREE.Material {
  const src = base as THREE.MeshStandardMaterial;
  const mat = new THREE.MeshToonMaterial({
    color: color ?? src.color?.clone() ?? new THREE.Color(0xffffff),
    gradientMap: map,
    transparent: src.transparent,
    opacity: src.opacity,
    side: src.side,
    vertexColors: src.vertexColors,
  });
  mat.name = base.name;
  return mat;
}

export interface ModelAsset {
  scene: THREE.Group;
  bbox: THREE.Box3;
  clips: THREE.AnimationClip[];
}

export class Assets {
  private loader = new GLTFLoader();
  private models = new Map<string, ModelAsset>();
  private map = gradientMap();
  private queue: string[] = [];

  constructor(ids: string[]) {
    this.queue = [...new Set(ids)];
  }

  async load(onStep?: (done: number, total: number, id: string) => void): Promise<void> {
    let done = 0;
    const total = this.queue.length;
    const worker = async () => {
      while (this.queue.length) {
        const id = this.queue.shift()!;
        const gltf = await this.loader.loadAsync(MODEL_PATH(id));
        const scene = gltf.scene;
        scene.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (!mesh.isMesh) return;
          if (mesh.geometry) {
            if (mesh.geometry.index) {
              const g = mesh.geometry.toNonIndexed();
              mesh.geometry.dispose();
              mesh.geometry = g;
            }
            mesh.geometry.computeVertexNormals();
          }
          const convert = (m: THREE.Material) => toonMaterial(m, this.map);
          mesh.material = Array.isArray(mesh.material) ? mesh.material.map(convert) : convert(mesh.material);
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          mesh.frustumCulled = false;
        });
        const bbox = new THREE.Box3().setFromObject(scene);
        this.models.set(id, { scene, bbox, clips: gltf.animations });
        done++;
        onStep?.(done, total, id);
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
  }

  get(id: string): ModelAsset | undefined {
    return this.models.get(id);
  }

  instance(id: string): THREE.Object3D | null {
    const asset = this.models.get(id);
    if (!asset) return null;
    const clone = SkeletonUtils.clone(asset.scene);
    return clone;
  }

  size(id: string): THREE.Vector3 {
    const a = this.models.get(id);
    if (!a) return new THREE.Vector3(1, 1, 1);
    return a.bbox.getSize(new THREE.Vector3());
  }
}

function disposeTree(root: THREE.Object3D) {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.geometry?.dispose?.();
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) m?.dispose?.();
    }
  });
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface ActorRig {
  actor: Actor;
  group: THREE.Group;
  model: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  actions: Map<string, THREE.AnimationAction>;
  head: THREE.Object3D | null;
  ears: THREE.Object3D[];
  tails: THREE.Object3D[];
  shadow: THREE.Mesh;
  materials: { mat: THREE.MeshToonMaterial; original: THREE.Color; name: string; role: "fur" | "light" | "dark" | "keep" }[];
  visible: number;
  baseY: number;
  bodyBone: THREE.Object3D | null;
}

function paletteRole(name: string, luminance: number): "fur" | "light" | "dark" | "keep" {
  const n = name.toLowerCase();
  if (n.includes("eye") || n.includes("nose") || n.includes("hoof") || n.includes("horn") || n.includes("muzzle")) return "keep";
  if (n.includes("light") || n.includes("white")) return "light";
  if (n.includes("dark") || n.includes("black")) return "dark";
  if (n.includes("main") || n.includes("material") || n === "") {
    if (luminance > 0.72) return "light";
    if (luminance < 0.16) return "keep";
    return "fur";
  }
  return luminance > 0.72 ? "light" : "fur";
}

function shadowTexture(): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, "rgba(40,30,20,0.55)");
  g.addColorStop(0.55, "rgba(40,30,20,0.28)");
  g.addColorStop(1, "rgba(40,30,20,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 220);
  private assets: Assets;
  private env = new THREE.Group();
  private actorLayer = new THREE.Group();
  private particles: THREE.Points | null = null;
  private particleMat: THREE.PointsMaterial | null = null;
  private sun = new THREE.DirectionalLight(0xffffff, 2);
  private rim = new THREE.DirectionalLight(0x9fd8ff, 0.6);
  private hemi = new THREE.HemisphereLight(0xffffff, 0x445533, 1);
  private roomLight = new THREE.PointLight(0xffd9a0, 0, 12, 2);
  private skyDome: THREE.Mesh | null = null;
  private skyMat: THREE.ShaderMaterial | null = null;
  private stars: THREE.Points | null = null;
  private cloudGroup = new THREE.Group();
  private rigs = new Map<string, ActorRig>();
  private sceneId: SceneId | null = null;
  private moodKey: Mood | null = null;
  private sharedShadow = shadowTexture();
  private lastLook = new THREE.Vector3();

  constructor(canvas: HTMLCanvasElement, ids: string[]) {
    this.assets = new Assets(ids);
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
      preserveDrawingBuffer: true,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setClearColor(0xe7f6f4, 1);

    this.scene.add(this.env);
    this.scene.add(this.actorLayer);
    this.scene.add(this.hemi);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.camera.near = 0.5;
    this.sun.shadow.camera.far = 40;
    this.sun.shadow.camera.left = -11;
    this.sun.shadow.camera.right = 11;
    this.sun.shadow.camera.top = 11;
    this.sun.shadow.camera.bottom = -11;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.025;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);
    this.rim.position.set(-6, 5, -7);
    this.scene.add(this.rim);
    this.scene.add(this.roomLight);
    this.scene.add(this.cloudGroup);
    this.makeSky();
  }

  async load(onStep?: (done: number, total: number, id: string) => void) {
    await this.assets.load(onStep);
  }

  private makeSky() {
    const geo = new THREE.SphereGeometry(110, 32, 16);
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x77c9f2) },
        horizonColor: { value: new THREE.Color(0xf3fbff) },
        sunColor: { value: new THREE.Color(0xfff4d6) },
        sunDir: { value: new THREE.Vector3(0.3, 0.4, 0.8).normalize() },
        mixAmount: { value: 1 },
      },
      vertexShader: `varying vec3 vWorld;
        void main(){ vec4 wp = modelMatrix * vec4(position,1.0); vWorld = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`,
      fragmentShader: `varying vec3 vWorld; uniform vec3 topColor; uniform vec3 horizonColor; uniform vec3 sunColor; uniform vec3 sunDir; uniform float mixAmount;
        void main(){
          vec3 dir = normalize(vWorld);
          float h = smoothstep(-0.08, 0.55, dir.y);
          vec3 col = mix(horizonColor, topColor, h);
          float glow = pow(max(dot(dir, normalize(sunDir)), 0.0), 18.0);
          col += sunColor * glow * 0.35;
          float disc = smoothstep(0.9985, 0.9995, dot(dir, normalize(sunDir)));
          col = mix(col, sunColor, disc * 0.9);
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    const dome = new THREE.Mesh(geo, mat);
    dome.frustumCulled = false;
    this.scene.add(dome);
    this.skyDome = dome;
    this.skyMat = mat;

    const starGeo = new THREE.BufferGeometry();
    const pts: number[] = [];
    const rand = mulberry32(99);
    for (let i = 0; i < 260; i++) {
      const theta = rand() * Math.PI * 2;
      const phi = Math.acos(rand() * 0.85 + 0.1);
      const r = 95;
      pts.push(Math.sin(phi) * Math.cos(theta) * r, Math.cos(phi) * r, Math.sin(phi) * Math.sin(theta) * r);
    }
    starGeo.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    const starMat = new THREE.PointsMaterial({ color: 0xfff6d8, size: 0.42, sizeAttenuation: true, transparent: true, opacity: 0, depthWrite: false, fog: false });
    this.stars = new THREE.Points(starGeo, starMat);
    this.stars.frustumCulled = false;
    this.scene.add(this.stars);
  }

  private applyMood(mood: Mood) {
    const c = MOOD_CONFIG[mood];
    if (this.skyMat) {
      this.skyMat.uniforms.topColor.value.setHex(c.skyTop);
      this.skyMat.uniforms.horizonColor.value.setHex(c.skyHorizon);
      this.skyMat.uniforms.sunColor.value.setHex(c.sun);
      this.skyMat.uniforms.sunDir.value.set(...c.sunDir).normalize();
    }
    this.sun.color.setHex(c.sun);
    this.sun.intensity = c.sunIntensity;
    this.sun.position.set(c.sunDir[0], c.sunDir[1], c.sunDir[2]);
    this.sun.target.position.set(0, 0, 0);
    this.hemi.color.setHex(c.hemiSky);
    this.hemi.groundColor.setHex(c.hemiGround);
    this.hemi.intensity = c.hemiIntensity;
    this.scene.fog = new THREE.Fog(c.fog, c.fogNear, c.fogFar);
    this.renderer.setClearColor(c.fog, 1);
    if (this.stars) (this.stars.material as THREE.PointsMaterial).opacity = c.stars;
    this.rim.intensity = mood === "night" ? 0.35 : 0.55;
    this.roomLight.intensity = mood === "night" ? 6 : mood === "sunset" ? 3 : 0;
    this.roomLight.color.setHex(mood === "night" ? 0xffc98a : 0xffe0b0);
    const isRoom = this.sceneId === "room";
    if (this.skyDome) this.skyDome.visible = !isRoom;
    if (this.stars) this.stars.visible = !isRoom;
    this.cloudGroup.visible = !isRoom;
    this.sun.intensity *= isRoom ? 0.55 : SCENE_LIGHT[this.sceneId ?? "forest"].intensity;
    this.hemi.intensity *= isRoom ? 1.1 : SCENE_LIGHT[this.sceneId ?? "forest"].ambient;
    this.renderer.shadowMap.enabled = mood !== "night";
  }

  setEnvironment(sceneId: SceneId, mood: Mood) {
    if (this.sceneId === sceneId && this.moodKey === mood) return;
    this.sceneId = sceneId;
    this.moodKey = mood;
    this.applyMood(mood);
    if (sceneId === "room") {
      this.scene.fog = new THREE.Fog(mood === "night" ? 0x2a2230 : 0xf3e6cd, 12, 34);
      this.renderer.setClearColor(mood === "night" ? 0x2a2230 : 0xf3e6cd, 1);
    }
    this.env.clear();
    this.cloudGroup.clear();
    const SEEDS: Record<SceneId, number> = { room: 7, garden: 21, beach: 63, snow: 84, camp: 105, forest: 42 };
    const rand = mulberry32(SEEDS[sceneId] ?? 42);
    const built = buildEnvironment(sceneId, this.assets, rand, this.sharedShadow);
    this.env.add(built.root);
    if (sceneId !== "room") {
      for (const cloud of built.clouds) this.cloudGroup.add(cloud);
    }
    this.roomLight.position.set(sceneId === "room" ? -2.4 : 3, sceneId === "room" ? 2.8 : 6, sceneId === "room" ? -1.6 : 4);
  }

  syncActors(project: Project) {
    const keep = new Set(project.actors.map((a) => a.id));
    for (const [id, rig] of this.rigs) {
      if (!keep.has(id)) {
        this.actorLayer.remove(rig.group);
        disposeTree(rig.group);
        this.rigs.delete(id);
      }
    }
    for (const actor of project.actors) {
      const rig = this.rigs.get(actor.id);
      if (rig && rig.actor.species === actor.species) {
        rig.actor = actor;
        this.applyPalette(rig, actor);
        rig.group.scale.setScalar(actor.scale);
        continue;
      }
      if (rig) {
        this.actorLayer.remove(rig.group);
        disposeTree(rig.group);
        this.rigs.delete(actor.id);
      }
      const made = this.makeRig(actor);
      if (made) {
        this.rigs.set(actor.id, made);
        this.actorLayer.add(made.group);
      }
    }
  }

  private makeRig(actor: Actor): ActorRig | null {
    const proto = this.assets.instance(actor.species);
    const asset = this.assets.get(actor.species);
    if (!proto || !asset) return null;
    const size = asset.bbox.getSize(new THREE.Vector3());
    const target = SPECIES[actor.species].height;
    const s = target / Math.max(0.001, size.y);
    const inner = new THREE.Group();
    proto.scale.setScalar(s);
    proto.position.y = -asset.bbox.min.y * s;
    inner.add(proto);

    const mixer = new THREE.AnimationMixer(proto);
    const actions = new Map<string, THREE.AnimationAction>();
    for (const clip of asset.clips) {
      const action = mixer.clipAction(clip);
      action.loop = THREE.LoopRepeat;
      action.clampWhenFinished = false;
      action.enabled = true;
      actions.set(clip.name, action);
    }
    // بعض الأنواع (كالديناصورات) لا تملك كل الأفعال؛ نربطها بأقرب فعل متاح
    // حتى لا يقفز الصديق بلا حركة أو يبقى واقفًا في الرقص.
    const CLIP_FALLBACKS: [string, string[]][] = [
      ["Gallop", ["Walk", "Idle"]],
      ["Gallop_Jump", ["Jump_ToIdle", "Idle"]],
      ["Jump_ToIdle", ["Gallop_Jump", "Idle"]],
      ["Idle_2", ["Idle"]],
      ["Idle_2_HeadLow", ["Idle_Headlow", "Idle"]],
      ["Idle_Headlow", ["Idle_2_HeadLow", "Idle"]],
      ["Eating", ["Idle_Headlow", "Idle"]],
      ["Walk", ["Gallop", "Idle"]],
    ];
    for (const [wanted, candidates] of CLIP_FALLBACKS) {
      if (actions.has(wanted)) continue;
      const alt = candidates.map((c) => actions.get(c)).find(Boolean);
      if (alt) actions.set(wanted, alt);
    }

    let head: THREE.Object3D | null = null;
    const ears: THREE.Object3D[] = [];
    const tails: THREE.Object3D[] = [];
    let bodyBone: THREE.Object3D | null = null;
    proto.traverse((obj) => {
      if (HEADS.includes(obj.name) && !head) head = obj;
      if (EARS.includes(obj.name)) ears.push(obj);
      if (TAILS.includes(obj.name)) tails.push(obj);
      if (obj.name === "Body" || obj.name === "Torso") bodyBone = obj;
    });

    const materials: ActorRig["materials"] = [];
    proto.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      // كل صديق يملك نسخة من الخامة، فتلوين واحد لا يغيّر الآخرين.
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map((m) => m.clone()) : mesh.material.clone();
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        const toon = m as THREE.MeshToonMaterial;
        if (!toon.color) continue;
        const lum = toon.color.r * 0.2126 + toon.color.g * 0.7152 + toon.color.b * 0.0722;
        materials.push({ mat: toon, original: toon.color.clone(), name: toon.name, role: paletteRole(toon.name, lum) });
      }
    });

    const group = new THREE.Group();
    group.add(inner);
    const shadowMat = new THREE.MeshBasicMaterial({ map: this.sharedShadow, transparent: true, depthWrite: false, opacity: 1 });
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.5, 24), shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.015;
    shadow.renderOrder = 2;
    group.add(shadow);
    this.actorLayer.add(group);

    const rig: ActorRig = {
      actor,
      group,
      model: proto,
      mixer,
      actions,
      head,
      ears,
      tails,
      shadow,
      materials,
      visible: 1,
      baseY: 0,
      bodyBone,
    };
    this.applyPalette(rig, actor);
    group.scale.setScalar(actor.scale);
    return rig;
  }

  private applyPalette(rig: ActorRig, actor: Actor) {
    const pal = SPECIES[actor.species].palettes[actor.palette] ?? SPECIES[actor.species].palettes[0];
    for (const entry of rig.materials) {
      if (entry.role === "keep") {
        entry.mat.color.copy(entry.original);
      } else if (entry.role === "light") {
        entry.mat.color.setHex(pal.light);
      } else if (entry.role === "dark") {
        entry.mat.color.setHex(pal.dark);
      } else {
        entry.mat.color.setHex(pal.fur);
      }
    }
  }

  apply(_project: Project, state: SceneState, t: number) {
    for (const as of state.actors) {
      const rig = this.rigs.get(as.actor.id);
      if (!rig) continue;
      rig.visible = as.visible;
      rig.group.position.set(as.x, as.y, as.z);
      rig.group.rotation.y = as.facing;
      rig.group.visible = as.visible > 0.01;
      const s = as.actor.scale * as.scale;
      rig.group.scale.setScalar(s);
      (rig.shadow.material as THREE.MeshBasicMaterial).opacity = 0.55 * as.visible * (1 - Math.min(0.8, as.y * 0.9));
      rig.shadow.scale.setScalar(1.05 + as.y * 0.5);
      rig.shadow.position.y = 0.015 - as.y;

      // أوزان الأفعال عند الزمن t ثم تطبيقها دفعة واحدة.
      for (const action of rig.actions.values()) {
        action.enabled = true;
        action.setEffectiveWeight(0);
      }
      for (const cs of as.clips) {
        const action = rig.actions.get(cs.clip) ?? rig.actions.get("Idle");
        if (!action) continue;
        action.play();
        action.time = cs.time;
        action.setEffectiveWeight(cs.weight);
      }
      rig.mixer.update(0);

      // لمسات حياة فوق الحركة: ميل، رجفة أذن، ذيل سعيد.
      rig.model.rotation.x = -as.lean;
      rig.model.rotation.z = as.roll;
      const wag = 0.14 + Math.sin(t * 7 + as.x) * 0.16;
      for (const tail of rig.tails) tail.rotation.y += wag * 0.12;
      for (const [i, ear] of rig.ears.entries()) {
        ear.rotation.z += Math.sin(t * 3.1 + i * 1.7) * 0.02;
      }
      if (rig.head) {
        rig.head.rotation.x += as.headBend;
        if (as.talking) rig.head.rotation.z += Math.sin(t * 9) * 0.02;
        rig.head.rotation.y += Math.sin(t * 0.9 + as.x) * 0.03;
      }
    }
  }

  setCamera(state: SceneState) {
    this.camera.position.set(...state.camera.pos);
    this.lastLook.set(...state.camera.look);
    this.camera.lookAt(this.lastLook);
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  animateAmbient(t: number) {
    if (this.stars) this.stars.rotation.y = t * 0.003;
    for (const [i, cloud] of this.cloudGroup.children.entries()) {
      cloud.position.x = cloud.userData.baseX + Math.sin(t * 0.03 + i) * 1.2 + t * 0.05;
    }
    if (this.particles && this.particleMat) {
      this.particleMat.opacity = 0.45 + Math.sin(t * 0.6) * 0.12;
    }
  }

  buildParticles(state: SceneState) {
    if (this.particles) {
      this.scene.remove(this.particles);
      this.particles.geometry.dispose();
      (this.particles.material as THREE.Material).dispose();
    }
    const count = state.freeParticles.length;
    if (!count) return;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: this.sceneId === "room" ? 0xffd08a : 0xfff0b0,
      size: 0.09,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    });
    this.particles = new THREE.Points(geo, mat);
    this.particles.frustumCulled = false;
    this.particleMat = mat;
    this.scene.add(this.particles);
  }

  updateParticles(state: SceneState, t: number) {
    if (!this.particles) return;
    const attr = this.particles.geometry.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < state.freeParticles.length; i++) {
      const p = state.freeParticles[i];
      const y = p.y + Math.sin(t * 0.9 + p.phase) * 0.35;
      attr.setXYZ(i, p.x + Math.sin(t * 0.4 + p.phase) * 0.25, y, p.z + Math.cos(t * 0.33 + p.phase) * 0.25);
    }
    attr.needsUpdate = true;
  }

  setSize(w: number, h: number, dpr: number) {
    this.renderer.setPixelRatio(Math.min(dpr, 2));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  setRenderSize(w: number, h: number) {
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /** يحوّل موضعًا في العالم إلى إحداثيات الشاشة (0..1) لرسم الفقاعات فوق الرأس. */
  projectPoint(v: THREE.Vector3, w: number, h: number): { x: number; y: number; visible: boolean } {
    const p = v.clone().project(this.camera);
    return { x: (p.x * 0.5 + 0.5) * w, y: (-p.y * 0.5 + 0.5) * h, visible: p.z < 1 && p.z > -1 };
  }

  headPosition(id: string): THREE.Vector3 | null {
    const rig = this.rigs.get(id);
    if (!rig) return null;
    const base = rig.group.position.clone().add(new THREE.Vector3(0, SPECIES[rig.actor.species].height * 1.02 * rig.actor.scale, 0));
    return base;
  }

  /** نقطة الأرض تحت إصبع المستخدم. */
  groundPoint(nx: number, ny: number): { x: number; z: number } | null {
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(nx, ny), this.camera);
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const hit = new THREE.Vector3();
    if (!ray.ray.intersectPlane(plane, hit)) return null;
    return { x: hit.x, z: hit.z };
  }

  /** صورة مصغّرة حقيقية للنوع باللوحة المختارة، تُستخدم في بطاقات الأصدقاء. */
  renderPortrait(species: string, palette: number, size = 128): string | null {
    const asset = this.assets.get(species);
    if (!asset) return null;
    const proto = this.assets.instance(species);
    if (!proto) return null;
    const paletteDef = (SPECIES as unknown as Record<string, { palettes: { fur: number; light: number; dark: number }[] }>)[species]?.palettes?.[palette];
    if (paletteDef) {
      proto.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.material = Array.isArray(mesh.material) ? mesh.material.map((m) => m.clone()) : mesh.material.clone();
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) {
          const mat = m as THREE.MeshToonMaterial;
          if (!mat.color) continue;
          const n = mat.name.toLowerCase();
          if (n.includes("eye") || n.includes("nose") || n.includes("hoof") || n.includes("horn") || n.includes("muzzle")) continue;
          const lum = mat.color.r * 0.2126 + mat.color.g * 0.7152 + mat.color.b * 0.0722;
          const role = n.includes("light") ? "light" : n.includes("dark") ? "dark" : lum > 0.72 ? "light" : lum < 0.16 ? "keep" : "fur";
          if (role === "fur") mat.color.setHex(paletteDef.fur);
          if (role === "light") mat.color.setHex(paletteDef.light);
          if (role === "dark") mat.color.setHex(paletteDef.dark);
        }
      });
    }
    const box = new THREE.Box3().setFromObject(proto);
    const sizeV = box.getSize(new THREE.Vector3());
    const radius = Math.max(sizeV.x, sizeV.y, sizeV.z);
    const center = box.getCenter(new THREE.Vector3());
    proto.position.sub(center);
    const scene = new THREE.Scene();
    scene.add(proto);
    const cam = new THREE.PerspectiveCamera(32, 1, 0.01, radius * 8);
    cam.position.set(radius * 0.9, radius * 0.55, radius * 1.75);
    cam.lookAt(0, 0, 0);
    scene.add(new THREE.HemisphereLight(0xdff3ff, 0x6b5a44, 1.5));
    const key = new THREE.DirectionalLight(0xfff1d6, 2.2);
    key.position.set(2, 4, 3);
    scene.add(key);
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setSize(size, size, false);
    renderer.setPixelRatio(1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.setClearColor(0x000000, 0);
    renderer.render(scene, cam);
    const url = renderer.domElement.toDataURL("image/png");
    renderer.dispose();
    return url;
  }

  pick(nx: number, ny: number): string | null {
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(nx, ny), this.camera);
    let best: { id: string; d: number } | null = null;
    for (const [id, rig] of this.rigs) {
      if (!rig.group.visible) continue;
      const hits = ray.intersectObject(rig.group, true);
      if (hits.length && (!best || hits[0].distance < best.d)) best = { id, d: hits[0].distance };
    }
    return best?.id ?? null;
  }

  dispose() {
    this.env.clear();
    disposeTree(this.env);
    this.actorLayer.clear();
    disposeTree(this.actorLayer);
    this.renderer.dispose();
  }
}
