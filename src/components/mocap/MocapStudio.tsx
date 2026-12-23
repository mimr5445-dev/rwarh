"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Bone,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  FolderOpen,
  Pause,
  Play,
  RefreshCw,
  Save,
  Scissors,
  Square,
  Trash2,
  Upload,
  User,
  Video,
  X,
} from "lucide-react";
import { CHARACTERS, type CharacterAssetId } from "@/motion/catalog";
import {
  ExternalGpuBackend,
  MediaPipePoseBackend,
  type BackendProgress,
  type InferenceBackend,
} from "@/mocap/inference";
import {
  bvhToMotion,
  motionToBvh,
  parseMotionJson,
  serializeMotion,
  type ContactInterval,
  type MotionAsset,
} from "@/mocap/format";
import {
  DEFAULT_CORRECTION_SETTINGS,
  detectContacts,
  runCorrectionPipeline,
  type CorrectionMetrics,
  type CorrectionSettings,
} from "@/mocap/correction";
import { autoMapBones, normalizeToCanonical, REQUIRED_CANONICAL_JOINTS } from "@/mocap/retarget";
import { CANONICAL_JOINT_NAMES } from "@/mocap/skeleton";
import {
  deleteProject,
  listProjects,
  loadMappingProfiles,
  loadProject,
  portableToProject,
  projectToPortable,
  saveMappingProfile,
  saveProject,
  type MappingProfile,
  type MocapProject,
  type PortableMocapProject,
  type ProjectSummary,
} from "@/mocap/project";
import { MocapViewport, type CameraPreset, type GlbCharacterInfo } from "./mocap-viewport";

type BackendId = "mediapipe" | "external";
type CharMode = "builtin" | "glb";

interface VideoMeta {
  width: number;
  height: number;
  duration: number;
}

function formatTimecode(sec: number, fps: number): string {
  const t = Math.max(0, sec);
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  const f = Math.floor((t - Math.floor(t)) * fps);
  const pad = (v: number) => String(v).padStart(2, "0");
  return `${pad(m)}:${pad(s)}:${pad(f)}`;
}

function downloadBlob(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

const CONTACT_JOINTS = ["footL", "footR", "handL", "handR"] as const;

export function MocapStudio() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const viewportHostRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<MocapViewport | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const glbBufferRef = useRef<ArrayBuffer | null>(null);
  const projectIdRef = useRef<string | null>(null);

  // Playback (refs for the rAF loop; state mirrors for UI)
  const playingRef = useRef(false);
  const timeRef = useRef(0);
  const speedRef = useRef(1);
  const activeMotionRef = useRef<MotionAsset | null>(null);
  const contactsRef = useRef<ContactInterval[]>([]);
  const trimRef = useRef({ inSec: 0, outSec: 0 });

  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoBlob, setVideoBlob] = useState<Blob | null>(null);
  const [videoMeta, setVideoMeta] = useState<VideoMeta | null>(null);
  const [fileName, setFileName] = useState("");
  const [assumedFps, setAssumedFps] = useState(30);
  const [trim, setTrim] = useState({ inSec: 0, outSec: 0 });
  const [backendId, setBackendId] = useState<BackendId>("mediapipe");
  const [modelId, setModelId] = useState("full");
  const [endpoint, setEndpoint] = useState(() => {
    try { return localStorage.getItem("rws2-mocap-endpoint") ?? ""; } catch { return ""; }
  });
  const [externalOptIn, setExternalOptIn] = useState(false);
  const [personIndex, setPersonIndex] = useState(1);
  const [motionFpsChoice, setMotionFpsChoice] = useState("30");
  const [progress, setProgress] = useState<BackendProgress | null>(null);
  const [busy, setBusy] = useState(false);
  const [backendDetail, setBackendDetail] = useState("");

  const [rawMotion, setRawMotion] = useState<MotionAsset | null>(null);
  const [correctedMotion, setCorrectedMotion] = useState<MotionAsset | null>(null);
  const [useCorrected, setUseCorrected] = useState(true);
  const [correctionStale, setCorrectionStale] = useState(false);
  const [correctionSettings, setCorrectionSettings] = useState<CorrectionSettings>(DEFAULT_CORRECTION_SETTINGS);
  const [metrics, setMetrics] = useState<{ before: CorrectionMetrics; after: CorrectionMetrics } | null>(null);
  const [contacts, setContacts] = useState<ContactInterval[]>([]);
  const [contactJoint, setContactJoint] = useState<(typeof CONTACT_JOINTS)[number]>("footL");
  const [pendingContactStart, setPendingContactStart] = useState<number | null>(null);

  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>("front");
  const [showOverlay, setShowOverlay] = useState(true);

  const [hasGlbBuffer, setHasGlbBuffer] = useState(false);
  const [charMode, setCharMode] = useState<CharMode>("builtin");
  const [builtinId, setBuiltinId] = useState<CharacterAssetId>("rashid");
  const [glbInfo, setGlbInfo] = useState<GlbCharacterInfo | null>(null);
  const [glbFileName, setGlbFileName] = useState("");
  const [mappingDraft, setMappingDraft] = useState<Record<string, string>>({});
  const [profiles, setProfiles] = useState<MappingProfile[]>([]);
  const [profileName, setProfileName] = useState("");

  const [projectName, setProjectName] = useState("مشروع التقاط جديد");
  const [library, setLibrary] = useState<ProjectSummary[]>([]);
  const [status, setStatus] = useState<string>("استورد فيديو ثم اضغط «إعادة بناء الحركة ثلاثية الأبعاد» — أو حمّل الحركة التجريبية الجاهزة.");
  const [statusKind, setStatusKind] = useState<"info" | "ok" | "error">("info");

  const activeMotion = useCorrected && correctedMotion ? correctedMotion : rawMotion;
  const fps = activeMotion?.fps ?? 30;
  const duration = activeMotion ? activeMotion.frames[activeMotion.frames.length - 1]?.t ?? 0 : 0;
  const currentFrame = Math.min(Math.floor(currentTime * fps), Math.max(0, (activeMotion?.frames.length ?? 1) - 1));

  const say = useCallback((msg: string, kind: "info" | "ok" | "error" = "info") => {
    setStatus(msg);
    setStatusKind(kind);
  }, []);

  useEffect(() => {
    activeMotionRef.current = activeMotion;
  }, [activeMotion]);
  useEffect(() => {
    contactsRef.current = contacts;
  }, [contacts]);
  useEffect(() => {
    trimRef.current = trim;
  }, [trim]);
  useEffect(() => {
    playingRef.current = playing;
  }, [playing]);
  useEffect(() => {
    speedRef.current = speed;
  }, [speed]);
  useEffect(() => {
    if (viewportRef.current) viewportRef.current.showOverlay = showOverlay;
  }, [showOverlay]);

  /* ---------------------------------------------------------- viewport -- */
  useEffect(() => {
    if (!viewportHostRef.current) return;
    const vp = new MocapViewport(viewportHostRef.current);
    viewportRef.current = vp;
    vp.setBuiltinCharacter("rashid");
    vp.setCameraPreset("front");
    let raf = 0;
    let lastTs = performance.now();
    const loop = (ts: number) => {
      const dt = Math.min(0.1, (ts - lastTs) / 1000);
      lastTs = ts;
      const motion = activeMotionRef.current;
      if (playingRef.current && motion && motion.frames.length) {
        const dur = motion.frames[motion.frames.length - 1].t;
        timeRef.current += dt * speedRef.current;
        if (timeRef.current > dur) timeRef.current = 0;
        setCurrentTime(timeRef.current);
        const video = videoRef.current;
        if (video && video.src) {
          const target = trimRef.current.inSec + timeRef.current;
          if (Math.abs(video.currentTime - target) > 0.3) {
            video.currentTime = target;
          }
        }
      }
      const frameIdx = Math.floor(timeRef.current * (motion?.fps ?? 30));
      const activeFeet = contactsRef.current
        .filter((c) => c.kind === "foot" && frameIdx >= c.startFrame && frameIdx <= c.endFrame)
        .map((c) => c.joint);
      vp.applyMotion(motion, timeRef.current, activeFeet);
      vp.render(dt);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      vp.dispose();
      viewportRef.current = null;
    };
  }, []);

  useEffect(() => {
    void (async () => {
      setLibrary(await listProjects());
      setProfiles(loadMappingProfiles());
      const mp = new MediaPipePoseBackend();
      const avail = await mp.isAvailable();
      setBackendDetail(avail.detail);
    })();
  }, []);

  // (Playback resets when a new motion is loaded — handled in the loaders.)

  /* --------------------------------------------------------------- video -- */
  const probeVideo = useCallback(async (blob: Blob): Promise<VideoMeta> => {
    const url = URL.createObjectURL(blob);
    try {
      const v = document.createElement("video");
      v.preload = "metadata";
      v.src = url;
      await new Promise<void>((resolve, reject) => {
        v.onloadedmetadata = () => resolve();
        v.onerror = () => reject(new Error("تعذّر قراءة ملف الفيديو"));
      });
      return { width: v.videoWidth, height: v.videoHeight, duration: v.duration || 0 };
    } finally {
      URL.revokeObjectURL(url);
    }
  }, []);

  const onVideoFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const meta = await probeVideo(file);
      setPlaying(false);
      if (videoUrl) URL.revokeObjectURL(videoUrl);
      setVideoUrl(URL.createObjectURL(file));
      setVideoBlob(file);
      setVideoMeta(meta);
      setFileName(file.name);
      setTrim({ inSec: 0, outSec: meta.duration });
      setProjectName(file.name.replace(/\.[^.]+$/, ""));
      projectIdRef.current = null;
      say(`تم استيراد «${file.name}» (${meta.width}×${meta.height}، ${meta.duration.toFixed(1)}ث). حدّد نطاق القص ثم ابدأ إعادة البناء.`, "ok");
    } catch (e) {
      say(e instanceof Error ? e.message : "خطأ في قراءة الفيديو", "error");
    }
  };

  /* -------------------------------------------------------- reconstruct -- */
  const targetFps = motionFpsChoice === "source" ? assumedFps : parseInt(motionFpsChoice, 10);

  const applyReconstruction = useCallback(
    (motion: MotionAsset) => {
      setRawMotion(motion);
      const contacts0 = detectContacts(motion);
      setContacts(contacts0);
      const res = runCorrectionPipeline(
        motion,
        DEFAULT_CORRECTION_SETTINGS,
        contacts0,
      );
      setCorrectedMotion(res.motion);
      setUseCorrected(true);
      setCorrectionStale(false);
      setMetrics({ before: res.metricsBefore, after: res.metricsAfter });
      say(
        `اكتملت إعادة البناء: ${motion.frames.length} إطاراً عند ${motion.fps}fps. ` +
          `تم تطبيق التصحيح تلقائياً (انزلاق القدم ${res.metricsBefore.footSlideMeanMps.toFixed(2)} ← ${res.metricsAfter.footSlideMeanMps.toFixed(2)} م/ث). ` +
          "الأصل الخام محفوظ ويمكن العودة إليه في أي وقت.",
        "ok",
      );
    },
    [say],
  );

  const runReconstruct = async () => {
    if (!videoBlob || !videoMeta) {
      say("استورد فيديو أولاً.", "error");
      return;
    }
    const backend: InferenceBackend = backendId === "mediapipe" ? new MediaPipePoseBackend() : new ExternalGpuBackend();
    if (backendId === "external") {
      if (!externalOptIn) {
        say("المعالج الخارجي معطّل افتراضياً. فعّل «أوافق على إرسال الفيديو» وحدّد نقطة النهاية أولاً — لا يُرسَل شيء تلقائياً.", "error");
        return;
      }
      if (!endpoint.trim()) {
        say("حدّد عنوان نقطة نهاية جسر GPU (مثل http://192.168.1.20:8765) ثم تحقق من الصحة.", "error");
        return;
      }
      const avail = await backend.isAvailable({ endpoint: endpoint.trim() });
      if (!avail.available) {
        say(`جسر GPU غير متاح: ${avail.detail}. راجع docs/MOCAP.md لتشغيل الجسر على حاسوبك.`, "error");
        return;
      }
    }
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setBusy(true);
    setProgress({ phase: "بدء", percent: 0, framesDone: 0, framesTotal: 0 });
    try {
      const motion = await backend.reconstruct({
        videoBlob,
        fileName,
        videoMeta: { ...videoMeta, fps: assumedFps },
        trim,
        targetFps,
        personIndex,
        modelId: backendId === "mediapipe" ? modelId : modelId === "full" ? "flowhmr" : modelId,
        endpoint: backendId === "external" ? endpoint.trim() : undefined,
        signal: ctrl.signal,
        onProgress: (p) => setProgress(p),
      });
      timeRef.current = 0;
      setCurrentTime(0);
      applyReconstruction(motion);
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") {
        say("أُلغيت إعادة البناء. لم تتغير أي حركة محفوظة.", "error");
      } else {
        say(e instanceof Error ? e.message : "فشلت إعادة البناء", "error");
      }
    } finally {
      setBusy(false);
      setProgress(null);
      abortRef.current = null;
    }
  };

  /* --------------------------------------------------------- correction -- */
  const applyCorrection = () => {
    if (!rawMotion) {
      say("لا توجد حركة خام بعد — أعد البناء أولاً.", "error");
      return;
    }
    const res = runCorrectionPipeline(rawMotion, correctionSettings, contacts);
    setCorrectedMotion(res.motion);
    setUseCorrected(true);
    setCorrectionStale(false);
    setMetrics({ before: res.metricsBefore, after: res.metricsAfter });
    say(
      `طُبّق التصحيح: انزلاق القدم ${res.metricsBefore.footSlideMeanMps.toFixed(2)} ← ${res.metricsAfter.footSlideMeanMps.toFixed(2)} م/ث، ` +
        `الاهتزاز ${res.metricsBefore.jitterMeanRadPerSec2.toFixed(1)} ← ${res.metricsAfter.jitterMeanRadPerSec2.toFixed(1)}، ` +
        `مفاصل مقيّدة ${res.clampedCount}، إزاحة الأرضية ${res.floorShiftM >= 0 ? "+" : ""}${res.floorShiftM.toFixed(2)}م. الأصل الخام لم يُمسّ.`,
      "ok",
    );
  };

  const detectContactsNow = () => {
    if (!rawMotion) return;
    const found = detectContacts(rawMotion);
    setContacts(found);
    setCorrectionStale(Boolean(correctedMotion));
    say(`تم كشف ${found.filter((c) => c.kind === "foot").length} فترة تماس قدم و${found.filter((c) => c.kind === "hand").length} فترة تماس يد. عاينها على الخط الزمني ثم اضغط «تطبيق التصحيح».`);
  };

  const markContactStart = () => {
    setPendingContactStart(currentFrame);
    say(`بداية تماس «${contactJoint}» سُجلت عند الإطار ${currentFrame}. حرّك البلاي-هيد ثم اضغط «إنهاء التماس».`);
  };
  const markContactEnd = () => {
    if (pendingContactStart === null) {
      say("حدّد بداية التماس أولاً.", "error");
      return;
    }
    const start = Math.min(pendingContactStart, currentFrame);
    const end = Math.max(pendingContactStart, currentFrame);
    const kind = contactJoint.startsWith("foot") ? "foot" : "hand";
    const next = [...contacts.filter((c) => !(c.joint === contactJoint && c.startFrame <= end && c.endFrame >= start))];
    next.push({ joint: contactJoint, startFrame: start, endFrame: end, source: "manual", kind });
    next.sort((a, b) => a.joint.localeCompare(b.joint) || a.startFrame - b.startFrame);
    setContacts(next);
    setPendingContactStart(null);
    setCorrectionStale(Boolean(correctedMotion));
    say(`أُضيف تماس يدوي «${contactJoint}» من الإطار ${start} إلى ${end}. اضغط «تطبيق التصحيح» لتثبيته.`, "ok");
  };
  const deleteContact = (idx: number) => {
    setContacts(contacts.filter((_, i) => i !== idx));
    setCorrectionStale(Boolean(correctedMotion));
  };

  /* ---------------------------------------------------------- playback -- */
  const seek = (t: number) => {
    const dur = duration;
    const clamped = Math.min(Math.max(0, t), dur || 0);
    timeRef.current = clamped;
    setCurrentTime(clamped);
    const video = videoRef.current;
    if (video && video.src) video.currentTime = trim.inSec + clamped;
  };
  const stepFrame = (delta: number) => {
    setPlaying(false);
    seek(timeRef.current + delta / fps);
  };
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (playing) {
      video.currentTime = trim.inSec + timeRef.current;
      video.playbackRate = speed;
      void video.play().catch(() => undefined);
    } else {
      video.pause();
    }
  }, [playing, speed, trim.inSec, videoUrl]);

  const onCameraPreset = (preset: CameraPreset) => {
    setCameraPreset(preset);
    viewportRef.current?.setCameraPreset(preset);
  };

  /* ---------------------------------------------------------- character -- */
  const onBuiltinChange = (id: CharacterAssetId) => {
    setBuiltinId(id);
    setCharMode("builtin");
    viewportRef.current?.setBuiltinCharacter(id);
    say(`الشخصية المدمجة: ${CHARACTERS[id].name}. الحركة ستُعاد إسقاطها على هيكلها (22 عظماً).`, "ok");
  };

  const loadGlbBuffer = async (buffer: ArrayBuffer, displayName: string) => {
    if (!viewportRef.current) return;
    glbBufferRef.current = buffer;
    setHasGlbBuffer(true);
    const info = await viewportRef.current.loadGlb(buffer);
    setGlbInfo(info);
    setGlbFileName(displayName);
    setMappingDraft(info.autoMapping);
    setCharMode("glb");
    if (info.missingRequired.length) {
      say(
        `هيكل «${displayName}» غير متوافق تلقائياً — العظام الناقصة: ${info.missingRequired.join("، ")}. ` +
          "استخدم محرّر خريطة العظام للربط اليدوي؛ لن تُسقط الحركة بصمت على هيكل ناقص.",
        "error",
      );
    } else {
      say(`تم تحميل «${displayName}»: ${info.boneNames.length} عظماً، وضعية راحة ${info.restPose}، اكتمل التعرف التلقائي على العظام.`, "ok");
    }
  };

  const onGlbFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      await loadGlbBuffer(await file.arrayBuffer(), file.name);
    } catch (e) {
      say(`فشل تحميل ملف GLB: ${e instanceof Error ? e.message : String(e)}`, "error");
    }
  };

  const [loadingTestChar, setLoadingTestChar] = useState(false);
  const loadTestCharacter = async () => {
    if (loadingTestChar) return;
    setLoadingTestChar(true);
    try {
      const res = await fetch("/mocap/characters/rpm-man.glb");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buffer = await res.arrayBuffer();
      await loadGlbBuffer(buffer, "رجل تجريبي (Ready Player Me).glb");
      say("شخصية GLB التجريبية جاهزة: رجل عادي بهيكل متقدم من 67 عظماً (أصابع يدين وقدمين كاملة). شغّل أي حركة أو حمّل «حركة تجريبية حقيقية» لمشاهدة الإسقاط.", "ok");
    } catch (e) {
      say(`تعذّر تحميل الشخصية التجريبية: ${e instanceof Error ? e.message : String(e)}`, "error");
    } finally {
      setLoadingTestChar(false);
    }
  };

  const applyMapping = () => {
    const vp = viewportRef.current;
    if (!vp || charMode !== "glb") return;
    const missing = REQUIRED_CANONICAL_JOINTS.filter((j) => !mappingDraft[j]);
    const used = Object.values(mappingDraft).filter(Boolean);
    const dupes = used.filter((v, i) => used.indexOf(v) !== i);
    if (missing.length) {
      say(`لا يمكن الإسقاط — لم تُربط العظام الأساسية: ${missing.join("، ")}.`, "error");
      return;
    }
    if (dupes.length) {
      say(`عظام مكررة في الخريطة: ${[...new Set(dupes)].join("، ")}. كل عظم هدف يُستخدم مرة واحدة.`, "error");
      return;
    }
    vp.setGlbMapping(mappingDraft);
    if (profileName.trim()) {
      setProfiles(saveMappingProfile({ name: profileName.trim(), mapping: { ...mappingDraft }, savedAt: new Date().toISOString() }));
      say(`حُفظت خريطة العظام «${profileName.trim()}» كملف شخصية قابل لإعادة الاستخدام.`, "ok");
    } else {
      say("طُبّقت خريطة العظام وأُعيد إسقاط الحركة على الشخصية.", "ok");
    }
  };

  /* -------------------------------------------------------------- files -- */
  const loadMotionObject = useCallback(
    (motion: MotionAsset, label: string, keepAsCorrected = false) => {
      timeRef.current = 0;
      setCurrentTime(0);
      setPlaying(false);
      if (keepAsCorrected) {
        setRawMotion(motion);
        setCorrectedMotion(motion);
        setUseCorrected(true);
      } else {
        setRawMotion(motion);
        setCorrectedMotion(null);
        setUseCorrected(false);
      }
      setContacts(motion.contacts?.length ? motion.contacts : detectContacts(motion));
      setCorrectionStale(false);
      setMetrics(null);
      say(`${label}: ${motion.frames.length} إطاراً، ${motion.fps}fps، نموذج: ${motion.source.model?.modelId ?? motion.source.kind}.`, "ok");
    },
    [say],
  );

  const onMotionJsonFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const motion = parseMotionJson(await file.text());
      loadMotionObject(motion, `فُتحت حركة «${motion.name}»`);
    } catch (e) {
      say(e instanceof Error ? e.message : "ملف حركة غير صالح", "error");
    }
  };

  const onBvhFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const bvhMotion = bvhToMotion(await file.text(), { fileName: file.name, name: file.name.replace(/\.[^.]+$/, "") });
      const srcNames = bvhMotion.skeleton.joints.map((j) => j.name);
      const auto = autoMapBones(CANONICAL_JOINT_NAMES, srcNames);
      if (auto.missingRequired.length) {
        say(
          `هيكل BVH لا يحتوي كل العظام الأساسية (الناقص: ${auto.missingRequired.join("، ")}). ` +
            "لم أُسقطه بصمت. جرّب ملف BVH من Mixamo/UE أو أعد البناء من فيديو.",
          "error",
        );
        return;
      }
      const canonical = normalizeToCanonical(bvhMotion, auto.mapping);
      loadMotionObject(canonical, `استُورد BVH «${file.name}» وحُوّل إلى الهيكل القياسي`);
    } catch (e) {
      say(e instanceof Error ? e.message : "فشل استيراد BVH", "error");
    }
  };

  const loadDemo = async () => {
    try {
      const res = await fetch("/mocap/demo-motion.json");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const motion = parseMotionJson(await res.text());
      timeRef.current = 0;
      setCurrentTime(0);
      setRawMotion(motion);
      setCorrectedMotion(motion);
      setUseCorrected(true);
      setContacts(motion.contacts ?? []);
      setCorrectionStale(false);
      say("حركة تجريبية حقيقية: رقصة من فيديو عينة RGB-MoCap، استُخرجت بـ MediaPipe هنا ثم صُحّحت (تثبيت قدم + تنعيم). شغّلها على أي شخصية.", "ok");
    } catch (e) {
      say(`تعذّر تحميل الحركة التجريبية: ${e instanceof Error ? e.message : String(e)}`, "error");
    }
  };

  const exportActive = (kind: "json" | "bvh") => {
    if (!activeMotion) {
      say("لا توجد حركة للتصدير بعد.", "error");
      return;
    }
    const base = activeMotion.name.replace(/[^\w-]+/g, "-").toLowerCase();
    if (kind === "json") downloadBlob(`${base}.rws2motion.json`, new Blob([serializeMotion(activeMotion)], { type: "application/json" }));
    else downloadBlob(`${base}.bvh`, new Blob([motionToBvh(activeMotion)], { type: "text/plain" }));
    say(`صُدّرت الحركة (${kind === "json" ? "JSON قابل لإعادة الاستخدام مع أي شخصية متوافقة" : "BVH لـ Blender/MMD"}) — ${activeMotion.frames.length} إطاراً.`, "ok");
  };

  const exportGlb = async () => {
    if (!activeMotion || charMode !== "glb" || !viewportRef.current) {
      say("تصدير GLB متاح للشخصيات المستوردة (GLB) المربوطة بخريطة عظام كاملة. للشخصيات المدمجة صدّر BVH/JSON.", "error");
      return;
    }
    try {
      setBusy(true);
      const buf = await viewportRef.current.exportGlb(activeMotion);
      downloadBlob(`${activeMotion.name.replace(/[^\w-]+/g, "-").toLowerCase()}-character.glb`, new Blob([buf], { type: "model/gltf-binary" }));
      say("صُدّر ملف GLB متحرك (شخصية + هيكل + حركة مُسقطة). افتحه في Blender أو أي عارض glTF للتحقق.", "ok");
    } catch (e) {
      say(`فشل تصدير GLB: ${e instanceof Error ? e.message : String(e)}`, "error");
    } finally {
      setBusy(false);
    }
  };

  /* ------------------------------------------------------------ project -- */
  const assembleProject = useCallback((): MocapProject => {
    const now = new Date().toISOString();
    return {
      id: projectIdRef.current ?? `project-${Date.now().toString(36)}`,
      name: projectName,
      createdAt: now,
      updatedAt: now,
      version: 1,
      rawMotion,
      correctedMotion,
      useCorrected,
      correctionSettings,
      character:
        charMode === "glb"
          ? { type: "glb", glbFileName, mapping: mappingDraft, profileName: profileName || undefined, restPose: glbInfo?.restPose }
          : { type: "builtin", assetId: builtinId },
      videoBlob: videoBlob ?? undefined,
      videoFileName: fileName || undefined,
      glbBlob: charMode === "glb" && glbBufferRef.current ? new Blob([glbBufferRef.current]) : undefined,
      trim,
      playbackSpeed: speed,
      showSkeletonOverlay: showOverlay,
    };
  }, [rawMotion, correctedMotion, useCorrected, correctionSettings, charMode, glbFileName, mappingDraft, profileName, glbInfo, builtinId, videoBlob, fileName, trim, speed, showOverlay, projectName]);

  const saveProjectNow = async () => {
    try {
      const saved = await saveProject(assembleProject());
      projectIdRef.current = saved.id;
      setLibrary(await listProjects());
      say("حُفظ المشروع على الجهاز (فيديو + حركة خام + مصححة + خريطة عظام). إعادة فتحه ستشغّل الحركة فوراً دون أي استدلال.", "ok");
    } catch (e) {
      say(`فشل الحفظ: ${e instanceof Error ? e.message : String(e)}`, "error");
    }
  };

  const applyProject = useCallback(
    async (p: MocapProject) => {
      projectIdRef.current = p.id;
      setProjectName(p.name);
      setCorrectionSettings(p.correctionSettings);
      setUseCorrected(p.useCorrected);
      setRawMotion(p.rawMotion);
      setCorrectedMotion(p.correctedMotion);
      const active = p.useCorrected && p.correctedMotion ? p.correctedMotion : p.rawMotion;
      setContacts(active?.contacts?.length ? active.contacts : p.rawMotion ? detectContacts(p.rawMotion) : []);
      setCorrectionStale(false);
      setMetrics(null);
      setTrim(p.trim);
      setSpeed(p.playbackSpeed || 1);
      setShowOverlay(p.showSkeletonOverlay !== false);
      timeRef.current = 0;
      setCurrentTime(0);
      setPlaying(false);
      if (p.videoBlob) {
        if (videoUrl) URL.revokeObjectURL(videoUrl);
        setVideoUrl(URL.createObjectURL(p.videoBlob));
        setVideoBlob(p.videoBlob);
        setFileName(p.videoFileName ?? "");
        const meta = await probeVideo(p.videoBlob).catch(() => null);
        if (meta) setVideoMeta(meta);
      }
      if (p.character.type === "builtin" && p.character.assetId) {
        setBuiltinId(p.character.assetId as CharacterAssetId);
        setCharMode("builtin");
        viewportRef.current?.setBuiltinCharacter(p.character.assetId as CharacterAssetId);
      } else if (p.character.type === "glb") {
        setCharMode("glb");
        setGlbFileName(p.character.glbFileName ?? "character.glb");
        if (p.glbBlob && viewportRef.current) {
          const buffer = await p.glbBlob.arrayBuffer();
          glbBufferRef.current = buffer;
          setHasGlbBuffer(true);
          const info = await viewportRef.current.loadGlb(buffer);
          setGlbInfo(info);
          const restored = p.character.mapping && Object.keys(p.character.mapping).length ? p.character.mapping : info.autoMapping;
          setMappingDraft(restored);
          viewportRef.current.setGlbMapping(restored);
          say(`فُتح المشروع «${p.name}» مع شخصية GLB المحفوظة. الحركة جاهزة للتشغيل دون إعادة استدلال.`, "ok");
          return;
        }
        say(`فُتح المشروع «${p.name}». ملف شخصية GLB غير محفوظ في هذا المشروع — أعد استيراده وسيُستعاد الربط المحفوظ.`, "info");
        return;
      }
      say(`فُتح المشروع «${p.name}» — الحركة المحفوظة جاهزة للتشغيل دون إعادة استدلال.`, "ok");
    },
    [probeVideo, say, videoUrl],
  );

  const openProject = async (id: string) => {
    const p = await loadProject(id);
    if (!p) {
      say("المشروع غير موجود في التخزين المحلي.", "error");
      return;
    }
    await applyProject(p);
  };

  const removeProject = async (id: string) => {
    await deleteProject(id);
    setLibrary(await listProjects());
    if (projectIdRef.current === id) projectIdRef.current = null;
    say("حُذف المشروع من التخزين المحلي.");
  };

  const exportProjectFile = () => {
    const portable: PortableMocapProject = projectToPortable(assembleProject());
    downloadBlob(`${projectName.replace(/[^\w-]+/g, "-").toLowerCase()}.rws2mocap.json`, new Blob([JSON.stringify(portable)], { type: "application/json" }));
    say("صُدّر ملف مشروع محمول (الحركة والإعدادات وخريطة العظام؛ أعد إرفاق الفيديو عند الفتح).", "ok");
  };

  const importProjectFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const portable = JSON.parse(await file.text()) as PortableMocapProject;
      if (portable.format !== "rws2-mocap-project") throw new Error("ليس ملف مشروع RWS2 Mocap صالحاً");
      if (portable.rawMotion) validateImported(portable.rawMotion);
      if (portable.correctedMotion) validateImported(portable.correctedMotion);
      await applyProject(portableToProject(portable));
    } catch (e) {
      say(e instanceof Error ? e.message : "فشل استيراد المشروع", "error");
    }
  };

  const validateImported = (m: MotionAsset) => {
    const parsed = parseMotionJson(JSON.stringify(m));
    void parsed;
  };

  const checkExternalHealth = async () => {
    const backend = new ExternalGpuBackend();
    const avail = await backend.isAvailable({ endpoint: endpoint.trim() });
    say(avail.available ? `جسر GPU متصل: ${avail.detail}` : `جسر GPU غير متاح: ${avail.detail}`, avail.available ? "ok" : "error");
  };

  /* -------------------------------------------------------------- render -- */
  const sourceKindLabel =
    activeMotion?.source.model
      ? `${activeMotion.source.model.backend} · ${activeMotion.source.model.modelId}`
      : activeMotion?.source.kind ?? "—";
  const timelineDuration = duration || Math.max(0, trim.outSec - trim.inSec);
  const contactLane = (joint: string) =>
    contacts.filter((c) => c.joint === joint).map((c, i) => ({ c, key: `${joint}-${i}` }));

  return (
    <main className="mc-shell" dir="rtl">
      <header className="mc-topbar">
        <div className="mc-brand">
          <Link href="/" className="mc-back" aria-label="الرئيسية">←</Link>
          <Bone size={18} />
          <div>
            <strong>استوديو الالتقاط الحركي</strong>
            <small className="latin">MOTION CAPTURE STUDIO · VIDEO → 3D CHARACTER</small>
          </div>
        </div>
        <input
          className="mc-project-name"
          value={projectName}
          onChange={(e) => setProjectName(e.target.value)}
          aria-label="اسم المشروع"
        />
        <div className="mc-top-actions">
          <button type="button" onClick={loadDemo}><Play size={14} /> حركة تجريبية حقيقية</button>
          <button type="button" onClick={saveProjectNow} disabled={!rawMotion}><Save size={14} /> حفظ المشروع</button>
          <button type="button" onClick={exportProjectFile} disabled={!rawMotion}><Download size={14} /> تصدير المشروع</button>
        </div>
      </header>

      {status && (
        <div className={`mc-status mc-status-${statusKind}`} role="status">
          {statusKind === "error" ? <AlertTriangle size={15} /> : statusKind === "ok" ? <Check size={15} /> : null}
          <span>{status}</span>
        </div>
      )}

      <section className="mc-grid">
        {/* -------------------------------------------------- source column */}
        <aside className="mc-col">
          <div className="mc-panel">
            <h3><Video size={15} /> الفيديو المصدر</h3>
            <div className="mc-video-box">
              {videoUrl ? (
                <video ref={videoRef} src={videoUrl} playsInline muted loop={false} />
              ) : (
                <div className="mc-video-empty">
                  <Video size={28} />
                  <p>اسحب أو اختر فيديو فيه شخص واضح بكامل الجسد</p>
                </div>
              )}
            </div>
            <div className="mc-row">
              <label className="mc-file-btn">
                <Upload size={14} /> استيراد فيديو
                <input type="file" accept="video/*" hidden onChange={(e) => void onVideoFile(e.target.files?.[0])} />
              </label>
              <select value={assumedFps} onChange={(e) => setAssumedFps(parseInt(e.target.value, 10))} aria-label="معدل إطارات المصدر المفترض">
                {[24, 25, 30, 50, 60].map((f) => (
                  <option key={f} value={f}>{f}fps مصدر</option>
                ))}
              </select>
            </div>
            {videoMeta && (
              <p className="mc-note">
                {fileName} · {videoMeta.width}×{videoMeta.height} · {videoMeta.duration.toFixed(1)}ث
              </p>
            )}
            <div className="mc-trim">
              <span><Scissors size={13} /> قصّ المقطع</span>
              <label>من <input type="number" min={0} step={0.1} value={trim.inSec.toFixed(1)} onChange={(e) => setTrim({ ...trim, inSec: Math.max(0, parseFloat(e.target.value) || 0) })} />ث</label>
              <label>إلى <input type="number" min={0} step={0.1} value={trim.outSec.toFixed(1)} onChange={(e) => setTrim({ ...trim, outSec: Math.max(0, parseFloat(e.target.value) || 0) })} />ث</label>
              <input
                type="range" min={0} max={Math.max(0.1, videoMeta?.duration ?? 0.1)} step={0.1}
                value={trim.inSec}
                onChange={(e) => setTrim({ ...trim, inSec: Math.min(parseFloat(e.target.value), trim.outSec) })}
                aria-label="بداية القص"
              />
              <input
                type="range" min={0} max={Math.max(0.1, videoMeta?.duration ?? 0.1)} step={0.1}
                value={trim.outSec}
                onChange={(e) => setTrim({ ...trim, outSec: Math.max(parseFloat(e.target.value), trim.inSec) })}
                aria-label="نهاية القص"
              />
            </div>
          </div>

          <div className="mc-panel">
            <h3><User size={15} /> إعادة البناء ثلاثية الأبعاد</h3>
            <label className="mc-field">
              محرك الاستدلال
              <select value={backendId} onChange={(e) => setBackendId(e.target.value as BackendId)}>
                <option value="mediapipe">على الجهاز — MediaPipe Pose (مفضّل)</option>
                <option value="external">GPU خارجي — جسر RGB MoCap (اختياري)</option>
              </select>
            </label>
            {backendId === "mediapipe" ? (
              <label className="mc-field">
                نموذج الوضعية
                <select value={modelId} onChange={(e) => setModelId(e.target.value)}>
                  <option value="full">PoseLandmarker Full (أدق)</option>
                  <option value="lite">PoseLandmarker Lite (أسرع)</option>
                </select>
              </label>
            ) : (
              <>
                <label className="mc-field">
                  نموذج RGB MoCap
                  <select value={modelId} onChange={(e) => setModelId(e.target.value)}>
                    <option value="flowhmr">FlowHMR</option>
                    <option value="exmr">ExMR</option>
                    <option value="gvhmr">GVHMR</option>
                  </select>
                </label>
                <label className="mc-field">
                  عنوان الجسر (حاسوبك)
                  <input type="text" placeholder="http://192.168.1.20:8765" value={endpoint} onChange={(e) => { setEndpoint(e.target.value); try { localStorage.setItem("rws2-mocap-endpoint", e.target.value); } catch { /* noop */ } }} />
                </label>
                <label className="mc-check">
                  <input type="checkbox" checked={externalOptIn} onChange={(e) => setExternalOptIn(e.target.checked)} />
                  أوافق صراحةً على إرسال هذا الفيديو إلى نقطة النهاية أعلاه فقط
                </label>
                <button type="button" className="mc-btn-ghost" onClick={() => void checkExternalHealth()}><RefreshCw size={13} /> فحص صحة الجسر</button>
              </>
            )}
            <p className="mc-honesty">
              {backendId === "mediapipe"
                ? "على الجهاز عبر MediaPipe BlazePose ثم رفع هندسي للعظام: تقدير 2.5D وليس FlowHMR/ExMR/GVHMR. عمق الجذر (Z) ثابت، والالتفاف (twist) بأقل دوران. لا يُرفع الفيديو لأي خادم."
                : "يُرسل الفيديو فقط عند ضغط الزر التالي وبعد موافقتك، إلى عنوانك أنت لتشغيل RGB MoCap CLI على GPU حقيقي (Windows/CUDA). النتائج تعود BVH ثم تُحوّل لصيغة الحركة الداخلية."}
            </p>
            <p className="mc-note">{backendDetail}</p>
            <label className="mc-field">
              الشخصية المستهدفة (رقم)
              <select value={personIndex} onChange={(e) => setPersonIndex(parseInt(e.target.value, 10))} disabled={backendId === "mediapipe"}>
                {[1, 2, 3, 4].map((n) => (
                  <option key={n} value={n}>الشخص {n}{backendId === "mediapipe" && n > 1 ? " (غير متاح في MediaPipe — شخص واحد)" : ""}</option>
                ))}
              </select>
            </label>
            <label className="mc-field">
              معدل إطارات الحركة
              <select value={motionFpsChoice} onChange={(e) => setMotionFpsChoice(e.target.value)}>
                <option value="30">30 fps</option>
                <option value="24">24 fps</option>
                <option value="60">60 fps</option>
                <option value="source">معدل المصدر</option>
              </select>
            </label>
            {progress && (
              <div className="mc-progress">
                <div className="mc-progress-bar"><span style={{ width: `${progress.percent}%` }} /></div>
                <small>{progress.message ?? progress.phase} · {progress.percent}%{progress.framesTotal ? ` · ${progress.framesDone}/${progress.framesTotal} إطار` : ""}</small>
              </div>
            )}
            <div className="mc-row">
              <button type="button" className="mc-btn-primary" disabled={busy || !videoBlob} onClick={() => void runReconstruct()}>
                <Bone size={15} /> إعادة بناء الحركة ثلاثية الأبعاد
              </button>
              {busy && (
                <button type="button" className="mc-btn-danger" onClick={() => abortRef.current?.abort()}>
                  <Square size={14} /> إلغاء
                </button>
              )}
            </div>
            <div className="mc-row mc-row-wrap">
              <label className="mc-file-btn mc-file-btn-ghost">
                <Upload size={13} /> استيراد BVH
                <input type="file" accept=".bvh" hidden onChange={(e) => void onBvhFile(e.target.files?.[0])} />
              </label>
              <label className="mc-file-btn mc-file-btn-ghost">
                <Upload size={13} /> فتح حركة JSON
                <input type="file" accept=".json" hidden onChange={(e) => void onMotionJsonFile(e.target.files?.[0])} />
              </label>
            </div>
            {activeMotion && (
              <p className="mc-note">
                الحركة النشطة: {activeMotion.name} · {activeMotion.frames.length} إطار · {activeMotion.fps}fps · {sourceKindLabel}
                <br />الوضع: {useCorrected && correctedMotion ? "المصحّحة" : "الخام"} ({useCorrected && correctedMotion ? "الأصل محفوظ" : "—"})
              </p>
            )}
          </div>
        </aside>

        {/* --------------------------------------------------- center column */}
        <section className="mc-stage">
          <div className="mc-viewport-wrap">
            <div ref={viewportHostRef} className="mc-viewport" aria-label="معاينة الشخصية ثلاثية الأبعاد" />
            <div className="mc-viewport-hud">
              <span className="latin">{formatTimecode(currentTime, fps)}</span>
              <span>إطار {currentFrame + 1}{activeMotion ? `/${activeMotion.frames.length}` : ""}</span>
              <span>{charMode === "glb" ? (glbFileName || "GLB") : CHARACTERS[builtinId]?.name ?? ""}</span>
              <span className="mc-hud-mode">{useCorrected && correctedMotion ? "حركة مصحّحة" : "حركة خام"}</span>
            </div>
            {correctionStale && <div className="mc-stale-badge">إعدادات التصحيح تغيّرت — اضغط «تطبيق التصحيح»</div>}
          </div>

          <div className="mc-camera-row">
            <span>كاميرا:</span>
            {(["front", "side", "rear", "top", "free"] as CameraPreset[]).map((p) => (
              <button key={p} type="button" className={cameraPreset === p ? "is-active" : ""} onClick={() => onCameraPreset(p)}>
                {p === "front" ? "أمام" : p === "side" ? "جانب" : p === "rear" ? "خلف" : p === "top" ? "أعلى" : "حرّة"}
              </button>
            ))}
            <label className="mc-check mc-check-inline">
              <input type="checkbox" checked={showOverlay} onChange={(e) => setShowOverlay(e.target.checked)} />
              هيكل عظمي متراكب
            </label>
            <span className="mc-note">اسحب للتدوير في وضع «حرّة»</span>
          </div>

          {/* transport + timeline */}
          <div className="mc-timeline-panel">
            <div className="mc-transport">
              <button type="button" onClick={() => seek(0)} aria-label="إلى البداية"><ChevronRight size={16} /></button>
              <button type="button" onClick={() => stepFrame(-1)} aria-label="إطار سابق"><ChevronRight size={13} /><span className="mc-step-dot">|</span></button>
              <button
                type="button" className="mc-play-btn"
                onClick={() => setPlaying((v) => !v)}
                aria-label={playing ? "إيقاف مؤقت" : "تشغيل"}
                disabled={!activeMotion}
              >
                {playing ? <Pause size={18} /> : <Play size={18} />}
              </button>
              <button type="button" onClick={() => stepFrame(1)} aria-label="إطار تال"><span className="mc-step-dot">|</span><ChevronLeft size={13} /></button>
              <button type="button" onClick={() => seek(duration)} aria-label="إلى النهاية"><ChevronLeft size={16} /></button>
              <span className="mc-tc latin">{formatTimecode(currentTime, fps)}</span>
              <label className="mc-speed">
                السرعة
                <select value={speed} onChange={(e) => setSpeed(parseFloat(e.target.value))} aria-label="سرعة التشغيل">
                  {[0.25, 0.5, 1, 1.5, 2].map((s) => (
                    <option key={s} value={s}>{s}×</option>
                  ))}
                </select>
              </label>
              <label className="mc-motion-switch">
                <input
                  type="checkbox" checked={useCorrected && Boolean(correctedMotion)}
                  disabled={!correctedMotion}
                  onChange={(e) => setUseCorrected(e.target.checked)}
                />
                الحركة المصحّحة (الأصل محفوظ)
              </label>
            </div>
            <input
              type="range" className="mc-scrub"
              min={0} max={Math.max(0.001, timelineDuration)} step={1 / Math.max(1, fps)}
              value={Math.min(currentTime, timelineDuration)}
              onChange={(e) => { setPlaying(false); seek(parseFloat(e.target.value)); }}
              aria-label="الخط الزمني"
              disabled={!activeMotion}
            />
            <div className="mc-lanes" aria-label="مسارات التماس">
              {CONTACT_JOINTS.map((joint) => (
                <div key={joint} className="mc-lane">
                  <span className="mc-lane-label latin">{joint}</span>
                  <div
                    className="mc-lane-track"
                    onClick={(e) => {
                      if (!activeMotion) return;
                      const rect = (e.currentTarget as HTMLDivElement).getBoundingClientRect();
                      const ratio = (e.clientX - rect.left) / rect.width;
                      seek(ratio * timelineDuration);
                    }}
                  >
                    {timelineDuration > 0 && contactLane(joint).map(({ c, key }) => (
                      <span
                        key={key}
                        className={`mc-contact-block kind-${c.kind} src-${c.source}`}
                        style={{
                          right: `${(c.startFrame / Math.max(1, activeMotion?.frames.length ?? 1)) * 100}%`,
                          width: `${Math.max(1.2, ((c.endFrame - c.startFrame + 1) / Math.max(1, activeMotion?.frames.length ?? 1)) * 100)}%`,
                        }}
                        title={`${joint} ${c.startFrame}–${c.endFrame} (${c.source})`}
                      />
                    ))}
                    {timelineDuration > 0 && (
                      <span className="mc-playhead" style={{ right: `${(currentTime / timelineDuration) * 100}%` }} />
                    )}
                  </div>
                </div>
              ))}
            </div>
            <p className="mc-note">
              الحلقات الخضراء على الأرض = قدم ملامسة للأرض في الإطار الحالي. انقر مسار التماس للانتقال إلى ذلك الزمن.
            </p>
          </div>
        </section>

        {/* -------------------------------------------------- right column */}
        <aside className="mc-col">
          <div className="mc-panel">
            <h3><User size={15} /> الشخصية والإسقاط</h3>
            <label className="mc-field">
              شخصية RWS2 مدمجة (22 عظماً)
              <select
                value={charMode === "builtin" ? builtinId : ""}
                onChange={(e) => { if (e.target.value) onBuiltinChange(e.target.value as CharacterAssetId); }}
              >
                {charMode !== "builtin" && <option value="">— GLB مستورد —</option>}
                {Object.values(CHARACTERS).map((c) => (
                  <option key={c.id} value={c.id}>{c.name} · {c.en}</option>
                ))}
              </select>
            </label>
            <div className="mc-row">
              <label className="mc-file-btn">
                <Upload size={14} /> استيراد شخصية GLB
                <input type="file" accept=".glb" hidden onChange={(e) => void onGlbFile(e.target.files?.[0])} />
              </label>
              <button type="button" className="mc-btn-primary" disabled={loadingTestChar} onClick={() => void loadTestCharacter()}>
                <User size={14} /> {loadingTestChar ? "جارٍ تحميل الشخصية…" : "شخصية رجل GLB تجريبية (67 عظماً)"}
              </button>
              <button type="button" className="mc-btn-ghost" disabled={!hasGlbBuffer || charMode === "glb"} onClick={async () => {
                if (glbBufferRef.current && viewportRef.current) {
                  const info = await viewportRef.current.loadGlb(glbBufferRef.current);
                  setGlbInfo(info);
                  setMappingDraft(info.autoMapping);
                  setCharMode("glb");
                  say(`أُعيد تحميل شخصية GLB «${glbFileName}» (وضعية راحة ${info.restPose}).`, "ok");
                }
              }}>العودة لشخصية GLB</button>
            </div>
            {glbInfo && charMode === "glb" && (
              <p className="mc-note">
                {glbFileName} · {glbInfo.boneNames.length} عظماً · راحة {glbInfo.restPose} · {glbInfo.triangleCount.toLocaleString()} مثلثاً
                {glbInfo.missingRequired.length > 0 && (
                  <> · <strong className="mc-warn">ناقص تلقائياً: {glbInfo.missingRequired.join("، ")}</strong></>
                )}
              </p>
            )}
            {charMode === "glb" && glbInfo && (
              <div className="mc-mapping">
                <h4>خريطة العظام (مصدر قياسي ← هدف)</h4>
                {CANONICAL_JOINT_NAMES.map((joint) => {
                  const required = REQUIRED_CANONICAL_JOINTS.includes(joint);
                  const value = mappingDraft[joint] ?? "";
                  return (
                    <label key={joint} className="mc-map-row">
                      <span className="latin">{joint}{required ? " *" : ""}</span>
                      <select
                        value={value}
                        onChange={(e) => setMappingDraft({ ...mappingDraft, [joint]: e.target.value })}
                      >
                        <option value="">— غير مربوط —</option>
                        {glbInfo.boneNames.map((b) => (
                          <option key={b} value={b}>{b}</option>
                        ))}
                      </select>
                    </label>
                  );
                })}
                <div className="mc-row">
                  <input
                    type="text" placeholder="اسم ملف الخريطة (اختياري)" value={profileName}
                    onChange={(e) => setProfileName(e.target.value)}
                  />
                  <button type="button" onClick={applyMapping}>تطبيق الخريطة</button>
                </div>
                {profiles.length > 0 && (
                  <label className="mc-field">
                    ملفات خرائط محفوظة
                    <select
                      defaultValue=""
                      onChange={(e) => {
                        const p = profiles.find((x) => x.name === e.target.value);
                        if (p) {
                          setMappingDraft(p.mapping);
                          setProfileName(p.name);
                          say(`حُمّلت خريطة «${p.name}» في المحرّر — اضغط «تطبيق الخريطة».`);
                        }
                      }}
                    >
                      <option value="">اختر ملفاً…</option>
                      {profiles.map((p) => (
                        <option key={p.name} value={p.name}>{p.name}</option>
                      ))}
                    </select>
                  </label>
                )}
                <p className="mc-note">* عظام أساسية مطلوبة. التعرف التلقائي لم يُكمل الربط؟ اربط يدوياً هنا — لن تُسقط الحركة على هيكل ناقص بصمت.</p>
              </div>
            )}
          </div>

          <div className="mc-panel">
            <h3><Scissors size={15} /> تصحيح الحركة والتماسات</h3>
            <div className="mc-checks">
              <label className="mc-check"><input type="checkbox" checked={correctionSettings.footLock} onChange={(e) => { setCorrectionSettings({ ...correctionSettings, footLock: e.target.checked }); setCorrectionStale(Boolean(correctedMotion)); }} /> تثبيت القدم (Foot Lock)</label>
              <label className="mc-check"><input type="checkbox" checked={correctionSettings.handLock} onChange={(e) => { setCorrectionSettings({ ...correctionSettings, handLock: e.target.checked }); setCorrectionStale(Boolean(correctedMotion)); }} /> تثبيت اليد عند التماس</label>
              <label className="mc-check"><input type="checkbox" checked={correctionSettings.floorAlign} onChange={(e) => { setCorrectionSettings({ ...correctionSettings, floorAlign: e.target.checked }); setCorrectionStale(Boolean(correctedMotion)); }} /> محاذاة الأرضية</label>
              <label className="mc-check"><input type="checkbox" checked={correctionSettings.jointLimits} onChange={(e) => { setCorrectionSettings({ ...correctionSettings, jointLimits: e.target.checked }); setCorrectionStale(Boolean(correctedMotion)); }} /> حدود المفاصل التشريحية</label>
              <label className="mc-check"><input type="checkbox" checked={correctionSettings.smoothRoot} onChange={(e) => { setCorrectionSettings({ ...correctionSettings, smoothRoot: e.target.checked }); setCorrectionStale(Boolean(correctedMotion)); }} /> تنعيم مسار الجذر</label>
            </div>
            <label className="mc-field">
              تنعيم الدوران σ (إطارات، 0 = إيقاف)
              <input
                type="range" min={0} max={4} step={0.2} value={correctionSettings.smoothSigmaFrames}
                onChange={(e) => { setCorrectionSettings({ ...correctionSettings, smoothSigmaFrames: parseFloat(e.target.value) }); setCorrectionStale(Boolean(correctedMotion)); }}
              />
              <span className="latin">{correctionSettings.smoothSigmaFrames.toFixed(1)}</span>
            </label>
            <label className="mc-field">
              قوة التثبيت
              <select
                value={correctionSettings.lockPreset}
                onChange={(e) => { setCorrectionSettings({ ...correctionSettings, lockPreset: e.target.value as CorrectionSettings["lockPreset"] }); setCorrectionStale(Boolean(correctedMotion)); }}
              >
                <option value="weak">ضعيفة (حركة أكثر)</option>
                <option value="normal">متوسطة</option>
                <option value="strong">قوية (قد تقاوم انزلاقاً مقصوداً)</option>
              </select>
            </label>
            <div className="mc-row">
              <button type="button" className="mc-btn-ghost" onClick={detectContactsNow} disabled={!rawMotion}><RefreshCw size={13} /> إعادة كشف التماسات</button>
              <button type="button" className="mc-btn-primary" onClick={applyCorrection} disabled={!rawMotion}>تطبيق التصحيح</button>
            </div>
            {metrics && (
              <p className="mc-note">
                قبل ← بعد: انزلاق القدم <span className="latin">{metrics.before.footSlideMeanMps.toFixed(2)} ← {metrics.after.footSlideMeanMps.toFixed(2)} م/ث</span> ·
                اهتزاز <span className="latin">{metrics.before.jitterMeanRadPerSec2.toFixed(1)} ← {metrics.after.jitterMeanRadPerSec2.toFixed(1)}</span> ·
                تماس قدم <span className="latin">{metrics.after.footContacts}</span>
              </p>
            )}
            <div className="mc-contact-editor">
              <h4>تحرير فترات التماس يدوياً</h4>
              <div className="mc-row mc-row-wrap">
                {CONTACT_JOINTS.map((j) => (
                  <button key={j} type="button" className={`mc-chip ${contactJoint === j ? "is-active" : ""}`} onClick={() => setContactJoint(j)}>
                    <span className="latin">{j}</span>
                  </button>
                ))}
              </div>
              <p className="mc-note">
                {pendingContactStart === null
                  ? `البلاي-هيد عند الإطار ${currentFrame}. اضغط «بداية» هنا ثم انتقل وأنهِ.`
                  : `البداية سُجلت عند ${pendingContactStart} — حرّك البلاي-هيد ثم «إنهاء».`}
              </p>
              <div className="mc-row">
                <button type="button" onClick={markContactStart}>تعيين البداية هنا</button>
                <button type="button" onClick={markContactEnd} disabled={pendingContactStart === null}>إنهاء التماس هنا</button>
              </div>
              <ul className="mc-contact-list">
                {contacts.map((c, i) => (
                  <li key={`${c.joint}-${c.startFrame}-${i}`}>
                    <span className="latin">{c.joint}</span>
                    <span>إطار <span className="latin">{c.startFrame}–{c.endFrame}</span></span>
                    <span className={`mc-src src-${c.source}`}>{c.source === "manual" ? "يدوي" : "تلقائي"}</span>
                    <button type="button" className="mc-icon-btn" onClick={() => deleteContact(i)} aria-label="حذف الفترة"><X size={13} /></button>
                  </li>
                ))}
                {contacts.length === 0 && <li className="mc-note">لا فترات تماس — اضغط «إعادة كشف التماسات».</li>}
              </ul>
            </div>
          </div>

          <div className="mc-panel">
            <h3><Download size={15} /> التصدير والمكتبة</h3>
            <div className="mc-row mc-row-wrap">
              <button type="button" onClick={() => exportActive("json")} disabled={!activeMotion}>حركة JSON (قابلة لإعادة الاستخدام)</button>
              <button type="button" onClick={() => exportActive("bvh")} disabled={!activeMotion}>BVH</button>
              <button type="button" onClick={() => void exportGlb()} disabled={!activeMotion || charMode !== "glb"} title={charMode !== "glb" ? "متاح لشخصيات GLB المستوردة" : ""}>
                شخصية GLB متحركة
              </button>
            </div>
            <p className="mc-note">
              JSON يحتفظ بالهيكل المصدر والثقة والتماسات وسجل التصحيح — افتحه مع شخصية أخرى متوافقة دون إعادة استدلال.
              {charMode !== "glb" && " تصدير GLB يتطلب شخصية GLB مستوردة؛ المدمجة تُصدَّر BVH/JSON."}
            </p>
            <div className="mc-row">
              <label className="mc-file-btn mc-file-btn-ghost">
                <FolderOpen size={13} /> فتح ملف مشروع
                <input type="file" accept=".json" hidden onChange={(e) => void importProjectFile(e.target.files?.[0])} />
              </label>
            </div>
            <h4>مشاريع محفوظة على هذا الجهاز</h4>
            <ul className="mc-library">
              {library.map((p) => (
                <li key={p.id}>
                  <button type="button" className="mc-library-open" onClick={() => void openProject(p.id)}>
                    <strong>{p.name}</strong>
                    <small>{new Date(p.updatedAt).toLocaleString("ar")} · {p.characterLabel} · {p.hasMotion ? "حركة محفوظة" : "بلا حركة"}{p.hasVideo ? " · فيديو" : ""}</small>
                  </button>
                  <button type="button" className="mc-icon-btn" onClick={() => void removeProject(p.id)} aria-label="حذف المشروع"><Trash2 size={14} /></button>
                </li>
              ))}
              {library.length === 0 && <li className="mc-note">لا مشاريع بعد — أعد بناء حركة ثم «حفظ المشروع».</li>}
            </ul>
          </div>
        </aside>
      </section>

      <footer className="mc-footer">
        <span>
          خط الأنابيب: فيديو ← كشف/تتبع ← وضعيات ثلاثية الأبعاد ← تصحيح تماس ← إسقاط على الشخصية ← معاينة متزامنة ← أصل حركة قابل لإعادة الاستخدام.
          الإصدار على الجهاز تقدير أحادي الكاميرا وليس حقيقة أرضية؛ للجودة الكاملة فعّل جسر GPU الخارجي اختيارياً.
        </span>
        <span className="latin">rws2-motion v1 · <Link href="/motion">استوديو الحركة</Link></span>
      </footer>
    </main>
  );
}
