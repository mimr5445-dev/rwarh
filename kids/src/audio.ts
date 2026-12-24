// الصوت: مؤثرات CC0 من Kenney، وموسيقى وأجواء مؤلَّفة هنا بشيفرة، تُجدول كلها في زمن الفيلم.
// نفس الجدولة تعمل مباشرة (AudioContext) وفي التصدير (OfflineAudioContext) فتتطابق النتيجة.
import { SPECIES, type Layout, type Project } from "./model";

const BASE = import.meta.env.BASE_URL;

const SFX_FILES = [
  "step_grass_1",
  "step_grass_2",
  "step_grass_3",
  "step_carpet_1",
  "step_carpet_2",
  "sparkle",
  "coin_sfx",
  "whoosh",
  "pop",
  "magic",
  "success",
  "soft",
];

let noiseCache: WeakMap<BaseAudioContext, AudioBuffer> = new WeakMap();

function noise(ctx: BaseAudioContext): AudioBuffer {
  const cached = noiseCache.get(ctx);
  if (cached) return cached;
  const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 2), ctx.sampleRate);
  const data = buf.getChannelData(0);
  let v = 1;
  for (let i = 0; i < data.length; i++) {
    v = (v * 16807) % 2147483647;
    data[i] = (v / 2147483647) * 2 - 1;
  }
  noiseCache.set(ctx, buf);
  return buf;
}

function env(ctx: BaseAudioContext, dest: AudioNode, at: number, attack: number, decay: number, peak: number) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
  g.connect(dest);
  return g;
}

function tone(
  ctx: BaseAudioContext,
  dest: AudioNode,
  at: number,
  dur: number,
  freq: number,
  type: OscillatorType,
  peak: number,
  glideTo?: number,
) {
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, at);
  if (glideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, glideTo), at + dur);
  const g = env(ctx, dest, at, Math.min(0.02, dur * 0.2), dur, peak);
  osc.connect(g);
  osc.start(at);
  osc.stop(at + dur + 0.05);
  return osc;
}

function chirp(ctx: BaseAudioContext, dest: AudioNode, at: number, base: number, peak: number) {
  const osc = ctx.createOscillator();
  osc.type = "triangle";
  const jitter = ((Math.sin(at * 12.9898) * 43758.5453) % 1 + 1) % 1;
  const f = base * (0.92 + jitter * 0.24);
  osc.frequency.setValueAtTime(f, at);
  osc.frequency.exponentialRampToValueAtTime(f * 1.35, at + 0.055);
  osc.frequency.exponentialRampToValueAtTime(f * 0.9, at + 0.11);
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = f * 2.1;
  filter.Q.value = 2.2;
  const g = env(ctx, dest, at, 0.008, 0.11, peak);
  osc.connect(filter).connect(g);
  osc.start(at);
  osc.stop(at + 0.16);
}

interface MusicNote {
  step: number;
  midi: number;
  len: number;
  inst: "pluck" | "bass" | "bell" | "pad";
}

const NOTE: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
function midi(name: string): number {
  const m = /^([A-G])(#?)(\d)$/.exec(name);
  if (!m) return 60;
  return 12 * (Number(m[3]) + 1) + NOTE[m[1]] + (m[2] ? 1 : 0);
}

function melody(notes: string, bars: number): MusicNote[] {
  const out: MusicNote[] = [];
  for (let b = 0; b < bars; b++) {
    for (const [i, n] of notes.split(" ").entries()) {
      if (n === "-") continue;
      out.push({ step: b * 16 + i, midi: midi(n), len: 2, inst: "pluck" });
    }
  }
  return out;
}

const SCORES: Record<string, MusicNote[]> = {
  morning: [
    ...melody("C5 - E5 - G5 - E5 - A5 - G5 - E5 - D5 -", 2),
    ...melody("C4 - G3 - C4 - E4 - F3 - C4 - G3 - C4 -", 2).map((n) => ({ ...n, inst: "bass" as const, len: 4 })),
  ],
  playful: [
    ...melody("G4 A4 B4 - D5 B4 G4 - E5 D5 B4 - G4 - - -", 2),
    ...melody("G3 - D3 - E3 - B2 - C3 - G2 - D3 - - -", 2).map((n) => ({ ...n, inst: "bass" as const, len: 4 })),
  ],
  night: [
    ...melody("A4 - C5 - E5 - D5 - C5 - A4 - G4 - - -", 2),
    ...melody("A2 - E3 - F3 - C3 - D3 - A2 - E3 - - -", 2).map((n) => ({ ...n, inst: "pad" as const, len: 8 })),
  ],
};

const STEP_SECONDS = 0.28;

function midiFreq(m: number): number {
  return 440 * Math.pow(2, (m - 69) / 12);
}

function scheduleMusic(ctx: BaseAudioContext, dest: AudioNode, kind: string, from: number, to: number) {
  if (kind === "none") return;
  const score = SCORES[kind] ?? SCORES.morning;
  const loopSteps = 32;
  const loopDur = loopSteps * STEP_SECONDS;
  const firstLoop = Math.floor(from / loopDur);
  const lastLoop = Math.ceil(to / loopDur);
  for (let loop = firstLoop; loop <= lastLoop; loop++) {
    for (const note of score) {
      const at = (loop * loopSteps + note.step) * STEP_SECONDS;
      if (at < from - 0.01 || at > to) continue;
      const when = ctx.currentTime + (at - from);
      const f = midiFreq(note.midi);
      if (note.inst === "bass") {
        tone(ctx, dest, when, note.len * STEP_SECONDS, f, "sine", 0.16);
      } else if (note.inst === "pad") {
        const osc = ctx.createOscillator();
        osc.type = "triangle";
        osc.frequency.value = f;
        const filter = ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = 900;
        const g = env(ctx, dest, when, 0.5, note.len * STEP_SECONDS, 0.06);
        osc.connect(filter).connect(g);
        osc.start(when);
        osc.stop(when + note.len * STEP_SECONDS + 0.4);
      } else if (note.inst === "bell") {
        tone(ctx, dest, when, 0.5, f, "sine", 0.1);
      } else {
        const osc = ctx.createOscillator();
        osc.type = "triangle";
        osc.frequency.value = f;
        const g = env(ctx, dest, when, 0.008, 0.34, 0.11);
        osc.connect(g);
        osc.start(when);
        osc.stop(when + 0.4);
        // لمسة إيقاع خشبية في الخلفية.
        if (note.step % 4 === 0) {
          const src = ctx.createBufferSource();
          src.buffer = noise(ctx);
          const f2 = ctx.createBiquadFilter();
          f2.type = "highpass";
          f2.frequency.value = 5200;
          const g2 = env(ctx, dest, when, 0.002, 0.035, 0.018);
          src.connect(f2).connect(g2);
          src.start(when, 0.31, 0.06);
        }
      }
    }
  }
}

function scheduleAmbience(ctx: BaseAudioContext, dest: AudioNode, project: Project, from: number, to: number) {
  const len = Math.max(0.1, to - from);
  const src = ctx.createBufferSource();
  src.buffer = noise(ctx);
  src.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = project.mood === "night" ? 420 : 760;
  const g = ctx.createGain();
  g.gain.value = project.scene === "room" ? 0.012 : 0.02;
  src.connect(filter).connect(g).connect(dest);
  src.start(ctx.currentTime, 0.37, len + 0.2);

  // عصافير النهار أو صراصير الليل، على شبكة زمنية حتمية.
  const every = project.mood === "night" ? 1.1 : 2.4;
  const start = Math.ceil(from / every) * every;
  for (let t = start; t < to; t += every) {
    const when = ctx.currentTime + (t - from);
    if (project.mood === "night") {
      for (let k = 0; k < 4; k++) {
        tone(ctx, dest, when + k * 0.09, 0.04, 3600 + (k % 2) * 500, "square", 0.012);
      }
    } else if (project.scene !== "room") {
      const base = 1500 + ((Math.floor(t * 10) * 37) % 900);
      chirp(ctx, dest, when, base, 0.03);
      if ((Math.floor(t * 10) % 3) === 0) chirp(ctx, dest, when + 0.22, base * 1.1, 0.022);
    }
  }
}

export interface AudioOptions {
  music: number;
  sfx: number;
  muted: boolean;
}

export class KidAudio {
  ctx: AudioContext | null = null;
  buffers = new Map<string, AudioBuffer>();
  private master: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private nodes: AudioNode[] = [];
  private playing = false;

  async ensure(): Promise<AudioContext | null> {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.9;
      this.master.connect(this.ctx.destination);
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.55;
      this.musicGain.connect(this.master);
      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.9;
      this.sfxGain.connect(this.master);
    }
    if (this.ctx.state === "suspended") await this.ctx.resume();
    return this.ctx;
  }

  async load(): Promise<void> {
    const ctx = await this.ensure();
    if (!ctx) return;
    await Promise.all(
      SFX_FILES.map(async (name) => {
        if (this.buffers.has(name)) return;
        try {
          const res = await fetch(`${BASE}assets/audio/${name}.ogg`);
          if (!res.ok) throw new Error(String(res.status));
          const data = await res.arrayBuffer();
          const buf = await ctx.decodeAudioData(data);
          this.buffers.set(name, buf);
        } catch (err) {
          console.warn("sound missing", name, err);
        }
      }),
    );
  }

  setMuted(muted: boolean) {
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.9, this.ctx.currentTime, 0.05);
    }
  }

  setMusicLevel(v: number) {
    if (this.musicGain) this.musicGain.gain.value = 0.55 * v;
  }

  private sfx(ctx: BaseAudioContext, dest: AudioNode, name: string, when: number, volume = 0.5, rate = 1) {
    const buf = this.buffers.get(name);
    if (!buf) return;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    const g = ctx.createGain();
    g.gain.value = volume;
    src.connect(g).connect(dest);
    src.start(when);
  }

  private schedule(ctx: BaseAudioContext, musicDest: AudioNode, sfxDest: AudioNode, project: Project, l: Layout, from: number, to: number) {
    const base = ctx.currentTime;
    const at = (filmT: number) => base + (filmT - from);
    const stepCount = project.scene === "room" ? 2 : 1;

    for (const w of l.windows) {
      if (w.start + w.dur < from || w.start > to) continue;
      const kind = w.beat.kind;
      if (kind === "walk" || kind === "run") {
        const interval = kind === "run" ? 0.2 : 0.34;
        const steps = Math.max(1, Math.floor(w.dur / interval));
        for (let i = 0; i < steps; i++) {
          const t = w.start + i * interval + 0.05;
          if (t < from || t > to) continue;
          const name = project.scene === "room" ? (i % 2 ? "step_carpet_1" : "step_carpet_2") : `step_grass_${1 + (i % 3)}`;
          this.sfx(ctx, sfxDest, name, at(t), 0.22 + (kind === "run" ? 0.08 : 0), 1 + (i % 3) * 0.03);
        }
      } else if (kind === "jump") {
        this.sfx(ctx, sfxDest, "whoosh", at(w.start), 0.22, 1.3);
        this.sfx(ctx, sfxDest, "soft", at(w.start + w.dur * 0.86), 0.35, 0.9);
      } else if (kind === "eat") {
        this.sfx(ctx, sfxDest, "pop", at(w.start + 0.25), 0.3, 1.1);
        this.sfx(ctx, sfxDest, "pop", at(w.start + w.dur * 0.55), 0.26, 0.9);
        this.sfx(ctx, sfxDest, "pop", at(w.start + w.dur * 0.78), 0.22, 1.2);
      } else if (kind === "dance" || kind === "greet" || kind === "spin") {
        this.sfx(ctx, sfxDest, kind === "greet" ? "success" : "sparkle", at(w.start + 0.05), 0.28, 1);
      } else if (kind === "emote") {
        this.sfx(ctx, sfxDest, w.beat.emote === "idea" ? "success" : "magic", at(w.start + 0.1), 0.3, 1);
      } else if (kind === "hide") {
        this.sfx(ctx, sfxDest, "soft", at(w.start), 0.3, 0.7);
      } else if (kind === "appear") {
        this.sfx(ctx, sfxDest, "magic", at(w.start), 0.32, 1.1);
      } else if (kind === "say") {
        const text = (w.beat.text ?? "").trim();
        const letters = text.replace(/\s/g, "").length;
        const count = Math.min(16, Math.max(3, Math.round(letters / 2)));
        const voice = SPECIES[w.beat.actorId ? (project.actors.find((a) => a.id === w.beat.actorId)?.species ?? "fox") : "fox"].voice;
        const span = Math.min(w.dur - 0.15, 0.11 * count + 0.25);
        for (let i = 0; i < count; i++) {
          const t = w.start + 0.12 + (i / Math.max(1, count - 1)) * span;
          if (t < from || t > to) continue;
          const when = at(t);
          const g = env(ctx, sfxDest, when, 0.006, 0.085, 0.045);
          const osc = ctx.createOscillator();
          osc.type = "triangle";
          const f = voice * (0.95 + ((i * 7) % 5) / 22);
          osc.frequency.setValueAtTime(f, when);
          osc.frequency.exponentialRampToValueAtTime(f * (i % 2 ? 1.22 : 0.9), when + 0.08);
          const filter = ctx.createBiquadFilter();
          filter.type = "bandpass";
          filter.frequency.value = f * 2.4;
          filter.Q.value = 2;
          osc.connect(filter).connect(g);
          osc.start(when);
          osc.stop(when + 0.14);
        }
      }
    }
    if (l.storyEnd >= from && l.storyEnd <= to) {
      this.sfx(ctx, sfxDest, "success", at(l.storyEnd + 0.1), 0.4, 1);
    }
    if (l.storyEnd + 1.0 >= from && l.total >= to) {
      this.sfx(ctx, sfxDest, "soft", at(Math.max(from, l.storyEnd + 1.2)), 0.25, 0.8);
    }
    if (stepCount) scheduleMusic(ctx, musicDest, project.music, from, to);
    scheduleAmbience(ctx, sfxDest, project, from, to);
  }

  async play(project: Project, l: Layout, from: number, opts: AudioOptions): Promise<void> {
    const ctx = await this.ensure();
    if (!ctx || !this.musicGain || !this.sfxGain) return;
    this.stop();
    this.setMuted(opts.muted);
    this.setMusicLevel(opts.music);
    this.playing = true;
    this.schedule(ctx, this.musicGain, this.sfxGain, project, l, from, l.total);
  }

  stop(): void {
    this.playing = false;
    if (!this.ctx || !this.master) return;
    // قطع فوري: نغلق العقدة الرئيسية ونعيد بناءها.
    const old = this.master;
    for (const node of this.nodes) {
      try {
        (node as AudioScheduledSourceNode).stop?.();
      } catch {
        /* noop */
      }
    }
    this.nodes = [];
    old.disconnect();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.9;
    this.master.connect(this.ctx.destination);
    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = 0.55;
    this.musicGain.connect(this.master);
    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = 0.9;
    this.sfxGain.connect(this.master);
  }

  get isPlaying(): boolean {
    return this.playing;
  }

  /** يصدّر الصوت كاملًا كعينة واحدة متزامنة مع الفيديو. */
  async renderOffline(project: Project, l: Layout, sampleRate = 48000): Promise<AudioBuffer | null> {
    const OAC = window.OfflineAudioContext || (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext }).webkitOfflineAudioContext;
    if (!OAC) return null;
    const length = Math.ceil(l.total * sampleRate);
    const ctx = new OAC(2, length, sampleRate);
    const master = ctx.createGain();
    master.gain.value = 0.9;
    master.connect(ctx.destination);
    const music = ctx.createGain();
    music.gain.value = 0.55;
    music.connect(master);
    const sfx = ctx.createGain();
    sfx.gain.value = 0.9;
    sfx.connect(master);
    this.schedule(ctx, music, sfx, project, l, 0, l.total);
    return await ctx.startRendering();
  }
}
