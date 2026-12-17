"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import {
  BookOpen,
  Camera,
  CheckCircle2,
  Code2,
  Crosshair,
  Eye,
  Film,
  FolderOpen,
  Grid3x3,
  Hand,
  Layers,
  LayoutGrid,
  Loader2,
  MapPin,
  Maximize2,
  Minimize2,
  Move3d,
  PanelLeft,
  PanelRight,
  Redo2,
  Save,
  Settings,
  Undo2,
  Video,
} from "lucide-react";
import {
  ANIMATIONS,
  CAMERA_MODES,
  CHARACTERS,
  EMOTIONS,
  ENVIRONMENTS,
  MUSIC_TRACKS,
  PROPS,
  VEHICLES,
  VFX_EFFECTS,
  type AnimClipId,
  type CameraModeId,
  type CharacterAssetId,
  type EmotionId,
  type EnvironmentId,
  type MaterialPresetId,
  type MusicTrackId,
  type PropAssetId,
  type TimeOfDayId,
  type VehicleAssetId,
  type VfxEffectId,
  type WeatherId,
} from "@/motion/catalog";
import { FirebaseAuthButton, useFirebaseAuth } from "@/components/firebase-provider";
import { listFirestoreMotionProjects, saveFirestoreMotionProject } from "@/lib/firestore-store";
import { MotionEngine, type EngineSnapshot, type GizmoAxis } from "@/motion/engine";
import { presetsFor, type StudioPreset } from "@/motion/presets";
import {
  createDefaultShot,
  defaultLightsPreset,
  deriveShotsFromScenario,
  normalizeToStudioProject,
  validateMotionScenario,
  type AudioBusId,
  type AudioClipSpec,
  type CameraKeyframe,
  type CastMember,
  type LightingPresetId,
  type MotionEvent,
  type MotionScenario,
  type ProjectSettings,
  type ShotDefinition,
} from "@/motion/schema";
import {
  deleteProjectFromIndexedDb,
  listProjectsFromIndexedDb,
  saveAudioBlobToIndexedDb,
  saveAutosaveProject,
  saveProjectToIndexedDb,
  type LocalProjectRecord,
} from "@/motion/storage";
import { PRODUCTION_MODE_ORDER, STUDIOS, type StudioId } from "@/motion/studios";
import { AssetLibraryPanel } from "./AssetLibraryPanel";
import {
  ExportModal,
  ProjectsModal,
  ScriptAndGuideModal,
  SettingsModal,
  type StudioModalType,
} from "./ExportProjectModals";
import { InspectorPanel } from "./InspectorPanel";
import { LayerCompositingModal, type ShotLookBundle } from "./LayerCompositingModal";
import { MultiTrackTimeline } from "./MultiTrackTimeline";

type TouchTool = "move" | "fire" | "place" | "orbit";
type MoveSpeed = "walk" | "run" | "sneak" | "crawl";

const TOOL_HINT: Record<TouchTool, string> = {
  move: "المس الأرض لتحريك العنصر المحدد",
  fire: "المس الهدف للإطلاق نحوه",
  place: "المس الأرض لتغيير موضع البداية",
  orbit: "اسحب للتدوير · عجلة الفأرة للتقريب",
};

interface SavedCloudProject {
  id: number | string;
  title: string;
  scenario: string;
  updatedAt: string;
}

function castName(m: CastMember): string {
  if (m.label) return m.label;
  if (m.kind === "character") return CHARACTERS[m.asset as CharacterAssetId].name;
  if (m.kind === "vehicle") return VEHICLES[m.asset as VehicleAssetId].name;
  return PROPS[m.asset as PropAssetId].name;
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.replace(/[\\/:*?"<>|]/g, "-");
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 25000);
}

function deepClone<T>(val: T): T {
  return JSON.parse(JSON.stringify(val)) as T;
}

async function readAudioDuration(file: File): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const el = new Audio();
    el.preload = "metadata";
    el.onloadedmetadata = () => {
      const dur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 5;
      URL.revokeObjectURL(url);
      resolve(Number(dur.toFixed(2)));
    };
    el.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(5);
    };
    el.src = url;
  });
}

export function MotionStudio({ studioId = "cinematic" }: { studioId?: StudioId }) {
  const studio = STUDIOS[studioId];
  const presets = useMemo(() => presetsFor(studioId), [studioId]);
  const initialScenario = useMemo(() => normalizeToStudioProject(presets[0].scenario), [presets]);

  const stageRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<MotionEngine | null>(null);
  const pointerRef = useRef<{
    down: boolean;
    x: number;
    y: number;
    moved: boolean;
    gizmoAxis: GizmoAxis | null;
    preDragScenario: MotionScenario | null;
  }>({
    down: false,
    x: 0,
    y: 0,
    moved: false,
    gizmoAxis: null,
    preDragScenario: null,
  });

  const { user, authReady } = useFirebaseAuth();

  const [scenario, setScenario] = useState<MotionScenario>(initialScenario);
  const scenarioRef = useRef(scenario);
  useEffect(() => {
    scenarioRef.current = scenario;
  }, [scenario]);

  const [history, setHistory] = useState<MotionScenario[]>([]);
  const [redoStack, setRedoStack] = useState<MotionScenario[]>([]);
  const [projectId, setProjectId] = useState<number | string | null>(null);
  const [localProjectId, setLocalProjectId] = useState<string>(() => `proj_${studioId}_${Date.now().toString(36)}`);
  const [localProjects, setLocalProjects] = useState<LocalProjectRecord[]>([]);
  const [cloudProjects, setCloudProjects] = useState<SavedCloudProject[]>([]);

  const [snap, setSnap] = useState<EngineSnapshot>({
    time: 0,
    duration: initialScenario.duration,
    playing: false,
    caption: null,
    cameraMode: "establishing",
    selectedId: null,
    activeShotId: initialScenario.shots?.[0]?.id ?? null,
    recordingVideo: false,
    exportProgress: 0,
    transitionFade: 0,
  });

  const [touchTool, setTouchTool] = useState<TouchTool>("orbit");
  const [moveSpeed, setMoveSpeed] = useState<MoveSpeed>("run");
  const [muted, setMuted] = useState(false);
  const [speedRate, setSpeedRate] = useState(1);
  const [showGrid, setShowGrid] = useState(initialScenario.settings?.showGrid ?? false);
  const [showGizmos, setShowGizmos] = useState(initialScenario.settings?.showGizmos ?? true);
  const [qualityMode, setQualityMode] = useState<"preview" | "final">(initialScenario.settings?.quality ?? "preview");
  const [cinemaMode, setCinemaMode] = useState(false);
  const [leftOpen, setLeftOpen] = useState(false);
  const [rightOpen, setRightOpen] = useState(false);

  const [modal, setModal] = useState<StudioModalType>("none");
  const [layerStudioOpen, setLayerStudioOpen] = useState(false);
  const [focusedShotId, setFocusedShotId] = useState<string | null>(initialScenario.shots?.[0]?.id ?? null);
  const [copiedLook, setCopiedLook] = useState<ShotLookBundle | null>(null);

  const [busState, setBusState] = useState<Record<AudioBusId, { volume: number; muted: boolean; solo: boolean }>>({
    music: { volume: 0.85, muted: false, solo: false },
    sfx: { volume: 1.0, muted: false, solo: false },
    ambience: { volume: 0.75, muted: false, solo: false },
    voiceover: { volume: 1.0, muted: false, solo: false },
  });

  const [scriptText, setScriptText] = useState(() => JSON.stringify(initialScenario, null, 2));
  const [scriptError, setScriptError] = useState("");
  const [toast, setToast] = useState("");
  const [autosaveLabel, setAutosaveLabel] = useState("جاهز");
  const [saving, setSaving] = useState(false);
  const [webglError, setWebglError] = useState("");

  const notify = useCallback((msg: string) => setToast(msg), []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(""), 3200);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Mount Three.js MotionEngine once
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    let engine: MotionEngine;
    try {
      engine = new MotionEngine(el, setSnap);
    } catch {
      queueMicrotask(() => {
        setWebglError("تعذّر تشغيل محرك الرسوم ثلاثية الأبعاد (WebGL) على هذا المتصفح. جرّب Chrome محدّثًا.");
      });
      return;
    }
    engineRef.current = engine;
    engine.setViewportOptions({
      showGrid: initialScenario.settings?.showGrid ?? false,
      showGizmos: initialScenario.settings?.showGizmos ?? true,
    });
    engine.loadScenario(initialScenario, true);
    const handleUnlock = () => {
      engine.unlockAudio();
    };
    window.addEventListener("pointerdown", handleUnlock, { capture: true, once: true, passive: true });
    window.addEventListener("keydown", handleUnlock, { capture: true, once: true, passive: true });
    return () => {
      window.removeEventListener("pointerdown", handleUnlock, { capture: true });
      window.removeEventListener("keydown", handleUnlock, { capture: true });
      engine.dispose();
      engineRef.current = null;
    };
    // Initialized once per mounted studio
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Load local + cloud saved projects
  const refreshProjects = useCallback(async () => {
    const localRows = await listProjectsFromIndexedDb();
    setLocalProjects(localRows);
    try {
      if (authReady && user) {
        const cloud = await listFirestoreMotionProjects(user.uid);
        setCloudProjects(cloud);
      } else {
        const res = await fetch("/api/motion-projects", { cache: "no-store" });
        if (res.ok) {
          const data = (await res.json()) as { projects: SavedCloudProject[] };
          setCloudProjects(data.projects ?? []);
        }
      }
    } catch {
      // Offline mode keeps IndexedDB projects
    }
  }, [authReady, user]);

  useEffect(() => {
    if (!authReady) return;
    let cancelled = false;
    void (async () => {
      const localRows = await listProjectsFromIndexedDb();
      if (!cancelled) setLocalProjects(localRows);
      try {
        if (user) {
          const cloud = await listFirestoreMotionProjects(user.uid);
          if (!cancelled) setCloudProjects(cloud);
        } else {
          const res = await fetch("/api/motion-projects", { cache: "no-store" });
          if (res.ok) {
            const data = (await res.json()) as { projects: SavedCloudProject[] };
            if (!cancelled) setCloudProjects(data.projects ?? []);
          }
        }
      } catch {
        // Offline
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  // Debounced IndexedDB autosave
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void saveAutosaveProject(scenario).then(() => {
        setAutosaveLabel("حُفظ تلقائيًا");
      });
    }, 1100);
    return () => window.clearTimeout(timer);
  }, [scenario]);

  const commitScenario = useCallback(
    (next: MotionScenario, mode: "full" | "cast" | "meta" = "full", autoPlay = false) => {
      const normalized = normalizeToStudioProject(next);
      const prevScenario = scenarioRef.current;
      setHistory((h) => [...h.slice(-29), prevScenario]);
      setRedoStack([]);
      scenarioRef.current = normalized;
      setScenario(normalized);
      setScriptText(JSON.stringify(normalized, null, 2));
      setScriptError("");
      setAutosaveLabel("تغييرات غير محفوظة…");
      const engine = engineRef.current;
      if (!engine) return;
      if (mode === "cast") engine.syncCastLive(normalized.cast);
      else if (mode === "meta") engine.syncScenarioMeta(normalized);
      else engine.loadScenario(normalized, autoPlay);
    },
    [],
  );

  const undo = useCallback(() => {
    const prev = history.at(-1);
    if (!prev) return;
    const currentScenario = scenarioRef.current;
    setHistory((h) => h.slice(0, -1));
    setRedoStack((r) => [...r.slice(-29), currentScenario]);
    scenarioRef.current = prev;
    setScenario(prev);
    setScriptText(JSON.stringify(prev, null, 2));
    engineRef.current?.loadScenario(prev, false);
    notify("تم التراجع عن الخطوة.");
  }, [history, notify]);

  const redo = useCallback(() => {
    const next = redoStack.at(-1);
    if (!next) return;
    const currentScenario = scenarioRef.current;
    setRedoStack((r) => r.slice(0, -1));
    setHistory((h) => [...h.slice(-29), currentScenario]);
    scenarioRef.current = next;
    setScenario(next);
    setScriptText(JSON.stringify(next, null, 2));
    engineRef.current?.loadScenario(next, false);
    notify("تمت الإعادة.");
  }, [redoStack, notify]);

  const shots = useMemo(() => deriveShotsFromScenario(scenario), [scenario]);
  const activeShot = useMemo(() => {
    const targetId = snap.playing ? snap.activeShotId : focusedShotId ?? snap.activeShotId;
    return shots.find((s) => s.id === targetId) ?? shots[0];
  }, [shots, snap.playing, snap.activeShotId, focusedShotId]);

  const selectedCast = useMemo(
    () => scenario.cast.find((c) => c.id === snap.selectedId) ?? null,
    [scenario.cast, snap.selectedId],
  );
  const selectedVehicle = selectedCast?.kind === "vehicle" ? VEHICLES[selectedCast.asset as VehicleAssetId] : null;

  const appendEvent = useCallback(
    (ev: MotionEvent, previewNow = true) => {
      const stamped: MotionEvent = {
        ...ev,
        id: `ev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
        t: Number(Math.min(scenarioRef.current.duration - 0.1, Math.max(0, ev.t)).toFixed(2)),
      };
      if (previewNow) engineRef.current?.previewLiveEvent(stamped);
      const next: MotionScenario = {
        ...scenarioRef.current,
        events: [...scenarioRef.current.events, stamped].sort((a, b) => a.t - b.t),
      };
      commitScenario(next, "meta");
    },
    [commitScenario],
  );

  /* ───── Shot Independence & Editing ───── */

  const lastShotUndoRef = useRef(0);

  const handleUpdateShot = useCallback(
    (updatedShot: ShotDefinition) => {
      const prevScenario = scenarioRef.current;
      const nextShots = shots.map((s) => (s.id === updatedShot.id ? updatedShot : s));
      const nextScenario: MotionScenario = { ...prevScenario, shots: nextShots };
      const now = Date.now();
      if (now - lastShotUndoRef.current > 500) {
        setHistory((h) => [...h.slice(-29), prevScenario]);
        setRedoStack([]);
      }
      lastShotUndoRef.current = now;
      scenarioRef.current = nextScenario;
      setScenario(nextScenario);
      setScriptText(JSON.stringify(nextScenario, null, 2));
      setFocusedShotId(updatedShot.id);
      engineRef.current?.syncScenarioMeta(nextScenario);
      engineRef.current?.syncShotsLive(nextShots, updatedShot.id);
    },
    [shots],
  );

  const handleSelectShot = useCallback((sh: ShotDefinition) => {
    setFocusedShotId(sh.id);
    engineRef.current?.seek(Math.min(scenarioRef.current.duration - 0.05, sh.start + 0.05));
    engineRef.current?.syncShotsLive(deriveShotsFromScenario(scenarioRef.current), sh.id);
  }, []);

  const handleAddShot = useCallback(() => {
    const t = Number(Math.min(scenario.duration - 1.5, Math.max(0.2, snap.time)).toFixed(2));
    const sorted = [...shots].sort((a, b) => a.start - b.start);
    const parentIdx = sorted.findIndex((s) => t >= s.start && t < s.start + s.duration);
    const idx = parentIdx >= 0 ? parentIdx : sorted.length - 1;
    const parent = sorted[idx];
    if (!parent || t <= parent.start + 0.5) {
      const newShot = createDefaultShot(sorted.length, parent ? parent.start + parent.duration : 0, 3, "establishing", scenario.cast[0]?.id);
      const nextShots = [...sorted, newShot];
      commitScenario({ ...scenario, duration: Math.max(scenario.duration, newShot.start + newShot.duration), shots: nextShots }, "meta");
      setFocusedShotId(newShot.id);
      engineRef.current?.syncShotsLive(nextShots, newShot.id);
      notify(`أُضيفت لقطة جديدة: ${newShot.title}`);
      return;
    }
    const oldEnd = parent.start + parent.duration;
    const firstPart: ShotDefinition = { ...deepClone(parent), duration: Number((t - parent.start).toFixed(2)) };
    const secondPart: ShotDefinition = {
      ...deepClone(parent),
      id: `shot_${Date.now().toString(36)}`,
      title: `اللقطة ${sorted.length + 1}`,
      start: t,
      duration: Number(Math.max(1.2, oldEnd - t).toFixed(2)),
    };
    const nextShots = [...sorted.slice(0, idx), firstPart, secondPart, ...sorted.slice(idx + 1)];
    commitScenario({ ...scenario, shots: nextShots }, "meta");
    setFocusedShotId(secondPart.id);
    engineRef.current?.syncShotsLive(nextShots, secondPart.id);
    notify(`قُسّمت اللقطة وأُنشئت «${secondPart.title}» مستقلة عند ${t.toFixed(1)}ث.`);
  }, [commitScenario, notify, scenario, shots, snap.time]);

  /* ───── Stage Pointer / Gizmo / Orbit Interaction ───── */

  const onStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const engine = engineRef.current;
    const axis = engine ? engine.pickGizmoAt(e.clientX, e.clientY) : null;
    if (axis && selectedCast && !selectedCast.locked) {
      pointerRef.current = {
        down: true,
        x: e.clientX,
        y: e.clientY,
        moved: true,
        gizmoAxis: axis,
        preDragScenario: deepClone(scenario),
      };
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    pointerRef.current = {
      down: true,
      x: e.clientX,
      y: e.clientY,
      moved: false,
      gizmoAxis: null,
      preDragScenario: null,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const ptr = pointerRef.current;
    const engine = engineRef.current;
    if (!ptr.down || !engine) return;

    if (ptr.gizmoAxis && selectedCast) {
      const updated = engine.dragGizmoTo(e.clientX, e.clientY, ptr.gizmoAxis);
      if (updated) {
        const nextCast = scenarioRef.current.cast.map((m) =>
          m.id === selectedCast.id
            ? {
                ...m,
                x: updated.x,
                y: updated.y,
                z: updated.z,
                ...(updated.facing !== undefined ? { facing: updated.facing } : {}),
              }
            : m,
        );
        const nextSc = { ...scenarioRef.current, cast: nextCast };
        scenarioRef.current = nextSc;
        setScenario(nextSc);
        engine.syncCastLive(nextCast);
      }
      return;
    }

    const dx = e.clientX - ptr.x;
    const dy = e.clientY - ptr.y;
    if (Math.hypot(dx, dy) > 5) ptr.moved = true;
    if (ptr.moved) {
      engine.orbitDrag(dx, dy);
      ptr.x = e.clientX;
      ptr.y = e.clientY;
    }
  };

  const onStagePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const ptr = pointerRef.current;
    if (!ptr.down) return;
    ptr.down = false;

    if (ptr.gizmoAxis && ptr.preDragScenario) {
      const preDrag = ptr.preDragScenario;
      setHistory((h) => [...h.slice(-29), preDrag]);
      setRedoStack([]);
      setScriptText(JSON.stringify(scenarioRef.current, null, 2));
      ptr.gizmoAxis = null;
      ptr.preDragScenario = null;
      return;
    }

    const engine = engineRef.current;
    if (ptr.moved || !engine) return;

    const hit = engine.pickAt(e.clientX, e.clientY);
    if (hit.castId) {
      engine.selectCast(hit.castId);
      setRightOpen(true);
      return;
    }
    if (!hit.groundPoint || !selectedCast) return;
    const { x, z } = hit.groundPoint;
    const t = snap.time;
    const label = castName(selectedCast);

    if (touchTool === "place") {
      commitScenario(
        { ...scenario, cast: scenario.cast.map((c) => (c.id === selectedCast.id ? { ...c, x, z } : c)) },
        "cast",
      );
      notify(`موضع «${label}» أصبح (${x}، ${z}).`);
    } else if (touchTool === "fire" && selectedCast.kind !== "prop") {
      if (selectedVehicle && !selectedVehicle.armed) {
        notify(`«${label}» غير مسلحة.`);
        return;
      }
      const weapon = selectedVehicle ? selectedVehicle.defaultWeapon : "rifle";
      appendEvent({ t, type: "fire", actor: selectedCast.id, weapon, targetX: x, targetZ: z, dur: weapon === "rifle" ? 0.9 : 1.25 });
      notify(`إطلاق نحو (${x}، ${z}) عند ${t.toFixed(1)}ث.`);
    } else if (touchTool === "move" && selectedCast.kind === "character") {
      const dur = { walk: 3, run: 2, sneak: 3.4, crawl: 4.2 }[moveSpeed];
      appendEvent({ t, type: "move", actor: selectedCast.id, toX: x, toZ: z, speed: moveSpeed, dur });
      notify(`تحريك «${label}» عند ${t.toFixed(1)}ث.`);
    } else if (touchTool === "move" && selectedCast.kind === "vehicle") {
      appendEvent({ t, type: "vehicle_move", actor: selectedCast.id, toX: x, toZ: z, dur: 3 });
      notify(`تحرك «${label}» عند ${t.toFixed(1)}ث.`);
    }
  };

  /* ───── Asset & Member Actions ───── */

  const spawnAsset = (kind: CastMember["kind"], asset: CastMember["asset"], name: string) => {
    if (scenario.cast.length >= 32) {
      notify("الحد الأقصى 32 عنصرًا في المشهد.");
      return;
    }
    let n = scenario.cast.filter((c) => c.asset === asset).length + 1;
    while (scenario.cast.some((c) => c.id === `${asset}_${n}`)) n++;
    const angle = scenario.cast.length * 1.1;
    const radius = kind === "vehicle" ? 5.5 : kind === "prop" ? 4 : 2.6;
    const member: CastMember = {
      id: `${asset}_${n}`,
      asset,
      kind,
      label: n > 1 ? `${name} ${n}` : name,
      x: Number((Math.cos(angle) * radius).toFixed(1)),
      z: Number((Math.sin(angle) * radius).toFixed(1)),
      facing: 0,
      ...(kind === "vehicle" && VEHICLES[asset as VehicleAssetId].flying ? { y: 5.2 } : {}),
      ...(kind === "character" ? { emotion: CHARACTERS[asset as CharacterAssetId].defaultEmotion } : {}),
    };
    commitScenario({ ...scenario, cast: [...scenario.cast, member] }, "full");
    engineRef.current?.selectCast(member.id);
    setLeftOpen(false);
    setRightOpen(true);
    notify(`أُضيف «${member.label}» إلى المسرح.`);
  };

  const updateMember = (id: string, patch: Partial<CastMember>) => {
    const nextCast = scenario.cast.map((c) => (c.id === id ? { ...c, ...patch } : c));
    commitScenario({ ...scenario, cast: nextCast }, "cast");
  };

  const duplicateMember = (id: string) => {
    const src = scenario.cast.find((c) => c.id === id);
    if (!src || scenario.cast.length >= 32) return;
    const newId = `${src.asset}_${Date.now().toString(36).slice(-4)}`;
    const clone: CastMember = {
      ...deepClone(src),
      id: newId,
      label: `${castName(src)} (نسخة)`,
      x: Number((src.x + 1.5).toFixed(1)),
      z: Number((src.z + 1.5).toFixed(1)),
    };
    commitScenario({ ...scenario, cast: [...scenario.cast, clone] }, "full");
    engineRef.current?.selectCast(newId);
    notify(`نُسخ «${castName(src)}».`);
  };

  const deleteMember = (id: string) => {
    const events = scenario.events
      .filter((ev) => !("actor" in ev && ev.actor === id) && !(ev.type === "camera" && ev.target === id))
      .map((ev) => (ev.type === "action" && ev.lookAt === id ? { ...ev, lookAt: undefined } : ev));
    commitScenario({ ...scenario, cast: scenario.cast.filter((c) => c.id !== id), events }, "full");
    engineRef.current?.selectCast(null);
    notify("حُذف العنصر وأحداثه.");
  };

  const triggerAnim = (anim: AnimClipId) => {
    if (!selectedCast) return;
    const dur = anim === "fall" ? 3.5 : anim === "sit" || anim === "kneel" || anim === "crouch" ? 4 : 2.0;
    appendEvent({ t: snap.time, type: "action", actor: selectedCast.id, anim, dur });
    notify(`${ANIMATIONS[anim].name} عند ${snap.time.toFixed(1)}ث.`);
  };

  const triggerEmotion = (emotion: EmotionId) => {
    if (!selectedCast) return;
    updateMember(selectedCast.id, { emotion });
    appendEvent({ t: snap.time, type: "action", actor: selectedCast.id, anim: "idle", emotion, dur: 1.5 });
    notify(`الشعور: ${EMOTIONS[emotion].name}.`);
  };

  const cueCamera = (mode: CameraModeId) => {
    const target = selectedCast?.id ?? scenario.cast[0]?.id;
    engineRef.current?.setCameraMode(mode, target ?? null, activeShot.camera.focalLength);
    if (mode === "free_orbit") return;
    appendEvent({ t: snap.time, type: "camera", mode, target, dur: 3.5, focalLength: activeShot.camera.focalLength }, false);
    notify(`كاميرا «${CAMERA_MODES[mode].name}» عند ${snap.time.toFixed(1)}ث.`);
  };

  const handleAddCameraKeyframe = () => {
    const pose = engineRef.current?.getCurrentCameraPose();
    if (!pose) return;
    const kf: CameraKeyframe = {
      id: `kf_${Date.now().toString(36)}`,
      t: Number(snap.time.toFixed(2)),
      ...pose,
      easing: "easeInOut",
    };
    const nextKeys = [...(scenario.cameraKeys ?? []), kf].sort((a, b) => a.t - b.t);
    commitScenario({ ...scenario, cameraKeys: nextKeys }, "meta");
    notify(`سُجّل مفتاح كاميرا عند ${kf.t.toFixed(1)}ث.`);
  };

  const handleImportAudio = async (file: File, bus: AudioBusId) => {
    try {
      const storageKey = `aud_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      await saveAudioBlobToIndexedDb(storageKey, file.name, file);
      const dur = await readAudioDuration(file);
      const clip: AudioClipSpec = {
        id: `clip_${Date.now().toString(36)}`,
        name: file.name,
        bus,
        t: Number(snap.time.toFixed(2)),
        dur: Math.min(dur, Math.max(1, scenario.duration - snap.time)),
        volume: 0.9,
        fadeIn: 0.25,
        fadeOut: 0.35,
        muted: false,
        storageKey,
      };
      commitScenario({ ...scenario, audioClips: [...(scenario.audioClips ?? []), clip] }, "meta");
      notify(`أُضيف الملف الصوتي «${file.name}» إلى مسار ${bus}.`);
    } catch {
      notify("تعذّر قراءة أو حفظ الملف الصوتي.");
    }
  };

  /* ───── Save, Load, Export ───── */

  const saveProjectAll = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await saveProjectToIndexedDb(localProjectId, scenario);
      if (authReady && user) {
        const saved = await saveFirestoreMotionProject(user.uid, {
          id: typeof projectId === "string" ? projectId : null,
          title: scenario.title,
          environment: scenario.environment,
          scenarioObj: JSON.parse(JSON.stringify(scenario)) as Record<string, unknown>,
        });
        setProjectId(saved.id);
        notify("حُفظ المشروع محليًا وسحابيًا.");
      } else {
        let res = await fetch("/api/motion-projects", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ id: typeof projectId === "number" ? projectId : null, scenario }),
        });
        if (res.status === 404 && typeof projectId === "number") {
          res = await fetch("/api/motion-projects", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ id: null, scenario }),
          });
        }
        if (res.ok) {
          const data = (await res.json()) as { id?: number };
          if (data.id) setProjectId(data.id);
        }
        notify("حُفظ المشروع محليًا.");
      }
      setAutosaveLabel("تم الحفظ");
      void refreshProjects();
    } catch {
      notify("حُفظ المشروع محليًا في المتصفح.");
    } finally {
      setSaving(false);
    }
  };

  const handleStartExport = async (opts: {
    resolution: "720p" | "1080p" | "1440p" | "4k";
    aspect: "16:9" | "9:16" | "1:1";
    fps: 24 | 30 | 60;
    range: "full" | "shot" | "loop";
    mimeType: string;
  }) => {
    const engine = engineRef.current;
    if (!engine) return;
    const baseH = { "720p": 720, "1080p": 1080, "1440p": 1440, "4k": 2160 }[opts.resolution];
    const dims =
      opts.aspect === "16:9"
        ? { width: Math.round((baseH * 16) / 9), height: baseH }
        : opts.aspect === "9:16"
          ? { width: baseH, height: Math.round((baseH * 16) / 9) }
          : { width: baseH, height: baseH };

    const startTime =
      opts.range === "shot"
        ? activeShot.start
        : opts.range === "loop"
          ? scenario.settings?.loopStart ?? 0
          : 0;
    const endTime =
      opts.range === "shot"
        ? activeShot.start + activeShot.duration
        : opts.range === "loop"
          ? scenario.settings?.loopEnd ?? scenario.duration
          : scenario.duration;

    try {
      notify("بدأ تصدير الفيديو… أبقِ الصفحة مفتوحة حتى الاكتمال.");
      const blob = await engine.recordExport({
        width: dims.width,
        height: dims.height,
        fps: opts.fps,
        mimeType: opts.mimeType,
        startTime,
        endTime,
      });
      const ext = blob.type.includes("mp4") ? "mp4" : "webm";
      downloadBlob(blob, `Rakan-${scenario.title}-${opts.resolution}.${ext}`);
      notify(`اكتمل التصدير (${(blob.size / 1048576).toFixed(1)} م.ب).`);
      setModal("none");
    } catch (err) {
      notify(err instanceof Error ? err.message : "تعذّر تسجيل الفيديو.");
    }
  };

  /* ───── Live 2D Stage Overlay Derived from Active Shot Layers ───── */
  const visibleLayers = activeShot.layers.filter((l) => l.visible);
  const backdropLayer = visibleLayers.find((l) => l.kind === "backdrop");
  const titleLayers = visibleLayers.filter((l) => l.kind === "titles" && l.titleText?.trim());
  const hasCinemaBars = visibleLayers.some((l) => l.maskShape === "cinema_235");
  const hasVignetteFrame = visibleLayers.some((l) => l.maskShape === "vignette_frame");
  const maxCrop = visibleLayers.reduce(
    (acc, l) => ({
      top: Math.max(acc.top, l.crop.top),
      bottom: Math.max(acc.bottom, l.crop.bottom),
      left: Math.max(acc.left, l.crop.left),
      right: Math.max(acc.right, l.crop.right),
    }),
    { top: 0, bottom: 0, left: 0, right: 0 },
  );

  return (
    <main className={`ms-shell ${cinemaMode ? "is-cinema" : ""}`} dir="rtl" style={{ "--accent": studio.accent } as CSSProperties}>
      {/* 1. Top Workstation Bar */}
      <header className="ms-topbar">
        <div className="ms-top-right">
          <Link href="/" className="ms-logo" aria-label="الرئيسية" title="الرئيسية — أوضاع الإنتاج">
            <LayoutGrid size={16} strokeWidth={2.2} />
          </Link>
          <div className="ms-proj-title-box">
            <input
              className="ms-title-input"
              value={scenario.title}
              aria-label="اسم المشروع"
              onChange={(e) => setScenario({ ...scenario, title: e.target.value })}
              onBlur={() => commitScenario(scenario, "meta")}
            />
            <small className="ms-autosave-lbl">{studio.name} · {autosaveLabel}</small>
          </div>
        </div>

        <nav className="ms-mode-switcher" aria-label="أوضاع العمل">
          {PRODUCTION_MODE_ORDER.map((mId) => (
            <Link key={mId} href={`/studios/${mId}`} className={`ms-mode-btn ${studioId === mId ? "active" : ""}`}>
              {STUDIOS[mId].name.replace("وضع ", "").replace("الوضع ", "")}
            </Link>
          ))}
        </nav>

        <div className="ms-top-actions">
          <button className="ms-pill" onClick={() => setModal("projects")} title="المشاريع والاستيراد">
            <FolderOpen size={14} /> <span>المشاريع</span>
          </button>
          <button className="ms-icon-btn" onClick={undo} disabled={history.length === 0} title="تراجع">
            <Undo2 size={15} />
          </button>
          <button className="ms-icon-btn" onClick={redo} disabled={redoStack.length === 0} title="إعادة">
            <Redo2 size={15} />
          </button>
          <button className="ms-pill" onClick={() => setLayerStudioOpen(true)} title="الطبقات ومعالجة الألوان للقطة">
            <Layers size={14} /> <span>الطبقات والألوان</span>
          </button>
          <button className="ms-icon-btn" onClick={() => setModal("script")} title="محرر السيناريو JSON">
            <Code2 size={15} />
          </button>
          <button className="ms-icon-btn" onClick={() => setModal("guide")} title="دليل المخرج">
            <BookOpen size={15} />
          </button>
          <button className="ms-icon-btn" onClick={() => setModal("settings")} title="إعدادات المشروع">
            <Settings size={15} />
          </button>
          <FirebaseAuthButton className="ms-pill" />
          <button className="ms-pill" onClick={() => void saveProjectAll()} disabled={saving}>
            {saving ? <Loader2 size={14} className="ms-spin" /> : <Save size={14} />}
            <span>حفظ</span>
          </button>
          <button className="ms-pill ms-pill-accent" onClick={() => setModal("export")}>
            <Video size={14} /> <span>تصدير فيديو</span>
          </button>
        </div>
      </header>

      {/* 2. Main 3-Column Workspace */}
      <div className="ms-workspace">
        {!cinemaMode ? (
          <div className={`ms-drawer-col left ${leftOpen ? "open" : ""}`}>
            <AssetLibraryPanel
              studio={studio}
              presets={presets}
              activeScenarioTitle={scenario.title}
              activeEnvironment={scenario.environment}
              selectedCast={selectedCast}
              currentTime={snap.time}
              onSelectPreset={(preset: StudioPreset) => {
                commitScenario(preset.scenario, "full", true);
                setFocusedShotId(null);
                setLeftOpen(false);
                notify(`تم تشغيل مشهد: ${preset.scenario.title}`);
              }}
              onSpawnAsset={spawnAsset}
              onChangeEnvironment={(envId: EnvironmentId) => {
                const next = { ...scenario, environment: envId };
                delete next.timeOfDay;
                delete next.weather;
                commitScenario(next, "full");
                notify(`البيئة: ${ENVIRONMENTS[envId].name}`);
              }}
              onTriggerVfx={(effect: VfxEffectId) => {
                const pos = (selectedCast && engineRef.current?.getActorPosition(selectedCast.id)) || { x: 0, z: 0 };
                appendEvent({ t: snap.time, type: "vfx", effect, x: Number((pos.x + 1.5).toFixed(1)), z: Number(pos.z.toFixed(1)) });
                notify(`تم تشغيل مؤثر: ${VFX_EFFECTS[effect].name}`);
              }}
              onTriggerAnim={triggerAnim}
              onCueCamera={cueCamera}
              onApplyLightingPreset={(preset: LightingPresetId) => {
                handleUpdateShot({ ...activeShot, lighting: defaultLightsPreset(preset) });
                notify(`تم تطبيق قالب الإضاءة: ${preset} على «${activeShot.title}»`);
              }}
              onApplyMaterial={(matId: MaterialPresetId) => {
                if (!selectedCast) return;
                updateMember(selectedCast.id, { material: matId });
                notify(`طُبّقت الخامة على ${castName(selectedCast)}.`);
              }}
              onCueMusic={(track: MusicTrackId) => {
                appendEvent({ t: snap.time, type: "music", track, volume: track === "silence" ? 0 : 0.5, fade: 1.2 });
                notify(`${MUSIC_TRACKS[track].name} عند ${snap.time.toFixed(1)}ث.`);
              }}
              onImportAudioFile={(file, bus) => void handleImportAudio(file, bus)}
            />
          </div>
        ) : null}

        {/* Center 3D Stage Viewport */}
        <section className="ms-stage-wrap">
          {webglError ? (
            <div className="ms-fatal">
              <p>{webglError}</p>
            </div>
          ) : (
            <div
              ref={stageRef}
              className={`ms-canvas-host tool-${touchTool}`}
              onPointerDown={onStagePointerDown}
              onPointerMove={onStagePointerMove}
              onPointerUp={onStagePointerUp}
              onPointerCancel={() => (pointerRef.current.down = false)}
              onWheel={(e) => engineRef.current?.orbitZoom(e.deltaY)}
            />
          )}

          {/* Real-time 2D Layer Compositing Overlay matching Export Canvas */}
          <div className="ms-stage-overlay" aria-hidden="true">
            {backdropLayer ? (
              <div
                className="ms-ov-backdrop"
                style={{
                  opacity: backdropLayer.opacity * 0.45,
                  background: `linear-gradient(180deg, ${backdropLayer.backdropColorA ?? "#121824"}, ${backdropLayer.backdropColorB ?? "#06080c"})`,
                }}
              />
            ) : null}
            {hasCinemaBars ? (
              <>
                <div className="ms-ov-bar top" />
                <div className="ms-ov-bar bottom" />
              </>
            ) : null}
            {hasVignetteFrame ? <div className="ms-ov-frame" /> : null}
            {maxCrop.top > 0 ? <div className="ms-ov-crop" style={{ top: 0, insetInline: 0, height: `${maxCrop.top * 100}%` }} /> : null}
            {maxCrop.bottom > 0 ? <div className="ms-ov-crop" style={{ bottom: 0, insetInline: 0, height: `${maxCrop.bottom * 100}%` }} /> : null}
            {maxCrop.left > 0 ? <div className="ms-ov-crop" style={{ top: 0, bottom: 0, left: 0, width: `${maxCrop.left * 100}%` }} /> : null}
            {maxCrop.right > 0 ? <div className="ms-ov-crop" style={{ top: 0, bottom: 0, right: 0, width: `${maxCrop.right * 100}%` }} /> : null}
            {titleLayers.map((tl) => (
              <div
                key={tl.id}
                className="ms-ov-title"
                style={{
                  opacity: tl.opacity,
                  color: tl.titleColor ?? "#f3efe8",
                  transform: `translate(${tl.transform.x}px, ${tl.transform.y}px) scale(${tl.transform.scale}) rotate(${tl.transform.rotation}deg)`,
                }}
              >
                {tl.titleText}
              </div>
            ))}
            {snap.transitionFade > 0.01 ? (
              <div className="ms-ov-fade" style={{ opacity: Math.min(1, snap.transitionFade) }} />
            ) : null}
          </div>

          {/* Stage Top HUD */}
          <div className="ms-hud-top">
            <div className="ms-hud-left-btns">
              <button className="ms-hud-btn mobile-only" onClick={() => { setLeftOpen((v) => !v); setRightOpen(false); }}>
                <PanelLeft size={14} /> المكتبة
              </button>
              <span className="ms-hud-chip">
                <Film size={11} /> {activeShot.title} · {activeShot.colorGrading.lut !== "none" ? `LUT: ${activeShot.colorGrading.lut}` : "طبيعي"}
              </span>
              <span className="ms-hud-chip">
                <Camera size={11} /> {CAMERA_MODES[snap.cameraMode].name}
              </span>
            </div>

            <div className="ms-hud-right-btns">
              <button
                className={`ms-hud-btn ${showGrid ? "active" : ""}`}
                onClick={() => {
                  const next = !showGrid;
                  setShowGrid(next);
                  engineRef.current?.setViewportOptions({ showGrid: next });
                }}
                title="إظهار أو إخفاء الشبكة والمحاور"
              >
                <Grid3x3 size={14} /> <span>الشبكة</span>
              </button>
              <button
                className={`ms-hud-btn ${showGizmos ? "active" : ""}`}
                onClick={() => {
                  const next = !showGizmos;
                  setShowGizmos(next);
                  engineRef.current?.setViewportOptions({ showGizmos: next });
                }}
                title="أدوات التحريك ثلاثية الأبعاد (Gizmo)"
              >
                <Move3d size={14} /> <span>المحاور</span>
              </button>
              <button
                className={`ms-hud-btn ${qualityMode === "final" ? "active" : ""}`}
                onClick={() => {
                  const next = qualityMode === "preview" ? "final" : "preview";
                  setQualityMode(next);
                  engineRef.current?.setQualityMode(next);
                }}
                title="تبديل جودة العرض"
              >
                <Eye size={14} /> <span>{qualityMode === "final" ? "نهائية" : "معاينة"}</span>
              </button>
              <button
                className={`ms-hud-btn ${cinemaMode ? "active" : ""}`}
                onClick={() => setCinemaMode((c) => !c)}
                title="وضع المسرح الكامل"
              >
                {cinemaMode ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
              </button>
              <button className="ms-hud-btn mobile-only" onClick={() => { setRightOpen((v) => !v); setLeftOpen(false); }}>
                <PanelRight size={14} /> الخصائص
              </button>
            </div>
          </div>

          {/* Left Floating Viewport Tools */}
          <div className="ms-tool-rail" aria-label="أدوات التفاعل في المسرح">
            {(
              [
                ["orbit", Camera, "كاميرا"],
                ["move", Hand, "توجيه"],
                ["place", MapPin, "تموضع"],
                ["fire", Crosshair, "إطلاق"],
              ] as const
            ).map(([id, Icon, label]) => (
              <button
                key={id}
                className={touchTool === id ? `active ${id}` : ""}
                onClick={() => setTouchTool(id)}
                title={TOOL_HINT[id]}
              >
                <Icon size={15} />
                <span>{label}</span>
              </button>
            ))}
          </div>

          {/* Quick Cast Strip */}
          <div className="ms-cast-strip">
            {scenario.cast.map((member) => (
              <button
                key={member.id}
                className={`ms-cast-pill ${member.kind} ${snap.selectedId === member.id ? "selected" : ""}`}
                onClick={() => {
                  engineRef.current?.selectCast(member.id);
                  setRightOpen(true);
                }}
              >
                {castName(member)}
              </button>
            ))}
          </div>

          {snap.caption ? (
            <div className="ms-subtitle">
              <p>{snap.caption}</p>
            </div>
          ) : null}

          {toast ? (
            <div className="ms-toast" role="status">
              <CheckCircle2 size={14} />
              <span>{toast}</span>
            </div>
          ) : null}
        </section>

        {!cinemaMode ? (
          <div className={`ms-drawer-col right ${rightOpen ? "open" : ""}`}>
            <InspectorPanel
              scenario={scenario}
              activeShot={activeShot}
              selectedCast={selectedCast}
              currentTime={snap.time}
              moveSpeed={moveSpeed}
              onSelectCast={(id) => engineRef.current?.selectCast(id)}
              onUpdateMember={updateMember}
              onDuplicateMember={duplicateMember}
              onDeleteMember={deleteMember}
              onTriggerAnim={triggerAnim}
              onTriggerEmotion={triggerEmotion}
              onSetMoveSpeed={(spd) => {
                setMoveSpeed(spd);
                setTouchTool("move");
              }}
              onFireCenter={() => {
                if (!selectedCast || !selectedVehicle) return;
                appendEvent({
                  t: snap.time,
                  type: "fire",
                  actor: selectedCast.id,
                  weapon: selectedVehicle.defaultWeapon,
                  targetX: 0,
                  targetZ: 0,
                  dur: 1.25,
                });
                notify("إطلاق نحو المركز.");
              }}
              onUpdateShot={handleUpdateShot}
              onCueCamera={cueCamera}
              onAddCameraKeyframe={handleAddCameraKeyframe}
              onJumpToKeyframe={(kf) => {
                engineRef.current?.seek(kf.t);
                engineRef.current?.previewCameraPose(kf.x, kf.y, kf.z, kf.lookX, kf.lookY, kf.lookZ, kf.focalLength);
              }}
              onDeleteKeyframe={(id) =>
                commitScenario({ ...scenario, cameraKeys: (scenario.cameraKeys ?? []).filter((k) => k.id !== id) }, "meta")
              }
              onUpdateEnvMeta={(patch: { timeOfDay?: TimeOfDayId; weather?: WeatherId }) => {
                commitScenario({ ...scenario, ...patch }, "full");
                notify("حُدّث وقت اليوم والطقس.");
              }}
              onOpenLayerStudio={() => setLayerStudioOpen(true)}
            />
          </div>
        ) : null}
      </div>

      {/* 3. Multi-Track Pro Timeline */}
      {!cinemaMode ? (
        <MultiTrackTimeline
          scenario={scenario}
          shots={shots}
          activeShotId={activeShot.id}
          currentTime={snap.time}
          playing={snap.playing}
          muted={muted}
          speedRate={speedRate}
          canUndo={history.length > 0}
          canRedo={redoStack.length > 0}
          busState={busState}
          onTogglePlay={() => (snap.playing ? engineRef.current?.pause() : engineRef.current?.play())}
          onRestart={() => engineRef.current?.restart()}
          onSeek={(t) => engineRef.current?.seek(t)}
          onToggleMute={() => {
            engineRef.current?.audio.setMuted(!muted);
            setMuted((m) => !m);
          }}
          onCycleSpeed={() => {
            const rates = [0.5, 1, 1.5, 2];
            const next = rates[(rates.indexOf(speedRate) + 1) % rates.length];
            setSpeedRate(next);
            engineRef.current?.setSpeed(next);
          }}
          onUndo={undo}
          onRedo={redo}
          onToggleLoop={() => {
            const cur = scenario.settings ?? {
              fps: 30,
              aspect: "16:9",
              quality: "preview",
              loopEnabled: false,
              loopStart: 0,
              loopEnd: scenario.duration,
              showGrid: false,
              showGizmos: true,
            };
            commitScenario({ ...scenario, settings: { ...cur, loopEnabled: !cur.loopEnabled } }, "meta");
          }}
          onSelectShot={handleSelectShot}
          onAddShot={handleAddShot}
          onOpenLayerStudioForShot={(sh) => {
            handleSelectShot(sh);
            setLayerStudioOpen(true);
          }}
          onUpdateEvent={(id, patch) => {
            const nextEvents = scenario.events
              .map((ev) => (ev.id === id ? ({ ...ev, ...patch } as MotionEvent) : ev))
              .sort((a, b) => a.t - b.t);
            commitScenario({ ...scenario, events: nextEvents }, "meta");
          }}
          onSplitEvent={(id) => {
            const ev = scenario.events.find((e) => e.id === id);
            if (!ev || !("dur" in ev) || !ev.dur || ev.dur < 0.8) return;
            const half = Number((ev.dur / 2).toFixed(2));
            const firstHalf = { ...ev, dur: half } as MotionEvent;
            const secondHalf = {
              ...deepClone(ev),
              id: `ev_${Date.now().toString(36)}`,
              t: Number((ev.t + half).toFixed(2)),
              dur: half,
            } as MotionEvent;
            const nextEvents = scenario.events.flatMap((e) => (e.id === id ? [firstHalf, secondHalf] : [e]));
            commitScenario({ ...scenario, events: nextEvents }, "meta");
            notify("تم تقسيم المقطع.");
          }}
          onDuplicateEvent={(id) => {
            const ev = scenario.events.find((e) => e.id === id);
            if (!ev) return;
            const clone = {
              ...deepClone(ev),
              id: `ev_${Date.now().toString(36)}`,
              t: Number(Math.min(scenario.duration - 0.5, ev.t + 1.2).toFixed(2)),
            } as MotionEvent;
            commitScenario({ ...scenario, events: [...scenario.events, clone].sort((a, b) => a.t - b.t) }, "meta");
            notify("تم تكرار الحدث.");
          }}
          onDeleteEvent={(id) => {
            commitScenario({ ...scenario, events: scenario.events.filter((e) => e.id !== id) }, "meta");
          }}
          onDeleteAudioClip={(id) => {
            commitScenario({ ...scenario, audioClips: (scenario.audioClips ?? []).filter((c) => c.id !== id) }, "meta");
          }}
          onAddCaptionAtPlayhead={(text) => {
            appendEvent({ t: snap.time, type: "caption", text, dur: 3 });
            notify("أُضيف النص عند المؤشر.");
          }}
          onSetBus={(bus, patch) => {
            engineRef.current?.audio.setBusSettings(bus, patch);
            setBusState((prev) => ({ ...prev, [bus]: { ...prev[bus], ...patch } }));
          }}
        />
      ) : null}

      {/* 4. Dedicated Studio Modals */}
      {layerStudioOpen ? (
        <LayerCompositingModal
          key={activeShot.id}
          open
          shot={activeShot}
          copiedLook={copiedLook}
          onClose={() => setLayerStudioOpen(false)}
          onUpdateShot={handleUpdateShot}
          onCopyLook={() => {
            setCopiedLook({
              colorGrading: deepClone(activeShot.colorGrading),
              postProcessing: deepClone(activeShot.postProcessing),
              layers: deepClone(activeShot.layers),
              lighting: deepClone(activeShot.lighting),
            });
            notify(`نُسخ مظهر «${activeShot.title}» إلى الحافظة.`);
          }}
          onPasteLook={() => {
            if (!copiedLook) return;
            handleUpdateShot({
              ...activeShot,
              colorGrading: deepClone(copiedLook.colorGrading),
              postProcessing: deepClone(copiedLook.postProcessing),
              layers: deepClone(copiedLook.layers),
              lighting: deepClone(copiedLook.lighting),
            });
            notify(`لُصق المظهر على «${activeShot.title}».`);
          }}
          onApplyLookToAll={() => {
            const nextShots = shots.map((sh) => ({
              ...sh,
              colorGrading: deepClone(activeShot.colorGrading),
              postProcessing: deepClone(activeShot.postProcessing),
              layers: deepClone(activeShot.layers),
              lighting: deepClone(activeShot.lighting),
            }));
            commitScenario({ ...scenario, shots: nextShots }, "meta");
            engineRef.current?.syncShotsLive(nextShots, activeShot.id);
            notify("طُبّق المظهر على جميع لقطات المشروع.");
          }}
        />
      ) : null}

      {modal === "export" ? (
        <ExportModal
          open
          scenario={scenario}
          activeShot={activeShot}
          recording={snap.recordingVideo}
          progress={snap.exportProgress}
          onClose={() => setModal("none")}
          onStartExport={(opts) => void handleStartExport(opts)}
          onCancelExport={() => engineRef.current?.cancelVideoExport()}
          onDownloadJson={() =>
            downloadBlob(
              new Blob([JSON.stringify(scenario, null, 2)], { type: "application/json;charset=utf-8" }),
              `Rakan-${scenario.title}.rakan.motion.json`,
            )
          }
        />
      ) : null}

      {modal === "projects" ? (
        <ProjectsModal
          open
          localProjects={localProjects}
          cloudProjects={cloudProjects}
          onClose={() => setModal("none")}
          onNewBlank={() => {
            const blank = normalizeToStudioProject({
              format: "rakan.motion",
              version: 5,
              title: "مشروع جديد",
              environment: "studio_stage",
              duration: 16,
              music: { track: "silence", volume: 0.4, fadeIn: 1, fadeOut: 1 },
              cast: [
                { id: "zaid_1", asset: "zaid", kind: "character", label: "زيد", x: 0, z: 0, facing: 0, emotion: "neutral" },
              ],
              events: [{ id: "c0", t: 0, type: "camera", mode: "establishing", target: "zaid_1", dur: 4 }],
            });
            setLocalProjectId(`proj_${Date.now().toString(36)}`);
            setProjectId(null);
            commitScenario(blank, "full");
            setModal("none");
            notify("أُنشئ مشروع فارغ جاهز للإخراج.");
          }}
          onLoadScenarioJson={(raw) => {
            const res = validateMotionScenario(raw);
            if (!res.ok) {
              notify(res.error);
              return;
            }
            commitScenario(res.scenario, "full", true);
            setModal("none");
            notify(`فُتح المشروع: ${res.scenario.title}`);
          }}
          onDeleteLocal={(id) => {
            void deleteProjectFromIndexedDb(id).then(() => {
              void refreshProjects();
            });
          }}
          onOpenScriptModal={() => setModal("script")}
        />
      ) : null}

      {modal === "settings" ? (
        <SettingsModal
          open
          scenario={scenario}
          onClose={() => setModal("none")}
          onApply={(patch: {
            title: string;
            duration: number;
            environment: EnvironmentId;
            timeOfDay: TimeOfDayId;
            weather: WeatherId;
            settings: ProjectSettings;
          }) => {
            setQualityMode(patch.settings.quality);
            engineRef.current?.setQualityMode(patch.settings.quality);
            commitScenario(
              {
                ...scenario,
                title: patch.title,
                duration: patch.duration,
                environment: patch.environment,
                timeOfDay: patch.timeOfDay,
                weather: patch.weather,
                settings: patch.settings,
                events: scenario.events.filter((e) => e.t <= patch.duration),
              },
              "full",
            );
            notify("حُدّثت إعدادات المشروع.");
          }}
        />
      ) : null}

      {modal === "script" || modal === "guide" ? (
        <ScriptAndGuideModal
          mode={modal}
          scriptText={scriptText}
          scriptError={scriptError}
          sampleJson={JSON.stringify(initialScenario, null, 2)}
          onChangeScript={setScriptText}
          onRunScript={() => {
            const res = validateMotionScenario(scriptText);
            if (!res.ok) {
              setScriptError(res.error);
              return;
            }
            commitScenario(res.scenario, "full", true);
            setModal("none");
            notify("السيناريو صالح — يُعرض الآن.");
          }}
          onClose={() => setModal("none")}
        />
      ) : null}
    </main>
  );
}
