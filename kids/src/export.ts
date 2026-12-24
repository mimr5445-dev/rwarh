// تصدير الحكاية إلى فيديو حقيقي: إطار بإطار عبر WebCodecs، وصوت مُصدَّر مسبقًا بمزامنة كاملة.
import { Muxer as Mp4Muxer, ArrayBufferTarget as Mp4Target } from "mp4-muxer";
import { Muxer as WebmMuxer, ArrayBufferTarget as WebmTarget } from "webm-muxer";
import { evaluate } from "./evaluate";
import { drawOverlay } from "./overlay";
import type { KidAudio } from "./audio";
import type { Layout, Project } from "./model";
import type { Stage } from "./stage";

export interface ExportSettings {
  width: number;
  height: number;
  fps: number;
}

export interface ExportProgress {
  phase: "audio" | "video" | "muxing" | "done";
  ratio: number;
  frame: number;
  frames: number;
}

export interface ExportResult {
  blob: Blob;
  ext: "mp4" | "webm";
  withAudio: boolean;
  width: number;
  height: number;
  seconds: number;
}

const AVC_CANDIDATES = ["avc1.640028", "avc1.4d0028", "avc1.42e01f"];

async function pickAvc(width: number, height: number, fps: number): Promise<string | null> {
  if (typeof VideoEncoder === "undefined") return null;
  for (const codec of AVC_CANDIDATES) {
    try {
      const res = await VideoEncoder.isConfigSupported({ codec, width, height, bitrate: 6_000_000, framerate: fps });
      if (res.supported) return codec;
    } catch {
      /* الملف التالي */
    }
  }
  return null;
}

async function pickVp9(width: number, height: number, fps: number): Promise<string | null> {
  if (typeof VideoEncoder === "undefined") return null;
  for (const codec of ["vp09.00.10.08", "vp09.00.40.08", "vp8"]) {
    try {
      const res = await VideoEncoder.isConfigSupported({ codec, width, height, bitrate: 5_000_000, framerate: fps });
      if (res.supported) return codec;
    } catch {
      /* الملف التالي */
    }
  }
  return null;
}

async function pickAac(): Promise<boolean> {
  if (typeof AudioEncoder === "undefined") return false;
  try {
    const res = await AudioEncoder.isConfigSupported({
      codec: "mp4a.40.2",
      sampleRate: 48000,
      numberOfChannels: 2,
      bitrate: 128000,
    });
    return !!res.supported;
  } catch {
    return false;
  }
}

async function pickOpus(): Promise<boolean> {
  if (typeof AudioEncoder === "undefined") return false;
  try {
    const res = await AudioEncoder.isConfigSupported({ codec: "opus", sampleRate: 48000, numberOfChannels: 2, bitrate: 96000 });
    return !!res.supported;
  } catch {
    return false;
  }
}

function audioChunks(buffer: AudioBuffer): AudioData[] {
  const frames = 960; // 20ms عند 48kHz
  const out: AudioData[] = [];
  const left = buffer.getChannelData(0);
  const right = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : left;
  for (let offset = 0; offset < buffer.length; offset += frames) {
    const len = Math.min(frames, buffer.length - offset);
    const data = new Float32Array(len * 2);
    data.set(left.subarray(offset, offset + len), 0);
    data.set(right.subarray(offset, offset + len), len);
    out.push(
      new AudioData({
        format: "f32-planar",
        sampleRate: buffer.sampleRate,
        numberOfFrames: len,
        numberOfChannels: 2,
        timestamp: Math.round((offset / buffer.sampleRate) * 1_000_000),
        data,
      }),
    );
  }
  return out;
}

/** يصدّر الحكاية كاملة إلى MP4 (أو WebM عند غياب H.264). */
export async function exportFilm(
  project: Project,
  layout: Layout,
  stage: Stage,
  audio: KidAudio,
  settings: ExportSettings,
  onProgress: (p: ExportProgress) => void,
  signal?: AbortSignal,
): Promise<ExportResult> {
  const { width, height, fps } = settings;
  const totalFrames = Math.max(1, Math.ceil(layout.total * fps));
  const overlay = document.createElement("canvas");
  overlay.width = width;
  overlay.height = height;
  const composite = document.createElement("canvas");
  composite.width = width;
  composite.height = height;
  const cctx = composite.getContext("2d");
  if (!cctx) throw new Error("لا يمكن تجهيز لوحة التصدير.");

  onProgress({ phase: "audio", ratio: 0.02, frame: 0, frames: totalFrames });
  const rendered = await audio.renderOffline(project, layout, 48000);
  const avc = await pickAvc(width, height, fps);
  const aac = avc ? await pickAac() : false;
  let format: "mp4" | "webm" | "mp4-mute";
  if (avc && aac) {
    format = "mp4";
  } else {
    const vp9 = await pickVp9(width, height, fps);
    const opus = vp9 ? await pickOpus() : false;
    if (vp9 && opus) format = "webm";
    else if (avc) format = "mp4-mute";
    else throw new Error("هذا الجهاز لا يدعم ترميز الفيديو. جرّب هاتفًا آخر أو شارك ملف الحكاية.");
  }
  const useMp4 = format !== "webm";
  const useAudio = format !== "mp4-mute" && !!rendered;
  const videoCodec = useMp4 ? avc! : await pickVp9(width, height, fps);

  const muxer = useMp4
    ? new Mp4Muxer({
        target: new Mp4Target(),
        video: { codec: "avc", width, height, frameRate: fps },
        ...(useAudio ? { audio: { codec: "aac" as const, numberOfChannels: 2, sampleRate: 48000 } } : {}),
        fastStart: "in-memory",
        firstTimestampBehavior: "offset",
      })
    : new WebmMuxer({
        target: new WebmTarget(),
        video: { codec: "V_VP9", width, height, frameRate: fps },
        ...(useAudio ? { audio: { codec: "A_OPUS" as const, numberOfChannels: 2, sampleRate: 48000 } } : {}),
      });

  const muxAny = muxer as unknown as {
    addVideoChunk: (chunk: EncodedVideoChunk, meta?: EncodedVideoChunkMetadata) => void;
    addAudioChunk: (chunk: EncodedAudioChunk, meta?: EncodedAudioChunkMetadata) => void;
    finalize: () => void;
  };

  let encodeError: Error | null = null;
  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => muxAny.addVideoChunk(chunk, meta),
    error: (e) => {
      encodeError = e instanceof Error ? e : new Error(String(e));
    },
  });
  videoEncoder.configure({
    codec: videoCodec as string,
    width,
    height,
    bitrate: width >= 1280 ? 7_000_000 : 4_000_000,
    framerate: fps,
    latencyMode: "quality",
  });

  let audioEncoder: AudioEncoder | null = null;
  if (useAudio && rendered) {
    audioEncoder = new AudioEncoder({
      output: (chunk, meta) => muxAny.addAudioChunk(chunk, meta),
      error: (e) => {
        encodeError = e instanceof Error ? e : new Error(String(e));
      },
    });
    audioEncoder.configure(
      useMp4
        ? { codec: "mp4a.40.2", sampleRate: 48000, numberOfChannels: 2, bitrate: 128000 }
        : { codec: "opus", sampleRate: 48000, numberOfChannels: 2, bitrate: 96000 },
    );
    for (const data of audioChunks(rendered)) {
      audioEncoder.encode(data);
      data.close();
      if (audioEncoder.encodeQueueSize > 40) await new Promise((r) => setTimeout(r, 0));
    }
    await audioEncoder.flush();
  }

  stage.setRenderSize(width, height);

  for (let frame = 0; frame < totalFrames; frame++) {
    if (signal?.aborted) {
      videoEncoder.close();
      audioEncoder?.close();
      throw new Error("أُلغي التصدير.");
    }
    if (encodeError) throw encodeError;
    const t = frame / fps;
    const state = evaluate(project, layout, t);
    stage.setCamera(state);
    stage.apply(project, state, t);
    stage.animateAmbient(t);
    stage.updateParticles(state, t);
    stage.render();

    cctx.drawImage(stage.renderer.domElement, 0, 0, width, height);
    drawOverlay(overlay, stage, project, state, { showTitle: true, showEnd: true, editMode: false });
    cctx.drawImage(overlay, 0, 0, width, height);

    const timestamp = Math.round((frame / fps) * 1_000_000);
    const videoFrame = new VideoFrame(composite, { timestamp, duration: Math.round(1_000_000 / fps) });
    videoEncoder.encode(videoFrame, { keyFrame: frame % (fps * 2) === 0 });
    videoFrame.close();

    if (frame % 6 === 0) {
      onProgress({ phase: "video", ratio: 0.05 + (frame / totalFrames) * 0.9, frame, frames: totalFrames });
      await new Promise((r) => setTimeout(r, 0));
    }
    while (videoEncoder.encodeQueueSize > 6) await new Promise((r) => setTimeout(r, 1));
  }

  onProgress({ phase: "muxing", ratio: 0.97, frame: totalFrames, frames: totalFrames });
  await videoEncoder.flush();
  videoEncoder.close();
  audioEncoder?.close();
  muxAny.finalize();
  const target = (muxer as unknown as { target: { buffer: ArrayBuffer } }).target;
  const blob = new Blob([target.buffer], { type: useMp4 ? "video/mp4" : "video/webm" });
  onProgress({ phase: "done", ratio: 1, frame: totalFrames, frames: totalFrames });
  return { blob, ext: useMp4 ? "mp4" : "webm", withAudio: useAudio, width, height, seconds: layout.total };
}

/** يلتقط إطارًا كاملًا (مسرح + طبقة الرسم) عند زمن محدد كصورة PNG. */
export async function captureFrame(
  stage: Stage,
  project: Project,
  layout: Layout,
  t: number,
  width = 1280,
  height = 720,
): Promise<Blob | null> {
  const overlay = document.createElement("canvas");
  overlay.width = width;
  overlay.height = height;
  const composite = document.createElement("canvas");
  composite.width = width;
  composite.height = height;
  const ctx = composite.getContext("2d");
  if (!ctx) return null;
  stage.setRenderSize(width, height);
  const state = evaluate(project, layout, t);
  stage.setCamera(state);
  stage.apply(project, state, t);
  stage.animateAmbient(t);
  stage.updateParticles(state, t);
  stage.render();
  drawOverlay(overlay, stage, project, state, { showTitle: false, showEnd: false, editMode: false });
  ctx.drawImage(stage.renderer.domElement, 0, 0, width, height);
  ctx.drawImage(overlay, 0, 0, width, height);
  return await new Promise((resolve) => composite.toBlob((b) => resolve(b), "image/png"));
}

export async function supportedFormats(): Promise<{ avc: string | null; vp9: string | null; aac: boolean; opus: boolean }> {
  return {
    avc: await pickAvc(1280, 720, 30),
    vp9: await pickVp9(1280, 720, 30),
    aac: await pickAac(),
    opus: await pickOpus(),
  };
}
