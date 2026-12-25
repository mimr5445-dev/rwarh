// تقييم الحكاية عند الزمن t: دالة نقية تعطي الصورة نفسها عند التشغيل والقفز والتصدير.
import {
  clipFor,
  findBeatIndexAt,
  INTRO,
  type Actor,
  type BeatWindow,
  type Layout,
  type Project,
} from "./model";

export interface ClipState {
  clip: string;
  time: number;
  weight: number;
}

export interface ActorState {
  actor: Actor;
  x: number;
  z: number;
  y: number;
  facing: number;
  scale: number;
  visible: number;
  clips: ClipState[];
  lean: number;
  roll: number;
  headBend: number;
  talking: boolean;
  bubble: { text: string; color: number; tailX: number } | null;
  emote: { id: string; age: number; dur: number } | null;
  hop: number;
}

export interface FreeParticle {
  x: number;
  y: number;
  z: number;
  size: number;
  phase: number;
  hue: number;
}

export interface SceneState {
  actors: ActorState[];
  camera: { pos: [number, number, number]; look: [number, number, number] };
  titleAlpha: number;
  endAlpha: number;
  activeIndex: number;
  activeActorId: string | null;
  freeParticles: FreeParticle[];
}

const easeInOut = (u: number) => (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2);
const smoothstep = (u: number) => {
  const x = Math.min(1, Math.max(0, u));
  return x * x * (3 - 2 * x);
};

function shortestAngle(from: number, to: number): number {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function previousForActor(l: Layout, index: number, actorId: string): BeatWindow | undefined {
  for (let i = index - 1; i >= 0; i--) if (l.windows[i].beat.actorId === actorId) return l.windows[i];
  return undefined;
}

function clipTimeFor(window: BeatWindow, t: number, seconds: number): number {
  const local = t - window.start;
  // الأفعال الدورية تبدأ من بدايتها، والحركات تتبع مسارها.
  if (window.beat.kind === "walk" || window.beat.kind === "run" || window.beat.kind === "jump") {
    return Math.max(0, local);
  }
  return Math.max(0, local % Math.max(0.2, seconds));
}

export const BEAT_COLORS: Record<string, number> = {
  walk: 0x63b3ed,
  run: 0x4c9ee8,
  jump: 0xf6ad55,
  eat: 0xf6ad55,
  dance: 0xe07ad1,
  spin: 0xe07ad1,
  sleep: 0x8d9be8,
  say: 0x5fbf77,
  emote: 0xff8fa3,
  greet: 0xffc94a,
  hide: 0x9aa5b1,
  appear: 0x9aa5b1,
};

export function evaluate(project: Project, l: Layout, tRaw: number, activeActorId?: string | null): SceneState {
  const t = Math.max(0, Math.min(l.total, tRaw));
  const index = findBeatIndexAt(l, t);
  const active = index >= 0 ? l.windows[index] : undefined;

  const actors: ActorState[] = project.actors.map((actor) => {
    let x = actor.x;
    let z = actor.z;
    let facing = actor.facing;
    let y = 0;
    let scale = actor.scale;
    let visible = 1;
    let lean = 0;
    let roll = 0;
    let headBend = 0;
    let talking = false;
    let bubble: ActorState["bubble"] = null;
    let emote: ActorState["emote"] = null;
    let hop = 0;

    const clips: ClipState[] = [];

    const apply = (w: BeatWindow, localU: number, weight: number) => {
      if (weight <= 0) return;
      const kind = w.beat.kind;
      const seconds = 1;
      const clip = clipFor(kind);
      clips.push({ clip, time: clipTimeFor(w, t, seconds), weight });
      if (kind === "walk" || kind === "run" || kind === "jump") {
        const dx = w.to.x - w.from.x;
        const dz = w.to.z - w.from.z;
        const dist = Math.hypot(dx, dz);
        const arc = kind === "jump" ? Math.sin(Math.PI * Math.min(1, localU)) : 0;
        const u = kind === "run" ? smoothstep(localU) : easeInOut(localU);
        x += dx * u;
        z += dz * u;
        const targetFacing = dist > 0.05 ? Math.atan2(dx, dz) : w.facing;
        facing += shortestAngle(w.facing, targetFacing) * smoothstep(localU);
        y += (kind === "jump" ? 0.62 : 0) * arc;
        hop = arc;
        if (kind === "run") lean = 0.1 * weight;
        if (kind === "jump") {
          const land = Math.max(0, (localU - 0.82) / 0.18);
          scale *= 1 - 0.12 * Math.sin(Math.PI * Math.min(1, land)) * weight;
        }
      }
      if (kind === "dance") {
        y += 0.035 + 0.035 * Math.sin(localU * Math.PI * 6) * 0.5;
        roll += Math.sin(localU * Math.PI * 3) * 0.12 * weight;
        facing += Math.sin(localU * Math.PI * 3) * 0.16;
      }
      if (kind === "spin") {
        facing += Math.PI * 2 * smoothstep(localU);
        y += Math.sin(Math.PI * localU) * 0.12;
      }
      if (kind === "greet") {
        hop = Math.sin(Math.PI * Math.min(1, localU * 1.2));
        y += Math.sin(Math.PI * localU) * 0.1;
        headBend += Math.sin(localU * Math.PI * 2) * 0.12;
      }
      if (kind === "eat") headBend += Math.sin(localU * Math.PI * 6) * 0.1;
      if (kind === "sleep") headBend += 0.25;
      if (kind === "say") {
        talking = true;
        headBend += Math.sin(localU * Math.PI * 5) * 0.035;
        const holdEnd = w.start + w.dur + 0.55;
        if (t >= w.start + 0.1 && t <= holdEnd && w.beat.text) {
          bubble = { text: w.beat.text, color: BEAT_COLORS.say, tailX: 0 };
        }
      }
      if (kind === "emote") {
        const age = t - w.start;
        if (age >= 0 && age <= w.dur + 0.7) {
          emote = { id: w.beat.emote ?? "sparkle", age, dur: w.dur + 0.7 };
        }
      }
      if (kind === "hide") {
        visible *= 1 - smoothstep(Math.min(1, localU * 1.05));
        scale *= 1 - 0.25 * smoothstep(localU);
      }
      if (kind === "appear") {
        visible *= smoothstep(Math.min(1, localU * 1.15));
        const pop = Math.sin(Math.PI * Math.min(1, localU));
        scale *= 0.55 + 0.45 * smoothstep(Math.min(1, localU * 1.1)) + 0.08 * pop;
      }
    };

    // حالة الصديق من كل لقطاته السابقة.
    let previous: BeatWindow | undefined;
    let inside: BeatWindow | undefined;
    let next: BeatWindow | undefined;
    for (const w of l.windows) {
      if (w.beat.actorId !== actor.id) continue;
      if (w.start + w.dur <= t) previous = w;
      else if (w.start <= t && t < w.start + w.dur) inside = w;
      else if (w.start > t && !next) next = w;
    }

    // الموضع الأساسي هو نهاية آخر لقطة سابقة.
    if (previous && (previous.beat.kind === "walk" || previous.beat.kind === "run" || previous.beat.kind === "jump")) {
      x = previous.to.x;
      z = previous.to.z;
      facing = previous.facing;
    } else if (previous) {
      x = previous.from.x;
      z = previous.from.z;
      facing = previous.facing;
    }
    // لقطات الاختفاء والظهور تُبقي الحالة بينهما.
    for (const w of l.windows) {
      if (w.beat.actorId !== actor.id || w.start + w.dur > t) continue;
      if (w.beat.kind === "hide") visible = 0;
      if (w.beat.kind === "appear") visible = 1;
      if (w.beat.kind === "hide" || w.beat.kind === "appear") {
        x = w.to.x;
        z = w.to.z;
        facing = w.facing;
      }
    }

    if (inside) {
      const localU = Math.min(1, Math.max(0, (t - inside.start) / inside.dur));
      const blendIn = 0.22;
      if (localU < blendIn / Math.max(inside.dur, 0.001)) {
        const wPrev = previousForActor(l, l.windows.indexOf(inside), actor.id);
        if (wPrev) {
          const u = localU / (blendIn / Math.max(inside.dur, 0.001));
          apply(inside, localU, smoothstep(u));
          // اللقطة السابقة تُبقي وضعها الأخير وتخفت.
          clips.push({ clip: clipFor(wPrev.beat.kind), time: wPrev.dur, weight: 1 - smoothstep(u) });
        } else {
          apply(inside, localU, 1);
        }
      } else {
        apply(inside, localU, 1);
      }
    } else if (visible > 0) {
      // بين اللقطات: تنفّس هادئ.
      const breathe = 1 + Math.sin(t * 1.7 + actor.x) * 0.006;
      scale *= breathe;
      if (next) {
        const u = 1 - (next.start - t) / 0.18;
        if (u > 0) {
          clips.push({ clip: clipFor(next.beat.kind), time: 0, weight: smoothstep(u) });
        }
      }
    }

    if (visible > 0 && clips.length === 0) clips.push({ clip: "Idle", time: t % 4, weight: 1 });
    // وزّع الأوزان بشكل طبيعي.
    const totalWeight = clips.reduce((s, c) => s + c.weight, 0) || 1;
    for (const c of clips) c.weight /= totalWeight;

    return {
      actor,
      x,
      z,
      y,
      facing,
      scale,
      visible,
      clips,
      lean,
      roll,
      headBend,
      talking,
      bubble,
      emote,
      hop,
    };
  });

  const cameraTarget = active?.beat.actorId ?? activeActorId ?? project.actors[0]?.id ?? null;
  const camera = cameraPose(project, l, t, actors, cameraTarget);

  const titleAlpha = t < INTRO ? 1 : Math.max(0, 1 - (t - INTRO) / 0.6);
  const endAlpha = l.storyEnd > 0 && t > l.storyEnd ? smoothstep((t - l.storyEnd) / 0.8) : 0;

  const freeParticles: FreeParticle[] = [];
  const seedCount = project.scene === "room" ? 10 : 22;
  for (let i = 0; i < seedCount; i++) {
    const a = goldenAngle(i);
    const r = project.scene === "room" ? 2.2 + (i % 5) * 0.55 : 1.8 + (i % 7) * 1.05;
    freeParticles.push({
      x: Math.cos(a) * r,
      z: Math.sin(a) * r,
      y: 0.6 + ((i * 37) % 23) / 10,
      size: 0.035 + ((i * 13) % 7) / 160,
      phase: (i * 0.61) % (Math.PI * 2),
      hue: project.scene === "room" ? 38 : project.mood === "night" ? 52 : 95,
    });
  }

  return {
    actors,
    camera,
    titleAlpha,
    endAlpha,
    activeIndex: index,
    activeActorId: active ? active.beat.actorId : cameraTarget,
    freeParticles,
  };
}

function goldenAngle(i: number): number {
  return i * 2.399963;
}

const ROOM_POSES: Record<string, { pos: [number, number, number]; look: [number, number, number] }> = {
  wide: { pos: [0, 2.55, 4.9], look: [0, 0.85, -1.5] },
  two: { pos: [1.5, 1.9, 3.5], look: [0, 0.85, -0.7] },
  high: { pos: [0, 4.4, 3.2], look: [0, 0.3, -0.9] },
};

function poseFor(
  camera: string,
  actors: ActorState[],
  targetId: string | null,
  room = false,
): { pos: [number, number, number]; look: [number, number, number] } {
  const roomPose = room ? ROOM_POSES[camera] : undefined;
  if (roomPose) return { pos: [...roomPose.pos] as [number, number, number], look: [...roomPose.look] as [number, number, number] };
  const target = actors.find((a) => a.actor.id === targetId) ?? actors[0];
  const tx = target?.x ?? 0;
  const tz = target?.z ?? 0;
  const head = (target?.actor.scale ?? 1) * 0.9;
  switch (camera) {
    case "two":
      return { pos: [2.1, 2.5, 7.6], look: [0, 0.9, -0.2] };
    case "close":
      return { pos: [tx + 1.5, head + 1.0, tz + 3.2], look: [tx, head, tz] };
    case "follow": {
      const fx = Math.sin(target?.facing ?? 0);
      const fz = Math.cos(target?.facing ?? 0);
      return { pos: [tx - fx * 3.0 + 0.6, 1.9, tz - fz * 3.0], look: [tx + fx, 0.85, tz + fz] };
    }
    case "high":
      return { pos: [0, 10.5, 7.2], look: [0, 0.3, 0] };
    case "wide":
    default:
      return { pos: [0, 4.6, 11.6], look: [0, 1.1, 0] };
  }
}

function cameraPose(
  project: Project,
  l: Layout,
  t: number,
  actors: ActorState[],
  targetId: string | null,
): { pos: [number, number, number]; look: [number, number, number] } {
  const cues = l.cues;
  let current = { t: 0, camera: project.camera };
  let previous = current;
  for (const cue of cues) {
    if (cue.t <= t) {
      previous = current;
      current = cue;
    }
  }
  const inRoom = project.scene === "room";
  const a = poseFor(previous.camera, actors, targetId, inRoom);
  const b = poseFor(current.camera, actors, targetId, inRoom);
  const u = current.t > 0 ? smoothstep((t - current.t) / 1.05) : 1;
  const mix = (x: number, y: number) => x + (y - x) * u;
  // تنفّس خفيف للكاميرا، حتمي وبطيء.
  const wobble = 0.02;
  return {
    pos: [
      mix(a.pos[0], b.pos[0]) + Math.sin(t * 0.37) * wobble,
      mix(a.pos[1], b.pos[1]) + Math.sin(t * 0.29 + 1) * wobble,
      mix(a.pos[2], b.pos[2]),
    ],
    look: [mix(a.look[0], b.look[0]), mix(a.look[1], b.look[1]), mix(a.look[2], b.look[2])],
  };
}
