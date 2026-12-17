"use client";

import { useMemo, useState } from "react";
import {
  Check,
  Code2,
  Copy,
  Download,
  Film,
  FolderOpen,
  Loader2,
  Plus,
  Settings,
  Trash2,
  Upload,
  Video,
  X,
} from "lucide-react";
import { ENVIRONMENTS, TIMES_OF_DAY, WEATHERS, buildMotionDirectorGuide, type EnvironmentId, type TimeOfDayId, type WeatherId } from "@/motion/catalog";
import { getSupportedVideoCodecs } from "@/motion/engine";
import type { MotionScenario, ProjectSettings, ShotDefinition } from "@/motion/schema";
import type { LocalProjectRecord } from "@/motion/storage";

export type StudioModalType = "none" | "export" | "projects" | "settings" | "script" | "guide";

export function ExportModal(props: {
  open: boolean;
  scenario: MotionScenario;
  activeShot: ShotDefinition;
  recording: boolean;
  progress: number;
  onClose: () => void;
  onStartExport: (opts: {
    resolution: "720p" | "1080p" | "1440p" | "4k";
    aspect: "16:9" | "9:16" | "1:1";
    fps: 24 | 30 | 60;
    range: "full" | "shot" | "loop";
    mimeType: string;
  }) => void;
  onCancelExport: () => void;
  onDownloadJson: () => void;
}) {
  const codecs = useMemo(() => getSupportedVideoCodecs(), []);
  const [resolution, setResolution] = useState<"720p" | "1080p" | "1440p" | "4k">("1080p");
  const [aspect, setAspect] = useState<"16:9" | "9:16" | "1:1">(props.scenario.settings?.aspect ?? "16:9");
  const [fps, setFps] = useState<24 | 30 | 60>(props.scenario.settings?.fps ?? 30);
  const [range, setRange] = useState<"full" | "shot" | "loop">("full");
  const [mimeType, setMimeType] = useState<string>(codecs[0]?.mime ?? "");

  if (!props.open) return null;

  return (
    <div className="ms-modal-backdrop" onClick={props.onClose}>
      <section className="ms-modal" dir="rtl" onClick={(e) => e.stopPropagation()}>
        <header className="ms-modal-head">
          <div>
            <h2>تصدير الفيديو النهائي</h2>
            <small>رندرة مباشرة تجمع المشهد ثلاثي الأبعاد والطبقات ومعالجة الألوان والصوت</small>
          </div>
          <button className="ms-round-btn" onClick={props.onClose}>
            <X size={16} />
          </button>
        </header>

        <div className="ms-modal-body ms-insp-stack">
          <div className="ms-split-2">
            <label className="ms-field-sm">
              <span>الدقة (Resolution)</span>
              <select value={resolution} onChange={(e) => setResolution(e.target.value as typeof resolution)}>
                <option value="720p">HD 720p</option>
                <option value="1080p">Full HD 1080p</option>
                <option value="1440p">QHD 1440p (2K)</option>
                <option value="4k">Ultra HD 4K</option>
              </select>
            </label>
            <label className="ms-field-sm">
              <span>نسبة العرض (Aspect)</span>
              <select value={aspect} onChange={(e) => setAspect(e.target.value as typeof aspect)}>
                <option value="16:9">16:9 (أفقي سينمائي)</option>
                <option value="9:16">9:16 (طولي شورتس/ريلز)</option>
                <option value="1:1">1:1 (مربع)</option>
              </select>
            </label>
            <label className="ms-field-sm">
              <span>الإطارات (FPS)</span>
              <select value={fps} onChange={(e) => setFps(Number(e.target.value) as 24 | 30 | 60)}>
                <option value={24}>24 fps (سينمائي)</option>
                <option value={30}>30 fps (قياسي)</option>
                <option value={60}>60 fps (حركة سلسة)</option>
              </select>
            </label>
            <label className="ms-field-sm">
              <span>نطاق التصدير</span>
              <select value={range} onChange={(e) => setRange(e.target.value as typeof range)}>
                <option value="full">كامل المشروع (0 — {props.scenario.duration}ث)</option>
                <option value="shot">
                  اللقطة الحالية ({props.activeShot.title}: {props.activeShot.start.toFixed(1)} —{" "}
                  {(props.activeShot.start + props.activeShot.duration).toFixed(1)}ث)
                </option>
                <option value="loop">نطاق التكرار (Loop Range)</option>
              </select>
            </label>
          </div>

          <label className="ms-field-sm">
            <span>المرمّز الفعلي المدعوم في متصفحك (Codec)</span>
            {codecs.length > 0 ? (
              <select value={mimeType} onChange={(e) => setMimeType(e.target.value)}>
                {codecs.map((c) => (
                  <option key={c.mime} value={c.mime}>
                    {c.label}
                  </option>
                ))}
              </select>
            ) : (
              <p className="ms-error">متصفحك الحالي لا يدعم MediaRecorder لتسجيل الفيديو المباشر. استخدم Chrome أو Edge.</p>
            )}
          </label>

          {props.recording ? (
            <div className="ms-progress-box">
              <div className="ms-progress-bar">
                <i style={{ width: `${props.progress}%` }} />
              </div>
              <span>جارٍ تصدير الفيديو… {props.progress}% (أبقِ التبويب مفتوحًا)</span>
            </div>
          ) : null}

          <div className="ms-modal-footer">
            {props.recording ? (
              <button className="ms-btn-danger" onClick={props.onCancelExport}>
                إلغاء التصدير
              </button>
            ) : (
              <button
                className="ms-btn-primary"
                disabled={codecs.length === 0}
                onClick={() => props.onStartExport({ resolution, aspect, fps, range, mimeType })}
              >
                <Video size={14} /> بدء تصدير الفيديو
              </button>
            )}
            <button className="ms-btn-outline" onClick={props.onDownloadJson}>
              <Download size={14} /> تنزيل ملف المشروع JSON
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

export function ProjectsModal(props: {
  open: boolean;
  localProjects: LocalProjectRecord[];
  cloudProjects: { id: number | string; title: string; scenario: string; updatedAt: string }[];
  onClose: () => void;
  onNewBlank: () => void;
  onLoadScenarioJson: (raw: string) => void;
  onDeleteLocal: (id: string) => void;
  onOpenScriptModal: () => void;
}) {
  if (!props.open) return null;

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        props.onLoadScenarioJson(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  return (
    <div className="ms-modal-backdrop" onClick={props.onClose}>
      <section className="ms-modal" dir="rtl" onClick={(e) => e.stopPropagation()}>
        <header className="ms-modal-head">
          <div>
            <h2>إدارة المشاريع والاستيراد</h2>
            <small>تُحفظ المشاريع محليًا في المتصفح (IndexedDB) وسحابيًا عند تسجيل الدخول</small>
          </div>
          <button className="ms-round-btn" onClick={props.onClose}>
            <X size={16} />
          </button>
        </header>

        <div className="ms-modal-body ms-insp-stack">
          <div className="ms-btn-row">
            <button className="ms-btn-primary" onClick={props.onNewBlank}>
              <Plus size={14} /> مشروع جديد فارغ
            </button>
            <label className="ms-btn-outline" style={{ cursor: "pointer" }}>
              <Upload size={14} /> استيراد ملف JSON
              <input type="file" accept=".json,application/json" hidden onChange={handleFileImport} />
            </label>
            <button className="ms-btn-outline" onClick={props.onOpenScriptModal}>
              <Code2 size={14} /> محرر السيناريو البرمجي
            </button>
          </div>

          <div className="ms-insp-box">
            <span className="ms-box-title">
              <FolderOpen size={13} /> المشاريع المحفوظة محليًا ({props.localProjects.length})
            </span>
            {props.localProjects.length === 0 ? (
              <p className="ms-hint-box">لا توجد مشاريع محلية محفوظة بعد. اضغط «حفظ» من الشريط العلوي لحفظ مشروعك.</p>
            ) : (
              <div className="ms-proj-list">
                {props.localProjects.map((p) => (
                  <div key={p.id} className="ms-proj-row">
                    <button
                      className="ms-proj-open"
                      onClick={() => props.onLoadScenarioJson(JSON.stringify(p.scenario))}
                    >
                      <strong>{p.title}</strong>
                      <small>{new Date(p.updatedAt).toLocaleString("ar-EG")}</small>
                    </button>
                    <button className="danger" onClick={() => props.onDeleteLocal(p.id)} title="حذف">
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {props.cloudProjects.length > 0 ? (
            <div className="ms-insp-box">
              <span className="ms-box-title">
                <Film size={13} /> المشاريع السحابية / الخادم ({props.cloudProjects.length})
              </span>
              <div className="ms-proj-list">
                {props.cloudProjects.map((p) => (
                  <div key={String(p.id)} className="ms-proj-row">
                    <button className="ms-proj-open" onClick={() => props.onLoadScenarioJson(p.scenario)}>
                      <strong>{p.title}</strong>
                      <small>{p.updatedAt.slice(0, 16).replace("T", " ")}</small>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </section>
    </div>
  );
}

export function SettingsModal(props: {
  open: boolean;
  scenario: MotionScenario;
  onClose: () => void;
  onApply: (patch: {
    title: string;
    duration: number;
    environment: EnvironmentId;
    timeOfDay: TimeOfDayId;
    weather: WeatherId;
    settings: ProjectSettings;
  }) => void;
}) {
  const envDef = ENVIRONMENTS[props.scenario.environment];
  const [title, setTitle] = useState(props.scenario.title);
  const [duration, setDuration] = useState(props.scenario.duration);
  const [environment, setEnvironment] = useState<EnvironmentId>(props.scenario.environment);
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDayId>(props.scenario.timeOfDay ?? envDef.time);
  const [weather, setWeather] = useState<WeatherId>(props.scenario.weather ?? envDef.weather);
  const [settings, setSettings] = useState<ProjectSettings>(
    props.scenario.settings ?? {
      fps: 30,
      aspect: "16:9",
      quality: "preview",
      loopEnabled: false,
      loopStart: 0,
      loopEnd: props.scenario.duration,
      showGrid: false,
      showGizmos: true,
    },
  );

  if (!props.open) return null;

  return (
    <div className="ms-modal-backdrop" onClick={props.onClose}>
      <section className="ms-modal" dir="rtl" onClick={(e) => e.stopPropagation()}>
        <header className="ms-modal-head">
          <div>
            <h2>
              <Settings size={15} /> إعدادات المشروع والعرض
            </h2>
          </div>
          <button className="ms-round-btn" onClick={props.onClose}>
            <X size={16} />
          </button>
        </header>
        <div className="ms-modal-body ms-insp-stack">
          <label className="ms-field-sm">
            <span>عنوان المشروع</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} />
          </label>
          <div className="ms-split-2">
            <label className="ms-field-sm">
              <span>المدة الكلية (ثانية)</span>
              <input
                type="number"
                min={4}
                max={240}
                value={duration}
                onChange={(e) => setDuration(Math.max(4, Math.min(240, Number(e.target.value))))}
              />
            </label>
            <label className="ms-field-sm">
              <span>البيئة</span>
              <select value={environment} onChange={(e) => setEnvironment(e.target.value as EnvironmentId)}>
                {Object.values(ENVIRONMENTS).map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="ms-field-sm">
              <span>وقت اليوم</span>
              <select value={timeOfDay} onChange={(e) => setTimeOfDay(e.target.value as TimeOfDayId)}>
                {Object.entries(TIMES_OF_DAY).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <label className="ms-field-sm">
              <span>الطقس</span>
              <select value={weather} onChange={(e) => setWeather(e.target.value as WeatherId)}>
                {Object.entries(WEATHERS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <label className="ms-field-sm">
              <span>معدل الإطارات (FPS)</span>
              <select
                value={settings.fps}
                onChange={(e) => setSettings({ ...settings, fps: Number(e.target.value) as 24 | 30 | 60 })}
              >
                <option value={24}>24 fps</option>
                <option value={30}>30 fps</option>
                <option value={60}>60 fps</option>
              </select>
            </label>
            <label className="ms-field-sm">
              <span>نسبة العرض</span>
              <select
                value={settings.aspect}
                onChange={(e) => setSettings({ ...settings, aspect: e.target.value as "16:9" | "9:16" | "1:1" })}
              >
                <option value="16:9">16:9</option>
                <option value="9:16">9:16</option>
                <option value="1:1">1:1</option>
              </select>
            </label>
            <label className="ms-field-sm">
              <span>جودة العرض</span>
              <select
                value={settings.quality}
                onChange={(e) => setSettings({ ...settings, quality: e.target.value as "preview" | "final" })}
              >
                <option value="preview">معاينة سريعة (Preview)</option>
                <option value="final">دقة عالية (Final)</option>
              </select>
            </label>
            <label className="ms-field-sm">
              <span>بداية/نهاية التكرار</span>
              <div className="ms-inline-pair">
                <input
                  type="number"
                  step={0.5}
                  min={0}
                  max={duration}
                  value={settings.loopStart}
                  onChange={(e) => setSettings({ ...settings, loopStart: Number(e.target.value) })}
                />
                <input
                  type="number"
                  step={0.5}
                  min={0}
                  max={duration}
                  value={settings.loopEnd}
                  onChange={(e) => setSettings({ ...settings, loopEnd: Number(e.target.value) })}
                />
              </div>
            </label>
          </div>
          <div className="ms-modal-footer">
            <button
              className="ms-btn-primary"
              onClick={() => {
                props.onApply({ title: title.trim() || props.scenario.title, duration, environment, timeOfDay, weather, settings });
                props.onClose();
              }}
            >
              تطبيق الإعدادات
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

export function ScriptAndGuideModal(props: {
  mode: "none" | "script" | "guide";
  scriptText: string;
  scriptError: string;
  sampleJson: string;
  onChangeScript: (val: string) => void;
  onRunScript: () => void;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const guide = useMemo(() => buildMotionDirectorGuide(props.sampleJson), [props.sampleJson]);

  if (props.mode === "none") return null;

  return (
    <div className="ms-modal-backdrop" onClick={props.onClose}>
      <section className="ms-modal ms-modal-wide" dir="rtl" onClick={(e) => e.stopPropagation()}>
        <header className="ms-modal-head">
          <h2>{props.mode === "script" ? "محرر السيناريو (JSON rakan.motion)" : "دليل المخرج والمعرّفات"}</h2>
          <button className="ms-round-btn" onClick={props.onClose}>
            <X size={16} />
          </button>
        </header>
        <div className="ms-modal-body ms-insp-stack">
          {props.mode === "script" ? (
            <>
              <textarea
                className="ms-code"
                dir="ltr"
                value={props.scriptText}
                onChange={(e) => props.onChangeScript(e.target.value)}
              />
              {props.scriptError ? <p className="ms-error">{props.scriptError}</p> : null}
              <div className="ms-modal-footer">
                <button className="ms-btn-primary" onClick={props.onRunScript}>
                  تحقق وتشغيل السيناريو
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="ms-btn-row">
                <button
                  className="ms-btn-primary"
                  onClick={() => {
                    void navigator.clipboard.writeText(guide);
                    setCopied(true);
                    window.setTimeout(() => setCopied(false), 1800);
                  }}
                >
                  {copied ? <Check size={14} /> : <Copy size={14} />}
                  <span>{copied ? "تم النسخ" : "نسخ الدليل كاملًا"}</span>
                </button>
              </div>
              <pre className="ms-guide-pre">{guide}</pre>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
