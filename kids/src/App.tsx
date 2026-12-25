import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  Apple,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsUp,
  CircleHelp,
  Clapperboard,
  Download,
  EyeOff,
  Film,
  FolderOpen,
  Footprints,
  Hand,
  Heart,
  Lightbulb,
  Maximize2,
  Menu,
  MessageCircle,
  MoonStar,
  Music4,
  Palette,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCw,
  Save,
  Settings2,
  Share2,
  Sparkles,
  Star,
  Trash2,
  Undo2,
  Redo2,
  Upload,
  Users,
  Volume2,
  VolumeX,
  Wand2,
  Wind,
  X,
  type LucideIcon,
} from "lucide-react";
import catalog from "../content/catalog.json";
import { evaluate } from "./evaluate";
import { layout as computeLayout, ACTION_INFO, CAMERAS, MOODS, MUSIC, SCENES, SPECIES, EMOTES, type ActionKind, type CameraId, type EmoteId, type Mood, type MusicId, type SceneId, type Species } from "./model";
import { Stage } from "./stage";
import { drawOverlay } from "./overlay";
import { KidAudio } from "./audio";
import { exportFilm, supportedFormats } from "./export";
import { pickFile, saveBlob, setBackHandler, shareFile, vibrate, isAndroid } from "./bridge";
import { SPECIES_LIST, store, type AppSnapshot } from "./store";
import "./styles.css";

type Sheet = null | "actions" | "talk" | "scene" | "lab" | "menu" | "export" | "credits" | "settings";
type Targeting = { actorId: string; kind: "walk" | "run" | "jump" } | null;

const CATALOG = catalog as unknown as { items: { id: string; kind: string; name: string; file: string }[] };
const MODEL_IDS = CATALOG.items.filter((i) => i.kind === "model").map((i) => i.id);

const ACTION_ICON: Record<ActionKind, LucideIcon> = {
  walk: Footprints,
  run: Wind,
  jump: ChevronsUp,
  eat: Apple,
  dance: Music4,
  spin: RotateCw,
  sleep: MoonStar,
  say: MessageCircle,
  emote: Heart,
  greet: Hand,
  hide: EyeOff,
  appear: Sparkles,
};

const EMOTE_ICON: Record<EmoteId, LucideIcon> = {
  heart: Heart,
  star: Star,
  music: Music4,
  idea: Lightbulb,
  question: CircleHelp,
  zzz: MoonStar,
  sparkle: Sparkles,
};

const SPECIES_EMOJI_NAME: Record<Species, string> = {
  fox: "ثعلب",
  shiba: "شيبا",
  husky: "هسكي",
  alpaca: "ألبكة",
  deer: "غزالة",
  wolf: "ذئب",
  cow: "بقرة",
  bull: "ثور",
  donkey: "حمار",
  horse: "حصان",
  horse_white: "حصان أبيض",
  stag: "أيل",
  triceratops: "ديناصور",
  stegosaurus: "ستيغي",
  parasaur: "بارا",
};

const TALK_SUGGESTIONS = [
  "مرحبًا يا أصدقاء!",
  "هيا بنا نلعب!",
  "انظروا ماذا وجدت!",
  "أنا سعيد جدًا اليوم.",
  "شكرًا يا صديقي.",
  "هل نذهب إلى الغابة؟",
];

const QUALITIES = [
  { id: "720", name: "٧٢٠p", width: 1280, height: 720, note: "أسرع، مناسب للمشاركة" },
  { id: "1080", name: "١٠٨٠p", width: 1920, height: 1080, note: "أوضح، أبطأ على الهاتف" },
] as const;

function fmt(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

function arabicNum(n: number): string {
  return String(n).replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[Number(d)]);
}

function useStoreSnapshot(): AppSnapshot {
  return useSyncExternalStore(store.subscribe, store.snapshot, store.snapshot);
}

export default function App() {
  const snap = useStoreSnapshot();
  const { project, mode, selectedActorId, selectedBeatId, prefs, welcome, canUndo, canRedo, lilToast } = snap;
  const layout = useMemo(() => computeLayout(project), [project]);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<Stage | null>(null);
  const audioRef = useRef<KidAudio | null>(null);
  const timeRef = useRef(0);
  const playingRef = useRef(false);
  const playStartRef = useRef(0);
  const playFromRef = useRef(0);
  const lastUiRef = useRef(0);
  const exportRef = useRef(false);

  const [ready, setReady] = useState(false);
  const [loadRatio, setLoadRatio] = useState(0);
  const [loadName, setLoadName] = useState("");
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [ended, setEnded] = useState(false);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [targeting, setTargeting] = useState<Targeting>(null);
  const [portraits, setPortraits] = useState<Record<string, string>>({});
  const [quality, setQuality] = useState<"720" | "1080">("720");
  const [exportState, setExportState] = useState<
    | null
    | { phase: "running"; ratio: number; phaseName: string }
    | { phase: "done"; text: string; path?: string; mime: string; ext: string }
    | { phase: "error"; text: string }
  >(null);
  const [formats, setFormats] = useState<{ avc: string | null; vp9: string | null; aac: boolean; opus: boolean } | null>(null);
  const [editingBeat, setEditingBeat] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const projectRef = useRef(project);
  projectRef.current = project;
  const layoutRef = useRef(layout);
  layoutRef.current = layout;
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const selectedRef = useRef(selectedActorId);
  selectedRef.current = selectedActorId;
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;

  /* ----------------------------- تحميل المسرح ----------------------------- */

  useEffect(() => {
    if (!canvasRef.current) return;
    const stage = new Stage(canvasRef.current, MODEL_IDS);
    stageRef.current = stage;
    audioRef.current = new KidAudio();
    let cancelled = false;
    stage
      .load((done, total, id) => {
        if (cancelled) return;
        setLoadRatio(done / total);
        setLoadName(id);
      })
      .then(() => {
        if (cancelled) return;
        setReady(true);
        void audioRef.current?.load();
      })
      .catch((err) => {
        console.error(err);
        setLoadName("تعذّر تحميل الأصول");
      });
    return () => {
      cancelled = true;
      stage.dispose();
      audioRef.current?.stop();
      stageRef.current = null;
    };
    // مرة واحدة عند التركيب.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ------------------------------- المقاسات ------------------------------- */

  const syncSize = useCallback(() => {
    const canvas = canvasRef.current;
    const overlay = overlayRef.current;
    const stage = stageRef.current;
    if (!canvas || !overlay || !stage) return;
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, h < 400 ? 1.5 : 2);
    stage.setSize(w, h, dpr);
    overlay.width = Math.round(w * dpr);
    overlay.height = Math.round(h * dpr);
  }, []);

  useEffect(() => {
    if (!ready) return;
    syncSize();
    const onResize = () => syncSize();
    window.addEventListener("resize", onResize);
    const ro = new ResizeObserver(() => syncSize());
    if (canvasRef.current) ro.observe(canvasRef.current);
    return () => {
      window.removeEventListener("resize", onResize);
      ro.disconnect();
    };
  }, [ready, syncSize]);

  /* ----------------------------- مزامنة المشهد ----------------------------- */

  useEffect(() => {
    if (!ready) return;
    stageRef.current?.setEnvironment(project.scene, project.mood);
    stageRef.current?.syncActors(project);
    syncSize();
  }, [ready, project, syncSize]);

  useEffect(() => {
    if (!ready) return;
    const stage = stageRef.current;
    if (!stage) return;
    const next: Record<string, string> = {};
    for (const actor of project.actors) {
      const key = `${actor.species}-${actor.palette}`;
      const url = portraits[key] ?? stage.renderPortrait(actor.species, actor.palette, 128);
      if (url) next[key] = url;
    }
    for (const species of SPECIES_LIST) {
      const key = `${species}-0`;
      if (!next[key] && !portraits[key]) {
        const url = stage.renderPortrait(species, 0, 128);
        if (url) next[key] = url;
      }
    }
    if (Object.keys(next).length) setPortraits((prev) => ({ ...prev, ...next }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, project.actors]);

  /* -------------------------------- الرسم -------------------------------- */

  useEffect(() => {
    if (!ready) return;
    let raf = 0;
    let ambient = 0;
    const loop = () => {
      const stage = stageRef.current;
      if (stage && !exportRef.current) {
        const t = timeRef.current;
        const state = evaluate(projectRef.current, layoutRef.current, t, selectedRef.current);
        stage.setCamera(state);
        stage.apply(projectRef.current, state, t);
        ambient += 0.016;
        stage.animateAmbient(ambient);
        stage.updateParticles(state, t);
        stage.render();
        const overlay = overlayRef.current;
        if (overlay) {
          const watch = modeRef.current === "watch";
          drawOverlay(overlay, stage, projectRef.current, state, { showTitle: watch, showEnd: watch, editMode: !watch });
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [ready]);

  /* ------------------------------- التشغيل ------------------------------- */

  const stop = useCallback(() => {
    playingRef.current = false;
    setPlaying(false);
    audioRef.current?.stop();
  }, []);

  const seek = useCallback(
    (value: number) => {
      const total = layoutRef.current.total;
      const t = Math.min(total, Math.max(0, value));
      timeRef.current = t;
      setTime(t);
      setEnded(false);
      if (playingRef.current) {
        playFromRef.current = t;
        playStartRef.current = performance.now();
        void audioRef.current?.play(projectRef.current, layoutRef.current, t, {
          muted: prefsRef.current.muted,
          music: prefsRef.current.music,
          sfx: prefsRef.current.sfx,
        });
      }
    },
    [],
  );

  const play = useCallback(
    (from?: number) => {
      const total = layoutRef.current.total;
      const startAt = from ?? (timeRef.current >= total - 0.04 ? 0 : timeRef.current);
      timeRef.current = startAt;
      setTime(startAt);
      playFromRef.current = startAt;
      playStartRef.current = performance.now();
      playingRef.current = true;
      setPlaying(true);
      setEnded(false);
      void audioRef.current?.ensure().then(() => {
        audioRef.current?.play(projectRef.current, layoutRef.current, startAt, {
          muted: prefsRef.current.muted,
          music: prefsRef.current.music,
          sfx: prefsRef.current.sfx,
        });
      });
    },
    [],
  );

  useEffect(() => {
    let raf = 0;
    const tick = () => {
      if (playingRef.current) {
        const t = playFromRef.current + (performance.now() - playStartRef.current) / 1000;
        if (t >= layoutRef.current.total) {
          timeRef.current = layoutRef.current.total;
          setTime(layoutRef.current.total);
          playingRef.current = false;
          setPlaying(false);
          setEnded(true);
          audioRef.current?.stop();
        } else {
          timeRef.current = t;
          if (performance.now() - lastUiRef.current > 90) {
            setTime(t);
            lastUiRef.current = performance.now();
          }
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    audioRef.current?.setMuted(prefs.muted);
    audioRef.current?.setMusicLevel(prefs.music);
  }, [prefs]);

  useEffect(() => {
    stop();
    setEnded(false);
    if (timeRef.current > layout.total) seek(layout.total);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.id, layout.total]);

  /* ------------------------------ التفاعل ------------------------------ */

  const selectedActor = project.actors.find((a) => a.id === selectedActorId) ?? project.actors[0];
  const selectedBeat = project.beats.find((b) => b.id === selectedBeatId) ?? null;

  const onCanvasPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) return;
    if ((e.target as HTMLElement).closest("button, input, textarea")) return;
    const rect = canvas.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
    if (targeting) {
      const point = stage.groundPoint(nx, ny);
      if (point) {
        store.addBeat(targeting.actorId, targeting.kind, { x: point.x, z: point.z });
        setTargeting(null);
        vibrate(14);
      }
      return;
    }
    const id = stage.pick(nx, ny);
    if (id) {
      store.selectActor(id);
      vibrate(8);
    }
  };

  const beginAction = (kind: ActionKind) => {
    if (!selectedActor) {
      store.toast("اختر صديقًا أولًا");
      return;
    }
    if (kind === "walk" || kind === "run" || kind === "jump") {
      setTargeting({ actorId: selectedActor.id, kind });
      setSheet(null);
      vibrate(10);
      return;
    }
    if (kind === "say") {
      setEditingBeat(null);
      setSheet("talk");
      return;
    }
    if (kind === "emote") {
      store.addBeat(selectedActor.id, "emote", { emote: "heart" });
      return;
    }
    store.addBeat(selectedActor.id, kind);
  };

  const openWatch = () => {
    setSheet(null);
    store.setMode("watch");
    seek(0);
    setTimeout(() => play(0), 60);
  };

  /* ------------------------------- التصدير ------------------------------- */

  const openExport = async () => {
    setSheet("export");
    if (!formats) {
      try {
        setFormats(await supportedFormats());
      } catch {
        setFormats({ avc: null, vp9: null, aac: false, opus: false });
      }
    }
  };

  const runExport = async () => {
    const stage = stageRef.current;
    const audio = audioRef.current;
    if (!stage || !audio) return;
    stop();
    exportRef.current = true;
    const controller = new AbortController();
    abortRef.current = controller;
    const q = QUALITIES.find((x) => x.id === quality) ?? QUALITIES[0];
    setExportState({ phase: "running", ratio: 0, phaseName: "نحضّر الصوت" });
    try {
      const result = await exportFilm(
        project,
        layout,
        stage,
        audio,
        { width: q.width, height: q.height, fps: 30 },
        (p) => {
          setExportState({
            phase: "running",
            ratio: p.ratio,
            phaseName: p.phase === "audio" ? "نحضّر الصوت" : p.phase === "muxing" ? "نجمع الفيديو" : "نرسم اللقطات",
          });
        },
        controller.signal,
      );
      const saved = await saveBlob(result.blob, `rakan-kids.${result.ext}`);
      const sizeMb = (result.blob.size / 1e6).toFixed(1);
      setExportState({
        phase: "done",
        text: `جاهز! ${sizeMb} ميغابايت · ${Math.round(result.seconds)} ثانية · ${q.name}${result.withAudio ? " مع الصوت" : " بدون صوت"}. ${
          saved.method === "android" ? "حُفظ في مجلد التنزيلات." : "بدأ تنزيل الملف."
        }`,
        path: saved.path,
        mime: result.blob.type,
        ext: result.ext,
      });
    } catch (err) {
      console.error(err);
      const message = err instanceof Error ? err.message : "تعذّر التصدير";
      setExportState({ phase: "error", text: message });
    } finally {
      exportRef.current = false;
      abortRef.current = null;
      const canvas = canvasRef.current;
      if (canvas) syncSize();
    }
  };

  const saveProject = async () => {
    try {
      const blob = new Blob([store.exportJson()], { type: "application/json" });
      const saved = await saveBlob(blob, "rakan-kids-story.json");
      store.toast(saved.method === "android" ? "حُفظ ملف الحكاية في التنزيلات" : "بدأ تنزيل ملف الحكاية");
    } catch (err) {
      store.toast(err instanceof Error ? err.message : "تعذّر الحفظ");
    }
  };

  const importStory = async () => {
    const picked = await pickFile();
    if (!picked) return;
    try {
      const json = JSON.parse(picked.text);
      const projectRaw = json && typeof json === "object" && "project" in json ? json.project : json;
      if (store.importProject(projectRaw)) {
        setSheet(null);
        seek(0);
      }
    } catch {
      store.toast("الملف ليس ملف حكاية صالح");
    }
  };

  const share = async () => {
    if (exportState?.phase === "done" && exportState.path) {
      shareFile(exportState.path, exportState.mime);
    } else {
      await saveProject();
    }
  };

  /* ------------------------------ الأزرار الخلفية ------------------------------ */

  useEffect(() => {
    setBackHandler(() => {
      if (sheet) {
        setSheet(null);
        return true;
      }
      if (targeting) {
        setTargeting(null);
        return true;
      }
      if (mode === "watch") {
        stop();
        store.setMode("edit");
        return true;
      }
      return false;
    });
    return () => setBackHandler(null);
  }, [sheet, targeting, mode, stop]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (e.code === "Space") {
        e.preventDefault();
        if (playing) {
          stop();
        } else {
          play();
        }
      }
      if (e.key === "Escape") {
        if (sheet) setSheet(null);
        else if (targeting) setTargeting(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [playing, sheet, targeting, stop, play]);

  /* ------------------------------ واجهة الاختبار ------------------------------ */

  useEffect(() => {
    const api = {
      get ready() {
        return ready;
      },
      seek,
      play: () => play(),
      pause: stop,
      project: () => store.snapshot().project,
      setMode: (m: "edit" | "watch") => store.setMode(m),
      openSheet: (s: Sheet) => setSheet(s),
      addBeat: (kind: ActionKind) => selectedRef.current && store.addBeat(selectedRef.current, kind),
      beatCount: () => store.snapshot().project.beats.length,
      actorCount: () => store.snapshot().project.actors.length,
      undo: () => store.undo(),
      redo: () => store.redo(),
      exportState: () => exportState,
      startExport: (q: "720" | "1080" = "720") => {
        setQuality(q);
        return runExport();
      },
      state: () => ({ time: timeRef.current, playing: playingRef.current, mode: modeRef.current, sheet }),
    };
    (window as unknown as { studio?: typeof api }).studio = api;
  }, [ready, seek, play, stop, sheet, exportState, runExport]);

  /* -------------------------------- العرض -------------------------------- */

  if (location.pathname.endsWith("/assets") || location.hash === "#assets") {
    return <AssetLibrary ready={ready} stageRef={stageRef} />;
  }

  const topbar = (
    <div className="topbar">
      <div className="brand">
        <span className="brand-logo">
          <Sparkles size={20} />
        </span>
        <span>
          <strong>ركن الصغار</strong>
          <small>استوديو كرتون الأطفال</small>
        </span>
      </div>
      <div className="top-actions">
        <button className="icon-btn ghost" aria-label="تراجع" onClick={() => store.undo()} disabled={!canUndo}>
          <Undo2 size={19} />
        </button>
        <button className="icon-btn ghost" aria-label="إعادة" onClick={() => store.redo()} disabled={!canRedo}>
          <Redo2 size={19} />
        </button>
        <button
          className="icon-btn ghost"
          aria-label={prefs.muted ? "تشغيل الصوت" : "كتم الصوت"}
          onClick={() => store.setPrefs({ muted: !prefs.muted })}
        >
          {prefs.muted ? <VolumeX size={19} /> : <Volume2 size={19} />}
        </button>
        <button className="icon-btn accent" aria-label="القائمة" onClick={() => setSheet("menu")}>
          <Menu size={20} />
        </button>
      </div>
    </div>
  );

  const frame = (
    <div className={`stage-frame ${targeting ? "targeting" : ""}`} onPointerUp={onCanvasPointer}>
      {mode === "edit" ? topbar : null}
      <canvas ref={canvasRef} />
      <canvas ref={overlayRef} className="overlay" />
      <div className="stage-grain" />
      {targeting ? (
        <div className="stage-hint">
          المس المكان الذي {targeting.kind === "jump" ? "يقفز إليه" : targeting.kind === "run" ? "يجري إليه" : "يمشي إليه"}{" "}
          {project.actors.find((a) => a.id === targeting.actorId)?.name}
          <button onClick={() => setTargeting(null)}>إلغاء</button>
        </div>
      ) : null}

      {mode === "watch" && ended ? (
        <div className="watch-ui" style={{ pointerEvents: "none" }}>
          <div />
          <div className="watch-bottom" style={{ pointerEvents: "auto" }}>
            <button className="round-btn big" aria-label="أعد الحكاية" onClick={() => play(0)}>
              <RefreshCw size={24} />
            </button>
            <span style={{ fontWeight: 800, fontSize: 14 }}>انتهت الحكاية — أعِدها أو ارجع لتصنع غيرها</span>
            <button className="round-btn" aria-label="رجوع للتعديل" onClick={() => { stop(); store.setMode("edit"); }}>
              <X size={20} />
            </button>
          </div>
        </div>
      ) : null}
      {mode === "watch" && !ended ? (
        <div className="watch-ui">
          <div className="watch-bottom">
            <button className="round-btn" aria-label="إغلاق المشاهدة" onClick={() => { stop(); store.setMode("edit"); }}>
              <X size={20} />
            </button>
            <button className="round-btn" aria-label="أعد من البداية" onClick={() => play(0)}>
              <RefreshCw size={19} />
            </button>
            <button className="round-btn big" aria-label={playing ? "إيقاف" : "تشغيل"} onClick={() => (playing ? stop() : play())}>
              {playing ? <Pause size={24} /> : <Play size={24} />}
            </button>
            <div className="scrub">
              <input
                type="range"
                min={0}
                max={Math.max(0.1, layout.total)}
                step={0.05}
                value={time}
                onChange={(e) => seek(Number(e.target.value))}
                aria-label="موضع الحكاية"
              />
              <span className="time">
                {fmt(time)} / {fmt(layout.total)}
              </span>
            </div>
            <button
              className="round-btn"
              aria-label={prefs.muted ? "تشغيل الصوت" : "كتم الصوت"}
              onClick={() => store.setPrefs({ muted: !prefs.muted })}
            >
              {prefs.muted ? <VolumeX size={19} /> : <Volume2 size={19} />}
            </button>
            <button className="round-btn" aria-label="تصدير" onClick={() => void openExport()}>
              <Download size={19} />
            </button>
          </div>
        </div>
      ) : null}

    </div>
  );

  return (
    <div className={`app ${mode === "watch" ? "watching" : ""}`}>
      <div className="stage-area">{frame}</div>

      {mode === "edit" ? (
        <div className="deck">
          <div className="deck-head">
            <div className="title-edit">
              <Film size={18} />
              <input value={project.title} onChange={(e) => store.setTitle(e.target.value)} aria-label="عنوان الحكاية" maxLength={60} />
            </div>
            <span className="meta">
              {arabicNum(project.beats.length)} لقطة · {fmt(layout.total)}
            </span>
          </div>

          <div className="section-label">
            <span>الأصدقاء على المسرح</span>
            <button onClick={() => setSheet("lab")}>
              <Users size={12} style={{ verticalAlign: "-2px", marginLeft: 3 }} /> غرفة الأصدقاء
            </button>
          </div>
          <div className="actors">
            {project.actors.map((actor) => {
              const portrait = portraits[`${actor.species}-${actor.palette}`] ?? portraits[`${actor.species}-0`];
              return (
                <button
                  key={actor.id}
                  className={`actor-chip ${actor.id === selectedActor?.id ? "selected" : ""}`}
                  onClick={() => {
                    store.selectActor(actor.id);
                    vibrate(6);
                  }}
                >
                  {portrait ? <img src={portrait} alt="" /> : <span className="dot" />}
                  <span className="actor-text">
                    <span className="name">{actor.name}</span>
                    <span className="species">{SPECIES_EMOJI_NAME[actor.species]}</span>
                  </span>
                </button>
              );
            })}
            <button className="actor-chip add" onClick={() => setSheet("lab")}>
              <Plus size={16} /> صديق
            </button>
          </div>

          <div className="actions-grid">
            {(["walk", "say", "jump", "dance", "emote"] as ActionKind[]).map((kind) => {
              const Icon = ACTION_ICON[kind];
              return (
                <button key={kind} className={`action-btn ${kind === "walk" ? "move" : kind === "jump" ? "jump" : kind === "dance" ? "dance" : kind === "say" ? "say" : "emote"}`} onClick={() => beginAction(kind)}>
                  <span className="ico">
                    <Icon size={18} />
                  </span>
                  {ACTION_INFO[kind].name}
                </button>
              );
            })}
            <button className="action-btn" onClick={() => setSheet("actions")}>
              <span className="ico" style={{ background: "#ffe9bd" }}>
                <Plus size={18} />
              </span>
              المزيد
            </button>
          </div>

          <div className="play-row">
            <button className={`play-btn ${mode === "edit" ? "watch" : ""}`} onClick={openWatch}>
              <Play size={20} /> شاهد الحكاية
            </button>
            <div className="scrub">
              <button className="mini-btn" aria-label={playing ? "إيقاف" : "تشغيل"} onClick={() => (playing ? stop() : play())}>
                {playing ? <Pause size={16} /> : <Play size={16} />}
              </button>
              <input
                type="range"
                min={0}
                max={Math.max(0.1, layout.total)}
                step={0.05}
                value={time}
                onChange={(e) => seek(Number(e.target.value))}
                aria-label="موضع الحكاية"
              />
              <span className="time">{fmt(time)}</span>
            </div>
            <button className="icon-btn" aria-label="تصدير الفيديو" onClick={() => void openExport()}>
              <Download size={19} />
            </button>
          </div>

          <div className="section-label">
            <span>لقطات الحكاية (بالترتيب)</span>
            <span>{selectedActor ? `المحدد: ${selectedActor.name}` : ""}</span>
          </div>

          {selectedBeat ? (
            <div className="beat-edit">
              <span>
                {ACTION_INFO[selectedBeat.kind].name}
                {selectedBeat.kind === "say" && selectedBeat.text ? `: ${selectedBeat.text}` : ""}
              </span>
              <button className="mini-btn" aria-label="قدّم اللقطة" onClick={() => store.moveBeat(selectedBeat.id, -1)}>
                <ChevronRight size={15} />
              </button>
              <button className="mini-btn" aria-label="أخّر اللقطة" onClick={() => store.moveBeat(selectedBeat.id, 1)}>
                <ChevronLeft size={15} />
              </button>
              <button
                className="mini-btn"
                onClick={() => {
                  if (selectedBeat.kind === "say") {
                    setEditingBeat(selectedBeat.id);
                    setSheet("talk");
                  } else if (selectedBeat.kind === "walk" || selectedBeat.kind === "run") {
                    setTargeting({ actorId: selectedBeat.actorId, kind: selectedBeat.kind });
                    store.deleteBeat(selectedBeat.id);
                  } else {
                    store.toast("اختر لقطة أخرى لتعديلها");
                  }
                }}
              >
                تعديل
              </button>
              <button className="mini-btn danger" aria-label="حذف اللقطة" onClick={() => store.deleteBeat(selectedBeat.id)}>
                <Trash2 size={15} />
              </button>
            </div>
          ) : null}

          <div
            className="timeline"
            onScroll={(e) => {
              if (e.currentTarget.scrollTop !== 0) e.currentTarget.scrollTop = 0;
            }}
          >
            {project.beats.map((beat, index) => {
              const actor = project.actors.find((a) => a.id === beat.actorId);
              const Icon = ACTION_ICON[beat.kind];
              const isActive = layout.windows[index] && time >= layout.windows[index].start && time < layout.windows[index].start + layout.windows[index].dur;
              return (
                <button
                  key={beat.id}
                  className={`beat ${beat.id === selectedBeatId ? "selected" : ""} ${isActive ? "active" : ""}`}
                  onClick={() => {
                    store.selectBeat(beat.id);
                    if (layout.windows[index]) seek(layout.windows[index].start + 0.05);
                  }}
                >
                  <span className="dot" style={{ background: `#${(actor?.palette === 1 ? "8f7bd8" : actor?.palette === 2 ? "4fb3a0" : "ff8a7a")}` }}>
                    {index + 1}
                  </span>
                  <span className="label">
                    {actor?.name} · {ACTION_INFO[beat.kind].short}
                  </span>
                  {beat.camera ? (
                    <span className="cam">
                      <Camera size={10} /> {CAMERAS[beat.camera].name}
                    </span>
                  ) : null}
                  <Icon size={13} />
                </button>
              );
            })}
            {project.beats.length === 0 ? (
              <button className="beat add" onClick={() => setSheet("actions")}>
                <Plus size={14} /> أضف أول لقطة
              </button>
            ) : null}
          </div>
          <div className="deck-tip">
            <Sparkles size={14} />
            <span>نصيحة: المس «شاهد الحكاية» في أي وقت لترى ما بنيته، ثم أعِد التعديل.</span>
          </div>
        </div>
      ) : null}

      {sheet ? (
        <div className="sheet-backdrop" onClick={(e) => { if (e.target === e.currentTarget) setSheet(null); }}>
          <div className="sheet" role="dialog" aria-modal="true">
            <div className="sheet-handle" />
            {sheet === "actions" ? (
              <ActionsSheet onPick={(kind) => { beginAction(kind); }} onClose={() => setSheet(null)} />
            ) : null}
            {sheet === "talk" ? (
              <TalkSheet
                key={editingBeat ?? "new"}
                initialText={editingBeat ? selectedBeat?.text ?? "" : ""}
                initialEmote={selectedBeat?.emote ?? "sparkle"}
                editing={!!editingBeat}
                onClose={() => { setSheet(null); setEditingBeat(null); }}
                onSubmit={(text, emote) => {
                  if (!selectedActor) return;
                  if (editingBeat) store.updateBeat(editingBeat, { text, emote });
                  else store.addBeat(selectedActor.id, "say", { text, emote });
                  setSheet(null);
                  setEditingBeat(null);
                  vibrate(12);
                }}
              />
            ) : null}
            {sheet === "scene" ? (
              <SceneSheet
                project={project}
                onScene={(s) => { stop(); store.setScene(s); }}
                onMood={(m) => store.setMood(m)}
                onCamera={(c) => store.setCamera(c)}
                onMusic={(m) => store.setMusic(m)}
                onClose={() => setSheet(null)}
              />
            ) : null}
            {sheet === "lab" ? (
              <LabSheet
                project={project}
                selectedActorId={selectedActor?.id ?? null}
                portraits={portraits}
                onClose={() => setSheet(null)}
              />
            ) : null}
            {sheet === "menu" ? (
              <MenuSheet
                snap={snap}
                onClose={() => setSheet(null)}
                onWatch={openWatch}
                onScene={() => setSheet("scene")}
                onExport={() => void openExport()}
                onSave={saveProject}
                onImport={importStory}
                onCredits={() => setSheet("credits")}
                onSettings={() => setSheet("settings")}
                onDemo={() => { store.newStory("demo"); setSheet(null); seek(0); }}
                onNew={() => { store.newStory("starter"); setSheet(null); seek(0); }}
              />
            ) : null}
            {sheet === "export" ? (
              <ExportSheet
                quality={quality}
                setQuality={setQuality}
                formats={formats}
                state={exportState}
                onStart={() => void runExport()}
                onCancel={() => abortRef.current?.abort()}
                onClose={() => { setSheet(null); setExportState(null); }}
                onShare={() => void share()}
                onRetry={() => { setExportState(null); }}
                projectTitle={project.title}
              />
            ) : null}
            {sheet === "credits" ? <CreditsSheet onClose={() => setSheet(null)} /> : null}
            {sheet === "settings" ? (
              <SettingsSheet
                prefs={prefs}
                onClose={() => setSheet(null)}
                onChange={(p) => store.setPrefs(p)}
              />
            ) : null}
          </div>
        </div>
      ) : null}

      {welcome && ready && mode === "edit" ? (
        <div className="welcome">
          <div className="welcome-card">
            <div className="welcome-art">
              {portraits["fox-0"] ? <img src={portraits["fox-0"]} alt="ثعلب من أصدقاء الغابة" /> : null}
            </div>
            <h1>مرحبًا بك في ركن الصغار</h1>
            <p>
              اصنع حكاية كرتونية ثلاثية الأبعاد مع أصدقاء الغابة. المس صديقًا، أضف حركة أو كلامًا، ثم شاهدها وصدّرها فيديو.
            </p>
            <div className="welcome-actions">
              <button className="primary" onClick={() => { store.dismissWelcome(); openWatch(); }}>
                <Play size={18} /> شاهد حكاية جاهزة
              </button>
              <button className="secondary" onClick={() => { store.dismissWelcome(); store.newStory("starter"); setSheet("lab"); }}>
                <Wand2 size={18} /> ابدأ من الصفر
              </button>
            </div>
          </div>
        </div>
      ) : null}
      {lilToast ? <div className="toast">{lilToast.text}</div> : null}
      {!ready ? <Loading ratio={loadRatio} name={loadName} /> : null}
    </div>
  );
}

/* -------------------------------- الشاشات -------------------------------- */

function Loading({ ratio, name }: { ratio: number; name: string }) {
  return (
    <div className="loading">
      <div className="loading-card">
        <div className="loading-sun" />
        <h1>نفتح صندوق الحكايات</h1>
        <p>{ratio > 0 ? `نجهّز الأصدقاء والأشجار… ${Math.round(ratio * 100)}٪` : "لحظة واحدة"}</p>
        <div className="progress">
          <div style={{ width: `${Math.max(6, ratio * 100)}%` }} />
        </div>
        <p style={{ marginTop: 8, minHeight: 18, direction: "ltr" }}>{name && !name.includes(" ") ? `${name}.glb` : name}</p>
      </div>
    </div>
  );
}

function ActionsSheet({ onPick, onClose }: { onPick: (kind: ActionKind) => void; onClose: () => void }) {
  return (
    <>
      <button className="icon-btn small sheet-close" onClick={onClose} aria-label="إغلاق">
        <X size={16} />
      </button>
      <h2>ماذا يفعل صديقك؟</h2>
      <p className="sub">كل حركة تصبح لقطة على الخط الزمني، ويمكنك تعديلها أو حذفها بعدها.</p>
      <div className="sheet-grid">
        {(Object.keys(ACTION_INFO) as ActionKind[]).map((kind) => {
          const Icon = ACTION_ICON[kind];
          return (
            <button key={kind} className="sheet-tile" aria-label={ACTION_INFO[kind].name} onClick={() => onPick(kind)}>
              <Icon size={26} />
              {ACTION_INFO[kind].name}
              <span style={{ fontSize: 10, color: "var(--ink-soft)", fontWeight: 600 }}>{ACTION_INFO[kind].hint}</span>
            </button>
          );
        })}
      </div>
    </>
  );
}

function TalkSheet({
  initialText,
  initialEmote,
  editing,
  onSubmit,
  onClose,
}: {
  initialText: string;
  initialEmote: EmoteId;
  editing: boolean;
  onSubmit: (text: string, emote: EmoteId | undefined) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState(initialText);
  const [emote, setEmote] = useState<EmoteId | undefined>(initialEmote);
  return (
    <>
      <button className="icon-btn small sheet-close" onClick={onClose} aria-label="إغلاق">
        <X size={16} />
      </button>
      <h2>{editing ? "عدّل الكلام" : "ماذا يقول صديقك؟"}</h2>
      <p className="sub">اكتب جملة قصيرة، أو اختر واحدة جاهزة. الفقاعة تظهر في الفيديو أيضًا.</p>
      <textarea className="field" value={text} maxLength={140} onChange={(e) => setText(e.target.value)} placeholder="اكتب هنا…" autoFocus />
      <div className="chip-row" style={{ marginTop: 6 }}>
        {TALK_SUGGESTIONS.map((s) => (
          <button key={s} className="chip soft" onClick={() => setText(s)}>
            {s}
          </button>
        ))}
      </div>
      <div className="section-label"><span>مشاعر مع الكلام</span></div>
      <div className="chip-row">
        {(Object.keys(EMOTES) as EmoteId[]).map((id) => {
          const Icon = EMOTE_ICON[id];
          return (
            <button key={id} className={`chip ${emote === id ? "selected" : ""}`} onClick={() => setEmote(emote === id ? undefined : id)}>
              <Icon size={14} style={{ verticalAlign: "-3px", marginLeft: 4 }} />
              {EMOTES[id]}
            </button>
          );
        })}
      </div>
      <div className="row">
        <button className="primary" disabled={!text.trim()} onClick={() => onSubmit(text.trim(), emote)}>
          <Check size={18} /> {editing ? "حفظ الكلام" : "أضف الكلام"}
        </button>
        <button className="secondary" onClick={onClose}>إلغاء</button>
        <span className="spacer" />
        <span className="small-note">{text.trim().length}/١٤٠</span>
      </div>
    </>
  );
}

function SceneSheet({
  project,
  onScene,
  onMood,
  onCamera,
  onMusic,
  onClose,
}: {
  project: { scene: SceneId; mood: Mood; camera: CameraId; music: MusicId };
  onScene: (s: SceneId) => void;
  onMood: (m: Mood) => void;
  onCamera: (c: CameraId) => void;
  onMusic: (m: MusicId) => void;
  onClose: () => void;
}) {
  return (
    <>
      <button className="icon-btn small sheet-close" onClick={onClose} aria-label="إغلاق">
        <X size={16} />
      </button>
      <h2>المكان والجو</h2>
      <p className="sub">غيّر المسرح والوقت والكاميرا والموسيقى، وستبقى كل لقطاتك كما هي.</p>
      <div className="scene-cards">
        {(Object.keys(SCENES) as SceneId[]).map((id) => (
          <button key={id} className={`scene-card ${project.scene === id ? "selected" : ""}`} onClick={() => onScene(id)}>
            <div className={`scene-thumb ${id}`} />
            {SCENES[id].name}
          </button>
        ))}
      </div>
      <div className="section-label"><span>وقت اليوم</span></div>
      <div className="chip-row">
        {(Object.keys(MOODS) as Mood[]).map((id) => (
          <button key={id} className={`chip ${project.mood === id ? "selected" : ""}`} aria-label={MOODS[id].name} onClick={() => onMood(id)}>
            {MOODS[id].name}
          </button>
        ))}
      </div>
      <div className="section-label"><span>زاوية الكاميرا</span></div>
      <div className="chip-row">
        {(Object.keys(CAMERAS) as CameraId[]).map((id) => (
          <button key={id} className={`chip ${project.camera === id ? "selected" : ""}`} onClick={() => onCamera(id)}>
            <Camera size={13} style={{ verticalAlign: "-3px", marginLeft: 4 }} />
            {CAMERAS[id].name}
          </button>
        ))}
      </div>
      <div className="section-label"><span>الموسيقى</span></div>
      <div className="chip-row">
        {(Object.keys(MUSIC) as MusicId[]).map((id) => (
          <button key={id} className={`chip ${project.music === id ? "selected" : ""}`} onClick={() => onMusic(id)}>
            <Music4 size={13} style={{ verticalAlign: "-3px", marginLeft: 4 }} />
            {MUSIC[id].name}
          </button>
        ))}
      </div>
      <p className="small-note">الموسيقى والأجواء تُؤلَّف داخل الاستوديو، والمؤثرات من حزم Kenney المجانية. لا شيء يحتاج إنترنت.</p>
    </>
  );
}

function LabSheet({
  project,
  selectedActorId,
  portraits,
  onClose,
}: {
  project: { actors: { id: string; name: string; species: Species; palette: number; scale: number }[] };
  selectedActorId: string | null;
  portraits: Record<string, string>;
  onClose: () => void;
}) {
  const actor = project.actors.find((a) => a.id === selectedActorId) ?? project.actors[0];
  const info = actor ? SPECIES[actor.species] : null;
  return (
    <>
      <button className="icon-btn small sheet-close" onClick={onClose} aria-label="إغلاق">
        <X size={16} />
      </button>
      <h2>غرفة الأصدقاء</h2>
      <p className="sub">اختر نوع الصديق، لوّن فروه، وسمّه. كل ما في المكتبة مجاني برخص واضحة.</p>

      <div className="section-label"><span>أصدقاء الحكاية</span><span>{arabicNum(project.actors.length)} / ٤</span></div>
      <div className="actors" style={{ paddingBottom: 2 }}>
        {project.actors.map((a) => (
          <button key={a.id} className={`actor-chip ${a.id === actor?.id ? "selected" : ""}`} onClick={() => store.selectActor(a.id)}>
            {portraits[`${a.species}-${a.palette}`] ?? portraits[`${a.species}-0`] ? (
              <img src={portraits[`${a.species}-${a.palette}`] ?? portraits[`${a.species}-0`]} alt="" />
            ) : null}
            <span className="name">{a.name}</span>
          </button>
        ))}
      </div>

      {actor ? (
        <>
          <div className="section-label" style={{ marginTop: 8 }}><span>الاسم</span></div>
          <input
            className="field"
            value={actor.name}
            maxLength={18}
            onChange={(e) => store.edit((d) => { const a = d.actors.find((x) => x.id === actor.id); if (a) a.name = e.target.value; }, { history: false })}
          />

          <div className="section-label" style={{ marginTop: 10 }}><span>لون الفرو</span></div>
          <div className="swatches">
            {info?.palettes.map((p, i) => (
              <button
                key={p.name}
                className={`swatch ${actor.palette === i ? "selected" : ""}`}
                style={{ background: `#${p.fur.toString(16).padStart(6, "0")}` }}
                aria-label={p.name}
                onClick={() => store.updateActor(actor.id, { palette: i })}
              />
            ))}
          </div>

          <div className="section-label" style={{ marginTop: 10 }}><span>الحجم</span></div>
          <div className="range-row">
            <span>صغير</span>
            <input
              type="range"
              min={0.7}
              max={1.4}
              step={0.05}
              value={actor.scale}
              onChange={(e) => store.updateActor(actor.id, { scale: Number(e.target.value) })}
            />
            <span>كبير</span>
          </div>

          <div className="row" style={{ marginTop: 12 }}>
            <button className="danger-btn" onClick={() => store.removeActor(actor.id)} disabled={project.actors.length <= 1}>
              <Trash2 size={16} /> أخرج من الحكاية
            </button>
            <span className="spacer" />
            <span className="small-note">يمكنك التراجع من السهم أعلى الشاشة.</span>
          </div>
        </>
      ) : null}

      <div className="section-label" style={{ marginTop: 12 }}><span>أضف صديقًا جديدًا</span></div>
      <div className="sheet-grid">
        {(SPECIES_LIST as Species[]).map((species) => (
          <button
            key={species}
            className="sheet-tile"
            aria-label={SPECIES_EMOJI_NAME[species]}
            onClick={() => {
              const added = store.addActor(species);
              if (added) onClose();
            }}
          >
            {portraits[`${species}-0`] ? <img src={portraits[`${species}-0`]} alt="" /> : null}
            {SPECIES_EMOJI_NAME[species]}
          </button>
        ))}
      </div>
      <p className="small-note" style={{ marginTop: 8 }}>
        الأصدقاء من حزم Quaternius المجانية (CC0)، والحركات مدمجة معهم. لا توجد أسلحة أو مشاهد مرعبة.
      </p>
    </>
  );
}

function MenuSheet({
  snap,
  onClose,
  onWatch,
  onScene,
  onExport,
  onSave,
  onImport,
  onCredits,
  onSettings,
  onDemo,
  onNew,
}: {
  snap: AppSnapshot;
  onClose: () => void;
  onWatch: () => void;
  onScene: () => void;
  onExport: () => void;
  onSave: () => void;
  onImport: () => void;
  onCredits: () => void;
  onSettings: () => void;
  onDemo: () => void;
  onNew: () => void;
}) {
  const saved = snap.savedAt ? new Date(snap.savedAt).toLocaleTimeString("ar", { hour: "2-digit", minute: "2-digit" }) : "—";
  return (
    <>
      <button className="icon-btn small sheet-close" onClick={onClose} aria-label="إغلاق">
        <X size={16} />
      </button>
      <h2>صندوق الحكايات</h2>
      <p className="sub">كل شيء محفوظ على جهازك تلقائيًا. لا حساب ولا إنترنت مطلوب.</p>
      <div className="sheet-grid">
        <button className="sheet-tile" onClick={onWatch}>
          <Play size={24} /> شاهد الحكاية
        </button>
        <button className="sheet-tile" onClick={onScene}>
          <Clapperboard size={24} /> المكان والجو
        </button>
        <button className="sheet-tile" onClick={onExport}>
          <Download size={24} /> صدّر فيديو
        </button>
        <button className="sheet-tile" onClick={onSave}>
          <Save size={24} /> احفظ ملف الحكاية
        </button>
        <button className="sheet-tile" onClick={onImport}>
          <FolderOpen size={24} /> افتح حكاية
        </button>
        <button className="sheet-tile" onClick={onDemo}>
          <Sparkles size={24} /> حكاية جاهزة
        </button>
        <button className="sheet-tile" onClick={onNew}>
          <Plus size={24} /> حكاية جديدة
        </button>
        <button className="sheet-tile" onClick={onSettings}>
          <Settings2 size={24} /> الإعدادات
        </button>
        <button className="sheet-tile" onClick={onCredits}>
          <BookOpen size={24} /> الحقوق
        </button>
      </div>
      <p className="small-note" style={{ marginTop: 10 }}>
        <Save size={12} style={{ verticalAlign: "-2px" }} /> حُفظ آخر مرة {saved} · الإصدار ١٫٠ · صُنع ليعمل على الهاتف بلا إنترنت
      </p>
    </>
  );
}

function exportFormatLabel(formats: { avc: string | null; vp9: string | null; aac: boolean; opus: boolean } | null) {
  if (!formats) return "…نفحص الجهاز";
  if (formats.avc && formats.aac) return "MP4 / H.264 · صوت AAC";
  if (formats.vp9 && formats.opus) return "WebM / VP9 · صوت Opus";
  if (formats.avc) return "MP4 / H.264 · بلا صوت";
  return "غير مدعوم";
}

function ExportSheet({
  quality,
  setQuality,
  formats,
  state,
  onStart,
  onCancel,
  onClose,
  onShare,
  onRetry,
  projectTitle,
}: {
  quality: "720" | "1080";
  setQuality: (q: "720" | "1080") => void;
  formats: { avc: string | null; vp9: string | null; aac: boolean; opus: boolean } | null;
  state:
    | null
    | { phase: "running"; ratio: number; phaseName: string }
    | { phase: "done"; text: string; path?: string; mime: string; ext: string }
    | { phase: "error"; text: string };
  onStart: () => void;
  onCancel: () => void;
  onClose: () => void;
  onShare: () => void;
  onRetry: () => void;
  projectTitle: string;
}) {
  const running = state?.phase === "running";
  return (
    <>
      <button className="icon-btn small sheet-close" onClick={onClose} aria-label="إغلاق" disabled={running}>
        <X size={16} />
      </button>
      <h2>صدّر الحكاية فيديو</h2>
      <p className="sub">«{projectTitle}» — يُرسم كل إطار على حدة، فتخرج الصورة كما تراها بالضبط.</p>
      {!state || state.phase === "error" ? (
        <>
          <div className="chip-row">
            {QUALITIES.map((q) => (
              <button key={q.id} className={`chip ${quality === q.id ? "selected" : ""}`} onClick={() => setQuality(q.id)}>
                {q.name} · {q.note}
              </button>
            ))}
          </div>
          <div className="export-box">
            <div className="row" style={{ justifyContent: "space-between" }}>
              <span className="small-note">
                <strong>الصيغة:</strong>{" "}
                {exportFormatLabel(formats)}
              </span>
              <span className="small-note">30 إطارًا/ث</span>
            </div>
            {state?.phase === "error" ? <p className="small-note" style={{ color: "#a33122" }}>{state.text}</p> : null}
            <div className="row" style={{ marginTop: 8 }}>
              <button className="primary" onClick={state?.phase === "error" ? onRetry : onStart} disabled={formats === null || !exportFormatLabel(formats).startsWith("MP4") && !exportFormatLabel(formats).startsWith("WebM")}>
                <Download size={18} /> ابدأ التصدير
              </button>
              <button className="secondary" onClick={onClose}>ليس الآن</button>
            </div>
          </div>
          <p className="small-note" style={{ marginTop: 8 }}>
            على أندرويد يُحفظ الملف في مجلد التنزيلات. على الحاسوب يبدأ التنزيل. قد يستغرق الفيلم القصير دقيقة على الهاتف.
          </p>
        </>
      ) : null}
      {running ? (
        <div className="export-box">
          <p className="small-note">{state.phaseName}…</p>
          <div className="progress" style={{ margin: "8px 0" }}>
            <div style={{ width: `${Math.round(state.ratio * 100)}%` }} />
          </div>
          <div className="row" style={{ justifyContent: "space-between" }}>
            <span className="time">{Math.round(state.ratio * 100)}%</span>
            <button className="danger-btn" onClick={onCancel}>إلغاء</button>
          </div>
        </div>
      ) : null}
      {state?.phase === "done" ? (
        <>
          <div className="export-result">
            <Check size={18} style={{ verticalAlign: "-4px" }} /> {state.text}
            {state.path ? <div className="small-note" style={{ direction: "ltr", textAlign: "left", marginTop: 4 }}>{state.path}</div> : null}
          </div>
          <div className="row" style={{ marginTop: 10 }}>
            <button className="primary" onClick={onShare}>
              <Share2 size={18} /> {state.path && isAndroid ? "شارك الفيديو" : "احفظ نسخة أخرى"}
            </button>
            <button className="secondary" onClick={onClose}>تم</button>
            <button className="secondary" onClick={onRetry}>
              <RefreshCw size={16} /> تصدير آخر
            </button>
          </div>
          <p className="small-note" style={{ marginTop: 8 }}>
            الملف MP4 يعمل في تطبيقات الصور والرسائل. إن كان جهازك لا يدعم H.264 فسيخرج WebM ويعمل في المتصفح.
          </p>
        </>
      ) : null}
    </>
  );
}

function SettingsSheet({
  prefs,
  onChange,
  onClose,
}: {
  prefs: { muted: boolean; music: number; sfx: number };
  onChange: (p: Partial<{ muted: boolean; music: number; sfx: number }>) => void;
  onClose: () => void;
}) {
  return (
    <>
      <button className="icon-btn small sheet-close" onClick={onClose} aria-label="إغلاق">
        <X size={16} />
      </button>
      <h2>الإعدادات</h2>
      <p className="sub">صوت الحكاية على هذا الجهاز فقط، ولا يغيّر الفيديو المصدَّر.</p>
      <div className="chip-row">
        <button className={`chip ${prefs.muted ? "selected" : ""}`} onClick={() => onChange({ muted: !prefs.muted })}>
          {prefs.muted ? <VolumeX size={14} /> : <Volume2 size={14} />} {prefs.muted ? "الصوت مكتوم" : "الصوت يعمل"}
        </button>
      </div>
      <div className="range-row" style={{ marginTop: 10 }}>
        <span>الموسيقى</span>
        <input type="range" min={0} max={1} step={0.05} value={prefs.music} onChange={(e) => onChange({ music: Number(e.target.value) })} />
        <span>{Math.round(prefs.music * 100)}٪</span>
      </div>
      <div className="range-row" style={{ marginTop: 8 }}>
        <span>المؤثرات</span>
        <input type="range" min={0} max={1} step={0.05} value={prefs.sfx} onChange={(e) => onChange({ sfx: Number(e.target.value) })} />
        <span>{Math.round(prefs.sfx * 100)}٪</span>
      </div>
      <div className="row" style={{ marginTop: 14 }}>
        <button className="secondary" onClick={() => { store.flushSave(); store.toast("حُفظت الحكاية الآن"); onClose(); }}>
          <Save size={16} /> احفظ الآن
        </button>
        <button className="danger-btn" onClick={() => { localStorage.clear(); location.reload(); }}>
          <Trash2 size={16} /> امسح كل شيء
        </button>
      </div>
      <p className="small-note" style={{ marginTop: 10 }}>
        «امسح كل شيء» يحذف الحكاية المحفوظة والإعدادات من هذا الجهاز فقط.
      </p>
    </>
  );
}

function CreditsSheet({ onClose }: { onClose: () => void }) {
  const models = CATALOG.items.filter((i) => i.kind === "model").length;
  const sounds = CATALOG.items.filter((i) => i.kind === "sound").length;
  return (
    <>
      <button className="icon-btn small sheet-close" onClick={onClose} aria-label="إغلاق">
        <X size={16} />
      </button>
      <h2>الحقوق والرخص</h2>
      <p className="sub">كل أصل هنا مجاني برخصة واضحة، والمصادر مثبتة على إصدارات محددة.</p>
      <div className="credit-list">
        <div className="group">الموديلات ({arabicNum(models)})</div>
        <div>
          Quaternius — CC0 1.0 (حزم: الحيوانات، الطبيعة، الزرع، الديكور، الأثاث).
          <br />
          <a href="https://quaternius.com" target="_blank" rel="noreferrer">quaternius.com</a>
          {" · "}
          <a href="https://github.com/trebeljahr/quaternius-showcase" target="_blank" rel="noreferrer">فهرس المصادر</a>
        </div>
        <div className="group">الأصوات ({arabicNum(sounds)})</div>
        <div>
          Kenney — CC0 1.0 (RPG Audio، Digital Audio، Impact Sounds).
          <br />
          <a href="https://kenney.nl/assets" target="_blank" rel="noreferrer">kenney.nl</a>
        </div>
        <div className="group">الموسيقى والأجواء</div>
        <div>مؤلَّفة داخل الاستوديو بشيفرة Web Audio — لا تحتوي مادة محمية.</div>
        <div className="group">البرمجيات</div>
        <div>three.js (MIT)، React (MIT)، mp4-muxer و webm-muxer (MIT)، خط Baloo Bhaijaan 2 (OFL).</div>
      </div>
      <p className="small-note" style={{ marginTop: 10 }}>
        عند نشر فيلمك، هذا النص يكفي للوفاء برخصة CC0 (لا تشترط ذكرًا، لكننا نذكره تقديرًا).
      </p>
      <div className="row" style={{ marginTop: 10 }}>
        <button className="secondary" onClick={onClose}>حسنًا</button>
      </div>
    </>
  );
}

function AssetLibrary({ ready: _ready, stageRef: _stageRef }: { ready: boolean; stageRef: React.RefObject<Stage | null> }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [images, setImages] = useState<Record<string, string>>({});
  const [status, setStatus] = useState("نجهّز المكتبة…");
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const stage = new Stage(canvas, MODEL_IDS);
    let cancelled = false;
    stage
      .load()
      .then(() => {
        if (cancelled) return;
        const out: Record<string, string> = {};
        for (const item of CATALOG.items) {
          if (item.kind !== "model") continue;
          const url = stage.renderPortrait(item.id, 0, 160);
          if (url) out[item.id] = url;
        }
        setImages(out);
        setStatus("كل الأصول ظاهرة. راجع الشكل قبل النشر.");
      })
      .catch(() => setStatus("تعذّر تحميل المكتبة"));
    return () => {
      cancelled = true;
      stage.dispose();
    };
  }, []);
  return (
    <div className="sheet-page" dir="rtl">
      <div className="asset-head">
        <button className="secondary" onClick={() => { const base = location.pathname.replace(/index\.html$/, ""); location.href = `${base}#`; }}>
          <ArrowLeft size={16} /> رجوع
        </button>
        <h1>مكتبة الأصول</h1>
      </div>
      <p className="small-note">
        {Object.keys(images).length} موديل · {CATALOG.items.filter((i) => i.kind === "sound").length} صوت — من حزم CC0. {status}
      </p>
      <canvas ref={canvasRef} style={{ width: 2, height: 2, opacity: 0.01, position: "absolute" }} />
      <div className="asset-grid">
        {CATALOG.items
          .filter((i) => i.kind === "model")
          .map((item) => (
            <div className="asset-card" key={item.id}>
              {images[item.id] ? <img src={images[item.id]} alt={item.name} /> : <div style={{ height: 100 }} />}
              {item.name}
              <div style={{ fontSize: 9.5, color: "var(--ink-soft)", direction: "ltr" }}>{item.id}.glb</div>
            </div>
          ))}
      </div>
    </div>
  );
}

/* أيقونات احتياطية للاستيراد غير المستخدم. */
void ArrowRight;
void Maximize2;
void Palette;
void Star;
void Upload;
void BookOpen;
