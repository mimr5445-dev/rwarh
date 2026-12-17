"use client";

import { useEffect, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Bookmark,
  Copy,
  Eye,
  EyeOff,
  Layers,
  Lock,
  Palette,
  Plus,
  RotateCcw,
  Save,
  Sliders,
  Trash2,
  Unlock,
  X,
} from "lucide-react";
import {
  defaultColorGrade,
  defaultLayers,
  defaultLightsPreset,
  defaultPostProcess,
  type BlendModeType,
  type ColorGradeSettings,
  type ColorWheelValues,
  type LayerSpec,
  type LutPresetId,
  type PostProcessSettings,
  type ShotDefinition,
  type ToneMappingType,
} from "@/motion/schema";
import { listLookPresets, saveLookPreset, type LookPresetRecord } from "@/motion/storage";

const LUT_CARDS: { id: LutPresetId; label: string }[] = [
  { id: "none", label: "محايد (Natural)" },
  { id: "cinematic", label: "سينمائي (Teal/Orange)" },
  { id: "filmic", label: "فيلمي كلاسيكي" },
  { id: "warm", label: "دافئ ذهبي" },
  { id: "cold", label: "بارد جليدي" },
  { id: "documentary", label: "وثائقي متزن" },
  { id: "night", label: "ليلي داكن" },
  { id: "high_contrast", label: "تباين عالٍ" },
  { id: "desaturated", label: "ألوان باهتة" },
];

function ColorWheelPad(props: {
  label: string;
  value: ColorWheelValues;
  onChange: (next: ColorWheelValues) => void;
}) {
  const handlePick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = (e.clientX - cx) / (rect.width / 2);
    const dy = (e.clientY - cy) / (rect.height / 2);
    const mag = Math.min(1, Math.hypot(dx, dy));
    const angle = Math.atan2(dy, dx);
    const r = Number((Math.cos(angle) * mag * 0.55).toFixed(2));
    const g = Number((Math.cos(angle - (2 * Math.PI) / 3) * mag * 0.55).toFixed(2));
    const b = Number((Math.cos(angle + (2 * Math.PI) / 3) * mag * 0.55).toFixed(2));
    props.onChange({ r, g, b });
  };

  return (
    <div className="ms-wheel-card">
      <div className="ms-wheel-head">
        <span>{props.label}</span>
        <button onClick={() => props.onChange({ r: 0, g: 0, b: 0 })} title="إعادة ضبط">
          <RotateCcw size={11} />
        </button>
      </div>
      <div
        className="ms-wheel-circle"
        onClick={handlePick}
        title="اضغط لاختيار اتجاه اللون"
      >
        <span
          className="ms-wheel-dot"
          style={{
            transform: `translate(${props.value.r * 36}px, ${props.value.b * 36}px)`,
          }}
        />
      </div>
      <small className="latin">
        R:{props.value.r.toFixed(2)} G:{props.value.g.toFixed(2)} B:{props.value.b.toFixed(2)}
      </small>
    </div>
  );
}

export interface ShotLookBundle {
  colorGrading: ColorGradeSettings;
  postProcessing: PostProcessSettings;
  layers: LayerSpec[];
  lighting: ShotDefinition["lighting"];
}

interface LayerCompositingModalProps {
  open: boolean;
  shot: ShotDefinition;
  copiedLook: ShotLookBundle | null;
  onClose: () => void;
  onUpdateShot: (next: ShotDefinition) => void;
  onCopyLook: () => void;
  onPasteLook: () => void;
  onApplyLookToAll: () => void;
}

export function LayerCompositingModal(props: LayerCompositingModalProps) {
  const [studioTab, setStudioTab] = useState<"layers" | "color" | "post">("layers");
  const [selectedLayerId, setSelectedLayerId] = useState<string>(props.shot.layers[0]?.id ?? "");
  const [presetName, setPresetName] = useState("");
  const [savedLooks, setSavedLooks] = useState<LookPresetRecord[]>([]);

  useEffect(() => {
    if (!props.open) return;
    let cancelled = false;
    void listLookPresets().then((rows) => {
      if (!cancelled) setSavedLooks(rows);
    });
    return () => {
      cancelled = true;
    };
  }, [props.open]);

  if (!props.open) return null;

  const { shot } = props;
  const sortedLayers = [...shot.layers].sort((a, b) => b.order - a.order);
  const selectedLayer = shot.layers.find((l) => l.id === selectedLayerId) ?? sortedLayers[0] ?? null;

  const updateLayer = (id: string, patch: Partial<LayerSpec>) => {
    props.onUpdateShot({
      ...shot,
      layers: shot.layers.map((l) => (l.id === id ? { ...l, ...patch } : l)),
    });
  };

  const moveLayer = (id: string, dir: -1 | 1) => {
    const ordered = [...shot.layers].sort((a, b) => b.order - a.order);
    const idx = ordered.findIndex((l) => l.id === id);
    const swapIdx = idx + dir;
    if (idx < 0 || swapIdx < 0 || swapIdx >= ordered.length) return;
    const next = [...ordered];
    [next[idx], next[swapIdx]] = [next[swapIdx], next[idx]];
    const normalized = next.map((l, i) => ({ ...l, order: next.length - 1 - i }));
    props.onUpdateShot({ ...shot, layers: normalized });
  };

  const addOverlayLayer = (kind: "titles" | "backdrop") => {
    const id = `lyr_${Date.now().toString(36)}`;
    const maxOrder = Math.max(0, ...shot.layers.map((l) => l.order));
    const added: LayerSpec = {
      id,
      name: kind === "titles" ? "عنوان إضافي للّقطة" : "خلفية لونية مستقلة",
      kind,
      visible: true,
      locked: false,
      opacity: kind === "titles" ? 1 : 0.45,
      blendMode: "normal",
      order: maxOrder + 1,
      transform: { x: 0, y: 0, scale: 1, rotation: 0 },
      crop: { top: 0, right: 0, bottom: 0, left: 0 },
      maskShape: "none",
      ...(kind === "titles" ? { titleText: "نص اللقطة", titleColor: "#f3efe8" } : { backdropColorA: "#162030", backdropColorB: "#07090d" }),
    };
    props.onUpdateShot({ ...shot, layers: [...shot.layers, added] });
    setSelectedLayerId(id);
  };

  const updateGrade = (patch: Partial<ColorGradeSettings>) => {
    props.onUpdateShot({
      ...shot,
      colorGrading: { ...shot.colorGrading, ...patch },
    });
  };

  const updatePost = (patch: Partial<PostProcessSettings>) => {
    props.onUpdateShot({
      ...shot,
      postProcessing: { ...shot.postProcessing, ...patch },
    });
  };

  const handleSaveLookPreset = async () => {
    const name = presetName.trim();
    if (!name) return;
    const rec: LookPresetRecord = {
      id: `look_${Date.now().toString(36)}`,
      name,
      colorGrading: shot.colorGrading,
      shotTemplate: shot,
      updatedAt: new Date().toISOString(),
    };
    await saveLookPreset(rec);
    setPresetName("");
    setSavedLooks(await listLookPresets());
  };

  const resetCurrentShot = () => {
    props.onUpdateShot({
      ...shot,
      colorGrading: defaultColorGrade("none"),
      postProcessing: defaultPostProcess(),
      layers: defaultLayers(),
      lighting: defaultLightsPreset("studio"),
    });
  };

  return (
    <div className="ms-modal-backdrop" onClick={props.onClose}>
      <section className="ms-modal ms-modal-wide" dir="rtl" onClick={(e) => e.stopPropagation()}>
        <header className="ms-modal-head">
          <div>
            <h2>استوديو الطبقات ومعالجة الألوان — {shot.title}</h2>
            <small>جميع التعديلات هنا مستقلة تمامًا ومحصورة في هذه اللقطة فقط ({shot.id})</small>
          </div>
          <div className="ms-modal-actions">
            <button className="ms-btn-sm" onClick={props.onCopyLook}>
              <Copy size={13} /> نسخ المظهر
            </button>
            <button className="ms-btn-sm" disabled={!props.copiedLook} onClick={props.onPasteLook}>
              لصق على هذه اللقطة
            </button>
            <button className="ms-btn-sm" onClick={props.onApplyLookToAll}>
              تطبيق على كل اللقطات
            </button>
            <button className="ms-btn-sm danger" onClick={resetCurrentShot}>
              <RotateCcw size={13} /> إعادة ضبط اللقطة
            </button>
            <button className="ms-round-btn" onClick={props.onClose} aria-label="إغلاق">
              <X size={16} />
            </button>
          </div>
        </header>

        <div className="ms-studio-tabs">
          <button className={studioTab === "layers" ? "active" : ""} onClick={() => setStudioTab("layers")}>
            <Layers size={14} /> إدارة الطبقات ({shot.layers.length})
          </button>
          <button className={studioTab === "color" ? "active" : ""} onClick={() => setStudioTab("color")}>
            <Palette size={14} /> تدرج الألوان (Color Grading)
          </button>
          <button className={studioTab === "post" ? "active" : ""} onClick={() => setStudioTab("post")}>
            <Sliders size={14} /> المؤثرات اللاحقة (Post-Processing)
          </button>
        </div>

        <div className="ms-modal-body">
          {studioTab === "layers" ? (
            <div className="ms-split-2">
              <div className="ms-insp-box">
                <div className="ms-insp-row-head">
                  <strong>ترتيب الطبقات (أعلى إلى أسفل)</strong>
                  <div className="ms-btn-grid">
                    <button className="ms-btn-sm" onClick={() => addOverlayLayer("titles")}>
                      <Plus size={12} /> طبقة نص
                    </button>
                    <button className="ms-btn-sm" onClick={() => addOverlayLayer("backdrop")}>
                      <Plus size={12} /> خلفية
                    </button>
                  </div>
                </div>
                <div className="ms-layer-stack">
                  {sortedLayers.map((lyr) => (
                    <div
                      key={lyr.id}
                      className={`ms-layer-row ${selectedLayer?.id === lyr.id ? "active" : ""}`}
                      onClick={() => setSelectedLayerId(lyr.id)}
                    >
                      <span className="ms-layer-name">{lyr.name}</span>
                      <div className="ms-icon-group" onClick={(e) => e.stopPropagation()}>
                        <button onClick={() => moveLayer(lyr.id, -1)} title="أعلى">
                          <ArrowUp size={12} />
                        </button>
                        <button onClick={() => moveLayer(lyr.id, 1)} title="أسفل">
                          <ArrowDown size={12} />
                        </button>
                        <button onClick={() => updateLayer(lyr.id, { visible: !lyr.visible })}>
                          {lyr.visible ? <Eye size={13} /> : <EyeOff size={13} />}
                        </button>
                        <button onClick={() => updateLayer(lyr.id, { locked: !lyr.locked })}>
                          {lyr.locked ? <Lock size={13} /> : <Unlock size={13} />}
                        </button>
                        {shot.layers.length > 2 ? (
                          <button
                            className="danger"
                            onClick={() =>
                              props.onUpdateShot({
                                ...shot,
                                layers: shot.layers.filter((x) => x.id !== lyr.id),
                              })
                            }
                          >
                            <Trash2 size={12} />
                          </button>
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {selectedLayer ? (
                <div className="ms-insp-box">
                  <strong>خصائص الطبقة: {selectedLayer.name}</strong>
                  <label className="ms-field-sm">
                    <span>الاسم</span>
                    <input
                      value={selectedLayer.name}
                      disabled={selectedLayer.locked}
                      onChange={(e) => updateLayer(selectedLayer.id, { name: e.target.value })}
                    />
                  </label>
                  <label className="ms-slider-row">
                    <span>الشفافية ({Math.round(selectedLayer.opacity * 100)}%)</span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      disabled={selectedLayer.locked}
                      value={selectedLayer.opacity}
                      onChange={(e) => updateLayer(selectedLayer.id, { opacity: Number(e.target.value) })}
                    />
                  </label>
                  <label className="ms-field-sm">
                    <span>وضع المزج (Blend)</span>
                    <select
                      disabled={selectedLayer.locked}
                      value={selectedLayer.blendMode}
                      onChange={(e) => updateLayer(selectedLayer.id, { blendMode: e.target.value as BlendModeType })}
                    >
                      <option value="normal">عادي (Normal)</option>
                      <option value="multiply">تضاعف (Multiply)</option>
                      <option value="screen">شاشة (Screen)</option>
                      <option value="overlay">تراكب (Overlay)</option>
                      <option value="add">إضافة ضوئية (Add)</option>
                    </select>
                  </label>
                  <label className="ms-field-sm">
                    <span>قناع الإطار (Mask)</span>
                    <select
                      disabled={selectedLayer.locked}
                      value={selectedLayer.maskShape}
                      onChange={(e) =>
                        updateLayer(selectedLayer.id, { maskShape: e.target.value as LayerSpec["maskShape"] })
                      }
                    >
                      <option value="none">بلا قناع</option>
                      <option value="cinema_235">أشرطة سينما 2.35:1</option>
                      <option value="vignette_frame">إطار ذهبي ناعم</option>
                      <option value="circle">إطار دائري</option>
                    </select>
                  </label>
                  <div className="ms-num-grid">
                    <label>
                      <span>إزاحة X</span>
                      <input
                        type="number"
                        value={selectedLayer.transform.x}
                        onChange={(e) =>
                          updateLayer(selectedLayer.id, {
                            transform: { ...selectedLayer.transform, x: Number(e.target.value) },
                          })
                        }
                      />
                    </label>
                    <label>
                      <span>إزاحة Y</span>
                      <input
                        type="number"
                        value={selectedLayer.transform.y}
                        onChange={(e) =>
                          updateLayer(selectedLayer.id, {
                            transform: { ...selectedLayer.transform, y: Number(e.target.value) },
                          })
                        }
                      />
                    </label>
                    <label>
                      <span>حجم</span>
                      <input
                        type="number"
                        step={0.1}
                        min={0.3}
                        max={2.5}
                        value={selectedLayer.transform.scale}
                        onChange={(e) =>
                          updateLayer(selectedLayer.id, {
                            transform: { ...selectedLayer.transform, scale: Number(e.target.value) },
                          })
                        }
                      />
                    </label>
                  </div>
                  <div className="ms-num-grid">
                    <label>
                      <span>قص أعلى</span>
                      <input
                        type="number"
                        step={0.02}
                        min={0}
                        max={0.4}
                        value={selectedLayer.crop.top}
                        onChange={(e) =>
                          updateLayer(selectedLayer.id, {
                            crop: { ...selectedLayer.crop, top: Number(e.target.value) },
                          })
                        }
                      />
                    </label>
                    <label>
                      <span>قص أسفل</span>
                      <input
                        type="number"
                        step={0.02}
                        min={0}
                        max={0.4}
                        value={selectedLayer.crop.bottom}
                        onChange={(e) =>
                          updateLayer(selectedLayer.id, {
                            crop: { ...selectedLayer.crop, bottom: Number(e.target.value) },
                          })
                        }
                      />
                    </label>
                    <label>
                      <span>دوران°</span>
                      <input
                        type="number"
                        step={5}
                        value={selectedLayer.transform.rotation}
                        onChange={(e) =>
                          updateLayer(selectedLayer.id, {
                            transform: { ...selectedLayer.transform, rotation: Number(e.target.value) },
                          })
                        }
                      />
                    </label>
                  </div>

                  {selectedLayer.kind === "titles" ? (
                    <>
                      <label className="ms-field-sm">
                        <span>عنوان اللقطة</span>
                        <input
                          value={selectedLayer.titleText ?? ""}
                          placeholder="عنوان يظهر على هذه اللقطة فقط…"
                          onChange={(e) => updateLayer(selectedLayer.id, { titleText: e.target.value })}
                        />
                      </label>
                      <label className="ms-color-pick">
                        <span>لون النص</span>
                        <input
                          type="color"
                          value={selectedLayer.titleColor ?? "#f3efe8"}
                          onChange={(e) => updateLayer(selectedLayer.id, { titleColor: e.target.value })}
                        />
                      </label>
                    </>
                  ) : null}

                  {selectedLayer.kind === "backdrop" ? (
                    <div className="ms-inline-pair">
                      <label className="ms-color-pick">
                        <span>لون علوي</span>
                        <input
                          type="color"
                          value={selectedLayer.backdropColorA ?? "#141a24"}
                          onChange={(e) => updateLayer(selectedLayer.id, { backdropColorA: e.target.value })}
                        />
                      </label>
                      <label className="ms-color-pick">
                        <span>لون سفلي</span>
                        <input
                          type="color"
                          value={selectedLayer.backdropColorB ?? "#07090d"}
                          onChange={(e) => updateLayer(selectedLayer.id, { backdropColorB: e.target.value })}
                        />
                      </label>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}

          {studioTab === "color" ? (
            <div className="ms-insp-stack">
              <div className="ms-insp-box">
                <span className="ms-box-title">قوالب الألوان السينمائية (LUTs)</span>
                <div className="ms-mini-chips">
                  {LUT_CARDS.map((lut) => (
                    <button
                      key={lut.id}
                      className={shot.colorGrading.lut === lut.id ? "active" : ""}
                      onClick={() => updateGrade({ lut: lut.id })}
                    >
                      {lut.label}
                    </button>
                  ))}
                </div>
                <div className="ms-inline-pair" style={{ marginTop: 8 }}>
                  <input
                    className="ms-input-sm"
                    value={presetName}
                    onChange={(e) => setPresetName(e.target.value)}
                    placeholder="اسم المظهر لحفظه كقالب…"
                  />
                  <button className="ms-btn-sm accent" onClick={() => void handleSaveLookPreset()}>
                    <Save size={12} /> حفظ المظهر
                  </button>
                </div>
                {savedLooks.length > 0 ? (
                  <div className="ms-mini-chips" style={{ marginTop: 6 }}>
                    {savedLooks.map((rec) => (
                      <button
                        key={rec.id}
                        onClick={() => props.onUpdateShot({ ...shot, colorGrading: rec.colorGrading })}
                      >
                        <Bookmark size={11} /> {rec.name}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>

              <div className="ms-split-2">
                <div className="ms-insp-box">
                  <span className="ms-box-title">الضبط الأساسي والمنحنى (Exposure & Tone)</span>
                  {(
                    [
                      ["exposure", "التعريض Exposure", -2, 2, 0.05],
                      ["contrast", "التباين Contrast", -0.8, 0.8, 0.02],
                      ["highlights", "الإضاءات Highlights", -1, 1, 0.05],
                      ["shadows", "الظلال Shadows", -1, 1, 0.05],
                      ["whites", "البياض Whites", -1, 1, 0.05],
                      ["blacks", "السواد Blacks", -1, 1, 0.05],
                      ["curveMid", "منحنى النغمة S-Curve", -0.5, 0.5, 0.02],
                    ] as const
                  ).map(([key, lbl, min, max, step]) => (
                    <label key={key} className="ms-slider-row">
                      <span>
                        {lbl} ({shot.colorGrading[key].toFixed(2)})
                      </span>
                      <input
                        type="range"
                        min={min}
                        max={max}
                        step={step}
                        value={shot.colorGrading[key]}
                        onChange={(e) => updateGrade({ [key]: Number(e.target.value) })}
                      />
                    </label>
                  ))}
                </div>

                <div className="ms-insp-box">
                  <span className="ms-box-title">الألوان والحرارة (Color & Saturation)</span>
                  {(
                    [
                      ["saturation", "التشبع Saturation", 0, 2, 0.05],
                      ["vibrance", "الحيوية Vibrance", -1, 1, 0.05],
                      ["temperature", "الحرارة Temperature", -1, 1, 0.05],
                      ["tint", "الصبغة Tint", -1, 1, 0.05],
                      ["gamma", "الجاما Gamma", 0.5, 2, 0.05],
                      ["hue", "تدرج اللون Hue°", -180, 180, 2],
                    ] as const
                  ).map(([key, lbl, min, max, step]) => (
                    <label key={key} className="ms-slider-row">
                      <span>
                        {lbl} ({shot.colorGrading[key].toFixed(2)})
                      </span>
                      <input
                        type="range"
                        min={min}
                        max={max}
                        step={step}
                        value={shot.colorGrading[key]}
                        onChange={(e) => updateGrade({ [key]: Number(e.target.value) })}
                      />
                    </label>
                  ))}
                </div>
              </div>

              <div className="ms-insp-box">
                <span className="ms-box-title">عجلات الألوان (Color Wheels: Lift / Gamma / Gain)</span>
                <div className="ms-wheels-grid">
                  <ColorWheelPad
                    label="Lift (الظلال)"
                    value={shot.colorGrading.lift}
                    onChange={(lift) => updateGrade({ lift })}
                  />
                  <ColorWheelPad
                    label="Gamma (الوسط)"
                    value={shot.colorGrading.gammaWheel}
                    onChange={(gammaWheel) => updateGrade({ gammaWheel })}
                  />
                  <ColorWheelPad
                    label="Gain (الإضاءات)"
                    value={shot.colorGrading.gain}
                    onChange={(gain) => updateGrade({ gain })}
                  />
                </div>
              </div>
            </div>
          ) : null}

          {studioTab === "post" ? (
            <div className="ms-split-2">
              <div className="ms-insp-box">
                <span className="ms-box-title">توهج وعدسة (Bloom, DOF & Tone)</span>
                <label className="ms-field-sm">
                  <span>Tone Mapping</span>
                  <select
                    value={shot.postProcessing.toneMapping}
                    onChange={(e) => updatePost({ toneMapping: e.target.value as ToneMappingType })}
                  >
                    <option value="aces">ACES Filmic (سينمائي)</option>
                    <option value="reinhard">Reinhard (متوازن)</option>
                    <option value="cineon">Cineon (فيلمي)</option>
                    <option value="linear">Linear (خطي خام)</option>
                  </select>
                </label>
                <label className="ms-check-inline">
                  <input
                    type="checkbox"
                    checked={shot.postProcessing.colorCorrection}
                    onChange={(e) => updatePost({ colorCorrection: e.target.checked })}
                  />
                  <span>تفعيل معالجة الألوان لهذه اللقطة</span>
                </label>
                <label className="ms-check-inline">
                  <input
                    type="checkbox"
                    checked={shot.postProcessing.bloom}
                    onChange={(e) => updatePost({ bloom: e.target.checked })}
                  />
                  <span>تفعيل التوهج (Bloom)</span>
                </label>
                <label className="ms-slider-row">
                  <span>قوة Bloom ({shot.postProcessing.bloomStrength.toFixed(2)})</span>
                  <input
                    type="range"
                    min={0}
                    max={1.5}
                    step={0.05}
                    value={shot.postProcessing.bloomStrength}
                    onChange={(e) => updatePost({ bloomStrength: Number(e.target.value) })}
                  />
                </label>
                <label className="ms-check-inline">
                  <input
                    type="checkbox"
                    checked={shot.postProcessing.dof}
                    onChange={(e) => updatePost({ dof: e.target.checked })}
                  />
                  <span>عمق الميدان (Depth of Field)</span>
                </label>
                <label className="ms-slider-row">
                  <span>مسافة التركيز ({shot.postProcessing.dofFocus.toFixed(1)}م)</span>
                  <input
                    type="range"
                    min={1.5}
                    max={25}
                    step={0.5}
                    value={shot.postProcessing.dofFocus}
                    onChange={(e) => updatePost({ dofFocus: Number(e.target.value) })}
                  />
                </label>
              </div>

              <div className="ms-insp-box">
                <span className="ms-box-title">تأثيرات الفيلم والضباب (Film & Atmosphere)</span>
                <label className="ms-check-inline">
                  <input
                    type="checkbox"
                    checked={shot.postProcessing.vignette}
                    onChange={(e) => updatePost({ vignette: e.target.checked })}
                  />
                  <span>تعتيم الحواف (Vignette)</span>
                </label>
                <label className="ms-slider-row">
                  <span>قوة Vignette ({shot.postProcessing.vignetteStrength.toFixed(2)})</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={shot.postProcessing.vignetteStrength}
                    onChange={(e) => updatePost({ vignetteStrength: Number(e.target.value) })}
                  />
                </label>
                <label className="ms-check-inline">
                  <input
                    type="checkbox"
                    checked={shot.postProcessing.grain}
                    onChange={(e) => updatePost({ grain: e.target.checked })}
                  />
                  <span>تحبب الفيلم (Film Grain)</span>
                </label>
                <label className="ms-slider-row">
                  <span>قوة Grain ({shot.postProcessing.grainAmount.toFixed(2)})</span>
                  <input
                    type="range"
                    min={0}
                    max={0.25}
                    step={0.01}
                    value={shot.postProcessing.grainAmount}
                    onChange={(e) => updatePost({ grainAmount: Number(e.target.value) })}
                  />
                </label>
                <label className="ms-check-inline">
                  <input
                    type="checkbox"
                    checked={shot.postProcessing.chromaticAberration}
                    onChange={(e) => updatePost({ chromaticAberration: e.target.checked })}
                  />
                  <span>انزياح لوني (Chromatic Aberration)</span>
                </label>
                <label className="ms-check-inline">
                  <input
                    type="checkbox"
                    checked={shot.postProcessing.sharpen}
                    onChange={(e) => updatePost({ sharpen: e.target.checked })}
                  />
                  <span>حدّة الصورة (Sharpen)</span>
                </label>
                <label className="ms-check-inline">
                  <input
                    type="checkbox"
                    checked={shot.postProcessing.fogEnabled}
                    onChange={(e) => updatePost({ fogEnabled: e.target.checked })}
                  />
                  <span>الضباب الجوي (Fog)</span>
                </label>
                <label className="ms-slider-row">
                  <span>كثافة الضباب ({shot.postProcessing.fogDensity.toFixed(3)})</span>
                  <input
                    type="range"
                    min={0}
                    max={0.06}
                    step={0.002}
                    value={shot.postProcessing.fogDensity}
                    onChange={(e) => updatePost({ fogDensity: Number(e.target.value) })}
                  />
                </label>
              </div>
            </div>
          ) : null}
        </div>
      </section>
    </div>
  );
}
