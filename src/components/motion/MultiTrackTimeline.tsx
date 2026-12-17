"use client";

import { useRef, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Copy,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Plus,
  Redo2,
  Repeat,
  RotateCcw,
  Scissors,
  Trash2,
  Undo2,
  Volume2,
  VolumeX,
} from "lucide-react";
import { ANIMATIONS, CAMERA_MODES, MUSIC_TRACKS, VFX_EFFECTS } from "@/motion/catalog";
import type {
  AudioBusId,
  AudioClipSpec,
  EasingType,
  MotionEvent,
  MotionScenario,
  ShotDefinition,
} from "@/motion/schema";

const TRACKS = [
  { id: "shots", label: "اللقطات", color: "#f5924d" },
  { id: "chars", label: "الشخصيات", color: "#ffa95e" },
  { id: "anims", label: "الحركة", color: "#ff7d6b" },
  { id: "vehicles", label: "المركبات", color: "#4fd1c5" },
  { id: "cameras", label: "الكاميرات", color: "#64b5f6" },
  { id: "lighting", label: "الإضاءة", color: "#ffd54f" },
  { id: "vfx", label: "المؤثرات", color: "#ef5350" },
  { id: "layers", label: "الطبقات", color: "#9ccc65" },
  { id: "color", label: "معالجة الألوان", color: "#ba68c8" },
  { id: "titles", label: "النصوص", color: "#ce93d8" },
  { id: "music", label: "الموسيقى", color: "#4db6ac" },
  { id: "sfx", label: "المؤثرات الصوتية", color: "#ff8a65" },
  { id: "voiceover", label: "التعليق الصوتي", color: "#90caf9" },
] as const;

type TrackId = (typeof TRACKS)[number]["id"];

function trackOfEvent(ev: MotionEvent): TrackId {
  switch (ev.type) {
    case "move":
      return "chars";
    case "action":
      return "anims";
    case "vehicle_move":
      return "vehicles";
    case "camera":
      return "cameras";
    case "fire":
    case "vfx":
      return "vfx";
    case "caption":
      return "titles";
    case "music":
      return "music";
  }
}

function eventSpan(ev: MotionEvent): number {
  if (ev.type === "vfx") return 1.1;
  if (ev.type === "music") return ev.fade ?? 1.5;
  return ev.dur ?? 1.2;
}

function eventLabel(ev: MotionEvent): string {
  switch (ev.type) {
    case "move":
      return `${ev.actor} (${ev.speed ?? "walk"})`;
    case "action":
      return `${ANIMATIONS[ev.anim].name}`;
    case "vehicle_move":
      return `تحرك ${ev.actor}`;
    case "fire":
      return `إطلاق ${ev.actor}`;
    case "vfx":
      return VFX_EFFECTS[ev.effect].name;
    case "camera":
      return CAMERA_MODES[ev.mode].name;
    case "music":
      return MUSIC_TRACKS[ev.track].name;
    case "caption":
      return ev.text.slice(0, 18);
  }
}

interface MultiTrackTimelineProps {
  scenario: MotionScenario;
  shots: ShotDefinition[];
  activeShotId: string | null;
  currentTime: number;
  playing: boolean;
  muted: boolean;
  speedRate: number;
  canUndo: boolean;
  canRedo: boolean;
  busState: Record<AudioBusId, { volume: number; muted: boolean; solo: boolean }>;
  onTogglePlay: () => void;
  onRestart: () => void;
  onSeek: (t: number) => void;
  onToggleMute: () => void;
  onCycleSpeed: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onToggleLoop: () => void;
  onSelectShot: (shot: ShotDefinition) => void;
  onAddShot: () => void;
  onOpenLayerStudioForShot: (shot: ShotDefinition) => void;
  onUpdateEvent: (id: string, patch: Partial<MotionEvent>) => void;
  onSplitEvent: (id: string) => void;
  onDuplicateEvent: (id: string) => void;
  onDeleteEvent: (id: string) => void;
  onDeleteAudioClip: (id: string) => void;
  onAddCaptionAtPlayhead: (text: string) => void;
  onSetBus: (bus: AudioBusId, patch: Partial<{ volume: number; muted: boolean; solo: boolean }>) => void;
}

export function MultiTrackTimeline(props: MultiTrackTimelineProps) {
  const [sizeMode, setSizeMode] = useState<"collapsed" | "normal" | "expanded">("normal");
  const [zoom, setZoom] = useState(1);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [captionDraft, setCaptionDraft] = useState("");
  const [dragPreview, setDragPreview] = useState<{ evId: string; t: number; dur: number } | null>(null);
  const lanesRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    evId: string;
    mode: "move" | "resize";
    startX: number;
    origT: number;
    origDur: number;
    lastT: number;
    lastDur: number;
    moved: boolean;
  } | null>(null);

  const selectedEvent = props.scenario.events.find((e) => e.id === selectedEventId) ?? null;
  const loopEnabled = props.scenario.settings?.loopEnabled ?? false;

  const handleTrackPointerDown = (e: React.PointerEvent<HTMLElement>, ev: MotionEvent, mode: "move" | "resize") => {
    e.stopPropagation();
    if (!ev.id) return;
    setSelectedEventId(ev.id);
    const span = eventSpan(ev);
    dragRef.current = {
      evId: ev.id,
      mode,
      startX: e.clientX,
      origT: ev.t,
      origDur: span,
      lastT: ev.t,
      lastDur: span,
      moved: false,
    };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handleTrackPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    const lanes = lanesRef.current;
    if (!drag || !lanes) return;
    const width = Math.max(200, lanes.clientWidth);
    const dx = e.clientX - drag.startX;
    if (Math.abs(dx) < 3 && !drag.moved) return;
    drag.moved = true;
    const dt = (dx / width) * props.scenario.duration;
    if (drag.mode === "move") {
      drag.lastT = Number(Math.max(0, Math.min(props.scenario.duration - 0.3, drag.origT + dt)).toFixed(2));
    } else {
      drag.lastDur = Number(Math.max(0.4, Math.min(props.scenario.duration - drag.origT, drag.origDur + dt)).toFixed(2));
    }
    setDragPreview({ evId: drag.evId, t: drag.lastT, dur: drag.lastDur });
  };

  const handleTrackPointerUp = () => {
    const drag = dragRef.current;
    dragRef.current = null;
    setDragPreview(null);
    if (!drag || !drag.moved) return;
    if (drag.mode === "move") {
      props.onUpdateEvent(drag.evId, { t: drag.lastT });
    } else {
      props.onUpdateEvent(drag.evId, { dur: drag.lastDur } as Partial<MotionEvent>);
    }
  };

  const busForTrack = (id: TrackId): AudioBusId | null => {
    if (id === "music") return "music";
    if (id === "sfx") return "sfx";
    if (id === "voiceover") return "voiceover";
    return null;
  };

  return (
    <section className={`ms-tl-wrap size-${sizeMode}`} aria-label="الخط الزمني الاحترافي">
      {/* Transport Bar */}
      <div className="ms-tl-transport">
        <div className="ms-tl-left">
          <button className="ms-play-btn" onClick={props.onTogglePlay} title={props.playing ? "إيقاف" : "تشغيل"}>
            {props.playing ? <Pause size={15} fill="currentColor" /> : <Play size={15} fill="currentColor" />}
          </button>
          <button className="ms-tl-btn" onClick={props.onRestart} title="إعادة من البداية">
            <RotateCcw size={14} />
          </button>
          <button className="ms-tl-btn" onClick={props.onToggleMute} title={props.muted ? "تشغيل الصوت" : "كتم"}>
            {props.muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
          </button>
          <button className="ms-tl-btn latin" onClick={props.onCycleSpeed} title="سرعة التشغيل">
            {props.speedRate}×
          </button>
          <button
            className={`ms-tl-btn ${loopEnabled ? "active" : ""}`}
            onClick={props.onToggleLoop}
            title="تكرار نطاق التشغيل (Loop)"
          >
            <Repeat size={13} />
          </button>
          <span className="ms-tl-clock latin" dir="ltr">
            <strong>{props.currentTime.toFixed(1)}s</strong> / {props.scenario.duration.toFixed(1)}s
          </span>
        </div>

        <div className="ms-tl-mid">
          <input
            type="range"
            className="ms-scrub"
            dir="ltr"
            min={0}
            max={props.scenario.duration}
            step={0.05}
            value={props.currentTime}
            onChange={(e) => props.onSeek(Number(e.target.value))}
            aria-label="مؤشر الخط الزمني"
          />
        </div>

        <div className="ms-tl-right">
          <button className="ms-tl-btn" onClick={props.onUndo} disabled={!props.canUndo} title="تراجع">
            <Undo2 size={14} />
          </button>
          <button className="ms-tl-btn" onClick={props.onRedo} disabled={!props.canRedo} title="إعادة">
            <Redo2 size={14} />
          </button>
          <button className="ms-tl-btn-txt" onClick={props.onAddShot} title="إضافة لقطة جديدة عند المؤشر">
            <Plus size={13} /> لقطة
          </button>
          <label className="ms-zoom-lbl" title="تكبير الخط الزمني">
            <span className="latin">{zoom.toFixed(1)}×</span>
            <input type="range" min={1} max={2.5} step={0.25} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} />
          </label>
          <button
            className="ms-tl-btn"
            onClick={() => setSizeMode((m) => (m === "collapsed" ? "normal" : m === "normal" ? "expanded" : "normal"))}
            title="توسيع أو تصغير"
          >
            {sizeMode === "expanded" ? <Minimize2 size={14} /> : sizeMode === "collapsed" ? <ChevronUp size={14} /> : <Maximize2 size={14} />}
          </button>
          <button
            className="ms-tl-btn"
            onClick={() => setSizeMode((m) => (m === "collapsed" ? "normal" : "collapsed"))}
            title="طي الخط الزمني"
          >
            <ChevronDown size={14} />
          </button>
        </div>
      </div>

      {/* Selected Event Quick Editor Bar + Quick Caption */}
      {sizeMode !== "collapsed" ? (
        <div className="ms-tl-subbar">
          {selectedEvent ? (
            <div className="ms-ev-bar">
              <span>
                الحدث: <strong>{eventLabel(selectedEvent)}</strong>
              </span>
              <label className="latin">
                t:
                <input
                  type="number"
                  step={0.1}
                  min={0}
                  max={props.scenario.duration}
                  value={selectedEvent.t}
                  onChange={(e) => selectedEvent.id && props.onUpdateEvent(selectedEvent.id, { t: Number(e.target.value) })}
                />
              </label>
              {"dur" in selectedEvent && selectedEvent.dur !== undefined ? (
                <label className="latin">
                  dur:
                  <input
                    type="number"
                    step={0.1}
                    min={0.3}
                    max={60}
                    value={selectedEvent.dur}
                    onChange={(e) =>
                      selectedEvent.id && props.onUpdateEvent(selectedEvent.id, { dur: Number(e.target.value) } as Partial<MotionEvent>)
                    }
                  />
                </label>
              ) : null}
              {"easing" in selectedEvent ? (
                <select
                  value={selectedEvent.easing ?? "easeInOut"}
                  onChange={(e) =>
                    selectedEvent.id && props.onUpdateEvent(selectedEvent.id, { easing: e.target.value as EasingType } as Partial<MotionEvent>)
                  }
                >
                  <option value="linear">خطي</option>
                  <option value="easeIn">تسارع</option>
                  <option value="easeOut">تباطؤ</option>
                  <option value="easeInOut">ناعم</option>
                  <option value="spring">نابض</option>
                </select>
              ) : null}
              <button onClick={() => selectedEvent.id && props.onSplitEvent(selectedEvent.id)} title="قص عند المؤشر">
                <Scissors size={12} /> قص
              </button>
              <button onClick={() => selectedEvent.id && props.onDuplicateEvent(selectedEvent.id)} title="تكرار">
                <Copy size={12} /> تكرار
              </button>
              <button className="danger" onClick={() => selectedEvent.id && props.onDeleteEvent(selectedEvent.id)} title="حذف">
                <Trash2 size={12} />
              </button>
            </div>
          ) : (
            <span className="ms-tl-hint">اسحب أي مقطع لتغيير توقيته أو اسحب حافته لتعديل مدته · ١٣ مسارًا متزامنًا</span>
          )}
          <form
            className="ms-quick-cap"
            onSubmit={(e) => {
              e.preventDefault();
              if (!captionDraft.trim()) return;
              props.onAddCaptionAtPlayhead(captionDraft.trim());
              setCaptionDraft("");
            }}
          >
            <input
              value={captionDraft}
              onChange={(e) => setCaptionDraft(e.target.value)}
              placeholder="إضافة نص عند المؤشر…"
            />
            <button type="submit">إدراج نص</button>
          </form>
        </div>
      ) : null}

      {/* 13 Multi-Track Lanes */}
      {sizeMode !== "collapsed" ? (
        <div className="ms-tl-grid">
          <div className="ms-tl-headers">
            {TRACKS.map((tr) => {
              const bus = busForTrack(tr.id);
              const bs = bus ? props.busState[bus] : null;
              return (
                <div key={tr.id} className="ms-tl-row-head">
                  <span className="ms-tr-dot" style={{ background: tr.color }} />
                  <span className="ms-tr-lbl">{tr.label}</span>
                  {bs && bus ? (
                    <div className="ms-bus-ctrls">
                      <button
                        className={bs.muted ? "on" : ""}
                        onClick={() => props.onSetBus(bus, { muted: !bs.muted })}
                        title="كتم المسار"
                      >
                        M
                      </button>
                      <button
                        className={bs.solo ? "solo-on" : ""}
                        onClick={() => props.onSetBus(bus, { solo: !bs.solo })}
                        title="تشغيل منفرد"
                      >
                        S
                      </button>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>

          <div className="ms-tl-lanes-scroll" dir="ltr">
            <div ref={lanesRef} className="ms-tl-lanes-inner" style={{ width: `${zoom * 100}%` }}>
              {/* Playhead vertical line across all 13 tracks */}
              <div
                className="ms-tl-playhead-line"
                style={{ left: `${(props.currentTime / Math.max(0.1, props.scenario.duration)) * 100}%` }}
              />

              {TRACKS.map((tr) => {
                const busClips: AudioClipSpec[] =
                  tr.id === "music" || tr.id === "sfx" || tr.id === "voiceover"
                    ? (props.scenario.audioClips ?? []).filter((c) =>
                        tr.id === "voiceover" ? c.bus === "voiceover" || c.bus === "ambience" : c.bus === tr.id,
                      )
                    : [];

                return (
                  <div
                    key={tr.id}
                    className="ms-tl-lane"
                    onClick={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      const u = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                      props.onSeek(Number((u * props.scenario.duration).toFixed(2)));
                    }}
                  >
                    {/* Shot-driven tracks: shots, lighting, layers, color */}
                    {(tr.id === "shots" || tr.id === "lighting" || tr.id === "layers" || tr.id === "color") &&
                      props.shots.map((sh) => {
                        const left = (sh.start / props.scenario.duration) * 100;
                        const width = (sh.duration / props.scenario.duration) * 100;
                        const active = sh.id === props.activeShotId;
                        const label =
                          tr.id === "shots"
                            ? `${sh.title} (${sh.transition})`
                            : tr.id === "lighting"
                              ? `${sh.lighting.preset} · ${sh.lighting.lights.filter((l) => l.enabled).length}`
                              : tr.id === "layers"
                                ? `${sh.layers.filter((l) => l.visible).length} طبقات`
                                : `LUT: ${sh.colorGrading.lut}`;
                        return (
                          <button
                            key={`${tr.id}_${sh.id}`}
                            className={`ms-tl-clip is-shot ${active ? "active" : ""}`}
                            style={{ left: `${left}%`, width: `${Math.max(2.5, width)}%`, background: tr.color }}
                            onClick={(e) => {
                              e.stopPropagation();
                              props.onSelectShot(sh);
                              if (tr.id === "layers" || tr.id === "color") {
                                props.onOpenLayerStudioForShot(sh);
                              }
                            }}
                            title={label}
                          >
                            <span>{label}</span>
                          </button>
                        );
                      })}

                    {/* Camera keyframes */}
                    {tr.id === "cameras" &&
                      (props.scenario.cameraKeys ?? []).map((kf) => (
                        <span
                          key={kf.id}
                          className="ms-tl-kf-diamond"
                          style={{ left: `${(kf.t / props.scenario.duration) * 100}%` }}
                          title={`مفتاح كاميرا @ ${kf.t.toFixed(1)}s`}
                          onClick={(e) => {
                            e.stopPropagation();
                            props.onSeek(kf.t);
                          }}
                        />
                      ))}

                    {/* Imported audio clips */}
                    {busClips.map((clip) => (
                      <div
                        key={clip.id}
                        className="ms-tl-clip"
                        style={{
                          left: `${(clip.t / props.scenario.duration) * 100}%`,
                          width: `${Math.max(2, (clip.dur / props.scenario.duration) * 100)}%`,
                          background: tr.color,
                        }}
                        title={`${clip.name} (${clip.dur.toFixed(1)}s)`}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <span>{clip.name}</span>
                        <button
                          className="ms-clip-x"
                          onClick={() => props.onDeleteAudioClip(clip.id)}
                          title="حذف الملف الصوتي"
                        >
                          ×
                        </button>
                      </div>
                    ))}

                    {/* Timeline motion events */}
                    {props.scenario.events
                      .filter((ev) => trackOfEvent(ev) === tr.id)
                      .map((ev, idx) => {
                        const preview = dragPreview && dragPreview.evId === ev.id ? dragPreview : null;
                        const effectiveT = preview ? preview.t : ev.t;
                        const effectiveSpan = preview ? preview.dur : eventSpan(ev);
                        const left = (effectiveT / props.scenario.duration) * 100;
                        const width = (effectiveSpan / props.scenario.duration) * 100;
                        const selected = ev.id && ev.id === selectedEventId;
                        return (
                          <div
                            key={ev.id ?? `${tr.id}_${idx}`}
                            className={`ms-tl-clip ${selected ? "selected" : ""}`}
                            style={{ left: `${left}%`, width: `${Math.max(1.8, width)}%`, background: tr.color }}
                            onPointerDown={(e) => handleTrackPointerDown(e, ev, "move")}
                            onPointerMove={handleTrackPointerMove}
                            onPointerUp={handleTrackPointerUp}
                            onPointerCancel={handleTrackPointerUp}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (ev.id) setSelectedEventId(ev.id);
                            }}
                            title={`${effectiveT.toFixed(1)}s · ${eventLabel(ev)}`}
                          >
                            <span>{eventLabel(ev)}</span>
                            <i
                              className="ms-clip-resize"
                              onPointerDown={(e) => handleTrackPointerDown(e, ev, "resize")}
                              title="اسحب لتغيير المدة"
                            />
                          </div>
                        );
                      })}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
