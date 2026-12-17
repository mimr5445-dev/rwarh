"use client";

import { useState } from "react";
import {
  Camera,
  Copy,
  Crosshair,
  Eye,
  EyeOff,
  Flame,
  Layers,
  Lock,
  Plus,
  RotateCcw,
  Sun,
  Trash2,
  Unlock,
} from "lucide-react";
import {
  ANIMATIONS,
  ANIM_CATEGORIES,
  CAMERA_MODES,
  EMOTIONS,
  MATERIALS,
  TIMES_OF_DAY,
  VEHICLES,
  WEATHERS,
  type AnimCategory,
  type AnimClipId,
  type CameraModeId,
  type EmotionId,
  type MaterialPresetId,
  type TimeOfDayId,
  type VehicleAssetId,
  type WeatherId,
} from "@/motion/catalog";
import {
  defaultLightsPreset,
  type BonePoseOverride,
  type CameraKeyframe,
  type CastMember,
  type LightingPresetId,
  type LightSpec,
  type LightType,
  type MotionScenario,
  type ShotDefinition,
  type ShotTransitionType,
} from "@/motion/schema";

type InspectorTab = "object" | "camera" | "lighting" | "shot";

interface InspectorPanelProps {
  scenario: MotionScenario;
  activeShot: ShotDefinition;
  selectedCast: CastMember | null;
  currentTime: number;
  moveSpeed: "walk" | "run" | "sneak" | "crawl";
  onSelectCast: (id: string | null) => void;
  onUpdateMember: (id: string, patch: Partial<CastMember>) => void;
  onDuplicateMember: (id: string) => void;
  onDeleteMember: (id: string) => void;
  onTriggerAnim: (anim: AnimClipId) => void;
  onTriggerEmotion: (emotion: EmotionId) => void;
  onSetMoveSpeed: (speed: "walk" | "run" | "sneak" | "crawl") => void;
  onFireCenter: () => void;
  onUpdateShot: (shot: ShotDefinition) => void;
  onCueCamera: (mode: CameraModeId) => void;
  onAddCameraKeyframe: () => void;
  onJumpToKeyframe: (kf: CameraKeyframe) => void;
  onDeleteKeyframe: (id: string) => void;
  onUpdateEnvMeta: (patch: { timeOfDay?: TimeOfDayId; weather?: WeatherId }) => void;
  onOpenLayerStudio: () => void;
}

export function InspectorPanel(props: InspectorPanelProps) {
  const [tab, setTab] = useState<InspectorTab>("object");
  const [animCat, setAnimCat] = useState<AnimCategory>("move");
  const activeTab: InspectorTab = !props.selectedCast && tab === "object" ? "lighting" : tab;

  const { selectedCast, activeShot } = props;
  const vehicleSpec = selectedCast?.kind === "vehicle" ? VEHICLES[selectedCast.asset as VehicleAssetId] : null;
  const bones: BonePoseOverride = selectedCast?.bones ?? {};

  const updateLight = (lightId: string, patch: Partial<LightSpec>) => {
    props.onUpdateShot({
      ...activeShot,
      lighting: {
        ...activeShot.lighting,
        preset: "custom",
        lights: activeShot.lighting.lights.map((l) => (l.id === lightId ? { ...l, ...patch } : l)),
      },
    });
  };

  const addLight = (type: LightType) => {
    const id = `light_${Date.now().toString(36)}`;
    const names: Record<LightType, string> = {
      ambient: "إضاءة محيطة",
      directional: "ضوء شمس/اتجاهي",
      point: "نقطة ضوء",
      spot: "كاشف موجه",
      area: "ضوء استوديو مسطح",
    };
    const next: LightSpec = {
      id,
      name: names[type],
      type,
      enabled: true,
      color: "#fff1dc",
      temperature: 5200,
      intensity: type === "spot" ? 45 : type === "point" ? 16 : 1.6,
      x: 4,
      y: 7,
      z: 4,
      targetX: 0,
      targetY: 1,
      targetZ: 0,
      distance: 28,
      angle: 38,
      penumbra: 0.5,
      castShadow: type === "directional" || type === "spot",
    };
    props.onUpdateShot({
      ...activeShot,
      lighting: {
        ...activeShot.lighting,
        preset: "custom",
        lights: [...activeShot.lighting.lights, next],
      },
    });
  };

  const removeLight = (lightId: string) => {
    props.onUpdateShot({
      ...activeShot,
      lighting: {
        ...activeShot.lighting,
        preset: "custom",
        lights: activeShot.lighting.lights.filter((l) => l.id !== lightId),
      },
    });
  };

  return (
    <aside className="ms-panel ms-right-panel" aria-label="لوحة الخصائص والمفتش">
      <div className="ms-panel-head">
        <h2>المفتش والإعدادات</h2>
        <button className="ms-btn-xs-accent" onClick={props.onOpenLayerStudio}>
          <Layers size={13} />
          <span>الطبقات والألوان</span>
        </button>
      </div>

      <div className="ms-insp-tabs" role="tablist">
        <button className={activeTab === "object" ? "active" : ""} onClick={() => setTab("object")}>
          العنصر
        </button>
        <button className={activeTab === "camera" ? "active" : ""} onClick={() => setTab("camera")}>
          الكاميرا
        </button>
        <button className={activeTab === "lighting" ? "active" : ""} onClick={() => setTab("lighting")}>
          الإضاءة
        </button>
        <button className={activeTab === "shot" ? "active" : ""} onClick={() => setTab("shot")}>
          اللقطة
        </button>
      </div>

      <div className="ms-panel-scroll">
        {activeTab === "object" ? (
          selectedCast ? (
            <div className="ms-insp-stack">
              <div className="ms-insp-box">
                <div className="ms-insp-row-head">
                  <strong>{selectedCast.label ?? selectedCast.id}</strong>
                  <div className="ms-icon-group">
                    <button
                      onClick={() =>
                        props.onUpdateMember(selectedCast.id, { visible: selectedCast.visible === false })
                      }
                      title={selectedCast.visible === false ? "إظهار" : "إخفاء"}
                    >
                      {selectedCast.visible === false ? <EyeOff size={14} /> : <Eye size={14} />}
                    </button>
                    <button
                      onClick={() => props.onUpdateMember(selectedCast.id, { locked: !selectedCast.locked })}
                      title={selectedCast.locked ? "إلغاء القفل" : "قفل"}
                    >
                      {selectedCast.locked ? <Lock size={14} /> : <Unlock size={14} />}
                    </button>
                    <button onClick={() => props.onDuplicateMember(selectedCast.id)} title="نسخ العنصر">
                      <Copy size={14} />
                    </button>
                    <button
                      className="danger"
                      onClick={() => props.onDeleteMember(selectedCast.id)}
                      title="حذف من المشهد"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
                <label className="ms-field-sm">
                  <span>التسمية</span>
                  <input
                    value={selectedCast.label ?? ""}
                    onChange={(e) => props.onUpdateMember(selectedCast.id, { label: e.target.value })}
                    placeholder={selectedCast.id}
                  />
                </label>
              </div>

              <div className="ms-insp-box">
                <span className="ms-box-title">الموقع والتحويل (3D Transform)</span>
                <div className="ms-num-grid">
                  <label>
                    <span>X</span>
                    <input
                      type="number"
                      step={0.2}
                      value={selectedCast.x}
                      disabled={selectedCast.locked}
                      onChange={(e) => props.onUpdateMember(selectedCast.id, { x: Number(e.target.value) })}
                    />
                  </label>
                  <label>
                    <span>Y</span>
                    <input
                      type="number"
                      step={0.2}
                      value={selectedCast.y ?? (vehicleSpec?.flying ? 5.2 : 0)}
                      disabled={selectedCast.locked}
                      onChange={(e) => props.onUpdateMember(selectedCast.id, { y: Number(e.target.value) })}
                    />
                  </label>
                  <label>
                    <span>Z</span>
                    <input
                      type="number"
                      step={0.2}
                      value={selectedCast.z}
                      disabled={selectedCast.locked}
                      onChange={(e) => props.onUpdateMember(selectedCast.id, { z: Number(e.target.value) })}
                    />
                  </label>
                </div>
                <label className="ms-slider-row">
                  <span>الدوران ({selectedCast.facing ?? 0}°)</span>
                  <input
                    type="range"
                    min={-180}
                    max={180}
                    step={5}
                    value={selectedCast.facing ?? 0}
                    disabled={selectedCast.locked}
                    onChange={(e) => props.onUpdateMember(selectedCast.id, { facing: Number(e.target.value) })}
                  />
                </label>
                <label className="ms-slider-row">
                  <span>الحجم ({(selectedCast.scale ?? 1).toFixed(2)}×)</span>
                  <input
                    type="range"
                    min={0.5}
                    max={2.2}
                    step={0.05}
                    value={selectedCast.scale ?? 1}
                    disabled={selectedCast.locked}
                    onChange={(e) => props.onUpdateMember(selectedCast.id, { scale: Number(e.target.value) })}
                  />
                </label>
                <label className="ms-field-sm">
                  <span>الخامة</span>
                  <select
                    value={selectedCast.material ?? "default"}
                    onChange={(e) =>
                      props.onUpdateMember(selectedCast.id, { material: e.target.value as MaterialPresetId })
                    }
                  >
                    {Object.values(MATERIALS).map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {selectedCast.kind === "character" ? (
                <>
                  <div className="ms-insp-box">
                    <span className="ms-box-title">المشاعر والحركات</span>
                    <div className="ms-mini-chips">
                      {(Object.keys(EMOTIONS) as EmotionId[]).map((em) => (
                        <button
                          key={em}
                          className={selectedCast.emotion === em ? "active" : ""}
                          onClick={() => props.onTriggerEmotion(em)}
                        >
                          {EMOTIONS[em].name}
                        </button>
                      ))}
                    </div>
                    <div className="ms-filter-row" style={{ marginTop: 6 }}>
                      {(Object.keys(ANIM_CATEGORIES) as AnimCategory[]).map((cat) => (
                        <button
                          key={cat}
                          className={animCat === cat ? "active" : ""}
                          onClick={() => setAnimCat(cat)}
                        >
                          {ANIM_CATEGORIES[cat]}
                        </button>
                      ))}
                    </div>
                    <div className="ms-mini-chips">
                      {animCat === "move"
                        ? (["walk", "run", "sneak", "crawl"] as const).map((sp) => (
                            <button
                              key={sp}
                              className={props.moveSpeed === sp ? "active" : ""}
                              onClick={() => props.onSetMoveSpeed(sp)}
                            >
                              {ANIMATIONS[sp].name}
                            </button>
                          ))
                        : null}
                      {Object.values(ANIMATIONS)
                        .filter((a) => a.category === animCat && !["walk", "run", "sneak", "crawl"].includes(a.id))
                        .map((a) => (
                          <button key={a.id} onClick={() => props.onTriggerAnim(a.id as AnimClipId)}>
                            {a.name}
                          </button>
                        ))}
                    </div>
                  </div>

                  <div className="ms-insp-box">
                    <div className="ms-insp-row-head">
                      <span className="ms-box-title">تحكم المفاصل اليدوي (Rig)</span>
                      <button
                        className="ms-link-sm"
                        onClick={() =>
                          props.onUpdateMember(selectedCast.id, {
                            bones: { headYaw: 0, headPitch: 0, torsoLean: 0, armRaise: 0 },
                          })
                        }
                      >
                        <RotateCcw size={12} /> تصفير
                      </button>
                    </div>
                    <label className="ms-slider-row">
                      <span>التفات الرأس ({bones.headYaw ?? 0}°)</span>
                      <input
                        type="range"
                        min={-60}
                        max={60}
                        value={bones.headYaw ?? 0}
                        onChange={(e) =>
                          props.onUpdateMember(selectedCast.id, {
                            bones: { ...bones, headYaw: Number(e.target.value) },
                          })
                        }
                      />
                    </label>
                    <label className="ms-slider-row">
                      <span>ميل الرأس ({bones.headPitch ?? 0}°)</span>
                      <input
                        type="range"
                        min={-35}
                        max={35}
                        value={bones.headPitch ?? 0}
                        onChange={(e) =>
                          props.onUpdateMember(selectedCast.id, {
                            bones: { ...bones, headPitch: Number(e.target.value) },
                          })
                        }
                      />
                    </label>
                    <label className="ms-slider-row">
                      <span>انحناء الجذع ({bones.torsoLean ?? 0}°)</span>
                      <input
                        type="range"
                        min={-35}
                        max={35}
                        value={bones.torsoLean ?? 0}
                        onChange={(e) =>
                          props.onUpdateMember(selectedCast.id, {
                            bones: { ...bones, torsoLean: Number(e.target.value) },
                          })
                        }
                      />
                    </label>
                    <label className="ms-slider-row">
                      <span>رفع الذراعين ({bones.armRaise ?? 0}°)</span>
                      <input
                        type="range"
                        min={-20}
                        max={120}
                        value={bones.armRaise ?? 0}
                        onChange={(e) =>
                          props.onUpdateMember(selectedCast.id, {
                            bones: { ...bones, armRaise: Number(e.target.value) },
                          })
                        }
                      />
                    </label>
                  </div>
                </>
              ) : null}

              {vehicleSpec ? (
                <div className="ms-insp-box">
                  <span className="ms-box-title">تحكم الآلية</span>
                  <div className="ms-btn-grid">
                    {vehicleSpec.armed ? (
                      <button className="ms-btn-sm danger" onClick={props.onFireCenter}>
                        <Flame size={13} /> إطلاق نحو المركز
                      </button>
                    ) : null}
                    <button className="ms-btn-sm" onClick={() => props.onCueCamera("dolly_track")}>
                      <Crosshair size={13} /> كاميرا مرافقة
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          ) : (
            <div className="ms-insp-box">
              <p className="ms-hint-box">اضغط على أي شخصية أو آلية أو مجسم في المسرح لتعديله، أو اختره من القائمة:</p>
              <div className="ms-mini-chips">
                {props.scenario.cast.map((m) => (
                  <button key={m.id} onClick={() => props.onSelectCast(m.id)}>
                    {m.label ?? m.id}
                  </button>
                ))}
              </div>
            </div>
          )
        ) : null}

        {activeTab === "camera" ? (
          <div className="ms-insp-stack">
            <div className="ms-insp-box">
              <span className="ms-box-title">عدسة اللقطة الحالية ({activeShot.title})</span>
              <label className="ms-field-sm">
                <span>وضع الكاميرا</span>
                <select
                  value={activeShot.camera.mode}
                  onChange={(e) => {
                    const mode = e.target.value as CameraModeId;
                    props.onUpdateShot({ ...activeShot, camera: { ...activeShot.camera, mode } });
                    props.onCueCamera(mode);
                  }}
                >
                  {Object.values(CAMERA_MODES).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="ms-slider-row">
                <span>البعد البؤري ({activeShot.camera.focalLength}mm)</span>
                <input
                  type="range"
                  min={18}
                  max={135}
                  step={1}
                  value={activeShot.camera.focalLength}
                  onChange={(e) =>
                    props.onUpdateShot({
                      ...activeShot,
                      camera: { ...activeShot.camera, focalLength: Number(e.target.value) },
                    })
                  }
                />
              </label>
              <label className="ms-slider-row">
                <span>اهتزاز الكاميرا ({Math.round(activeShot.camera.shake * 100)}%)</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={activeShot.camera.shake}
                  onChange={(e) =>
                    props.onUpdateShot({
                      ...activeShot,
                      camera: { ...activeShot.camera, shake: Number(e.target.value) },
                    })
                  }
                />
              </label>
              <label className="ms-slider-row">
                <span>عمق الميدان DOF ({activeShot.postProcessing.dof ? "مفعّل" : "معطّل"})</span>
                <input
                  type="checkbox"
                  checked={activeShot.postProcessing.dof}
                  onChange={(e) =>
                    props.onUpdateShot({
                      ...activeShot,
                      postProcessing: { ...activeShot.postProcessing, dof: e.target.checked },
                    })
                  }
                />
              </label>
            </div>

            <div className="ms-insp-box">
              <div className="ms-insp-row-head">
                <span className="ms-box-title">مفاتيح حركة الكاميرا ({props.scenario.cameraKeys?.length ?? 0})</span>
                <button className="ms-btn-xs-accent" onClick={props.onAddCameraKeyframe}>
                  <Camera size={12} /> تسجيل مفتاح ({props.currentTime.toFixed(1)}ث)
                </button>
              </div>
              {(props.scenario.cameraKeys ?? []).length === 0 ? (
                <p className="ms-hint-box">حرّك الكاميرا في المسرح ثم اضغط «تسجيل مفتاح» لإنشاء مسار سينمائي ناعم.</p>
              ) : (
                <div className="ms-kf-list">
                  {(props.scenario.cameraKeys ?? []).map((kf) => (
                    <div key={kf.id} className="ms-kf-row">
                      <button className="ms-kf-jump" onClick={() => props.onJumpToKeyframe(kf)}>
                        <span className="latin">{kf.t.toFixed(1)}s</span>
                        <small>{kf.focalLength}mm</small>
                      </button>
                      <button className="danger" onClick={() => props.onDeleteKeyframe(kf.id)}>
                        <Trash2 size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : null}

        {activeTab === "lighting" ? (
          <div className="ms-insp-stack">
            <div className="ms-insp-box">
              <span className="ms-box-title">استوديو الإضاءة — {activeShot.title}</span>
              <label className="ms-field-sm">
                <span>قالب سريع</span>
                <select
                  value={activeShot.lighting.preset}
                  onChange={(e) =>
                    props.onUpdateShot({
                      ...activeShot,
                      lighting: defaultLightsPreset(e.target.value as LightingPresetId),
                    })
                  }
                >
                  <option value="custom">مخصّص</option>
                  <option value="daylight">إضاءة نهارية</option>
                  <option value="sunset">غروب ذهبي</option>
                  <option value="night">ليل سينمائي</option>
                  <option value="studio">استوديو ثلاثي النقاط</option>
                  <option value="dramatic">درامية عالية التباين</option>
                  <option value="backlight">إضاءة خلفية</option>
                  <option value="rainy">أجواء ماطرة</option>
                </select>
              </label>
              <div className="ms-btn-grid">
                <button className="ms-btn-sm" onClick={() => addLight("spot")}>
                  <Plus size={12} /> كاشف
                </button>
                <button className="ms-btn-sm" onClick={() => addLight("point")}>
                  <Plus size={12} /> نقطة
                </button>
                <button className="ms-btn-sm" onClick={() => addLight("directional")}>
                  <Plus size={12} /> شمس
                </button>
                <button className="ms-btn-sm" onClick={() => addLight("area")}>
                  <Plus size={12} /> مسطح
                </button>
              </div>
            </div>

            {activeShot.lighting.lights.map((light) => (
              <div key={light.id} className="ms-insp-box">
                <div className="ms-insp-row-head">
                  <strong>
                    <Sun size={12} /> {light.name}
                  </strong>
                  <div className="ms-icon-group">
                    <button
                      onClick={() => updateLight(light.id, { enabled: !light.enabled })}
                      title={light.enabled ? "إطفاء" : "تشغيل"}
                    >
                      {light.enabled ? <Eye size={13} /> : <EyeOff size={13} />}
                    </button>
                    <button className="danger" onClick={() => removeLight(light.id)}>
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
                <div className="ms-inline-pair">
                  <label className="ms-color-pick">
                    <span>اللون</span>
                    <input
                      type="color"
                      value={light.color}
                      onChange={(e) => updateLight(light.id, { color: e.target.value })}
                    />
                  </label>
                  <label className="ms-check-inline">
                    <input
                      type="checkbox"
                      checked={light.castShadow}
                      onChange={(e) => updateLight(light.id, { castShadow: e.target.checked })}
                    />
                    <span>ظلال</span>
                  </label>
                </div>
                <label className="ms-slider-row">
                  <span>الشدة ({light.intensity.toFixed(1)})</span>
                  <input
                    type="range"
                    min={0}
                    max={light.type === "spot" ? 140 : light.type === "point" ? 45 : 5}
                    step={light.type === "directional" || light.type === "ambient" ? 0.1 : 1}
                    value={light.intensity}
                    onChange={(e) => updateLight(light.id, { intensity: Number(e.target.value) })}
                  />
                </label>
                <label className="ms-slider-row">
                  <span>الحرارة ({light.temperature}K)</span>
                  <input
                    type="range"
                    min={2200}
                    max={9500}
                    step={100}
                    value={light.temperature}
                    onChange={(e) => updateLight(light.id, { temperature: Number(e.target.value) })}
                  />
                </label>
                {light.type !== "ambient" ? (
                  <div className="ms-num-grid">
                    <label>
                      <span>X</span>
                      <input
                        type="number"
                        step={0.5}
                        value={light.x}
                        onChange={(e) => updateLight(light.id, { x: Number(e.target.value) })}
                      />
                    </label>
                    <label>
                      <span>Y</span>
                      <input
                        type="number"
                        step={0.5}
                        value={light.y}
                        onChange={(e) => updateLight(light.id, { y: Number(e.target.value) })}
                      />
                    </label>
                    <label>
                      <span>Z</span>
                      <input
                        type="number"
                        step={0.5}
                        value={light.z}
                        onChange={(e) => updateLight(light.id, { z: Number(e.target.value) })}
                      />
                    </label>
                  </div>
                ) : null}
              </div>
            ))}

            <div className="ms-insp-box">
              <span className="ms-box-title">إعدادات الظلال (Shadows)</span>
              <label className="ms-check-inline">
                <input
                  type="checkbox"
                  checked={activeShot.lighting.shadows.enabled}
                  onChange={(e) =>
                    props.onUpdateShot({
                      ...activeShot,
                      lighting: {
                        ...activeShot.lighting,
                        shadows: { ...activeShot.lighting.shadows, enabled: e.target.checked },
                      },
                    })
                  }
                />
                <span>تفعيل الظلال في هذه اللقطة</span>
              </label>
              <label className="ms-check-inline">
                <input
                  type="checkbox"
                  checked={activeShot.lighting.shadows.softShadows}
                  onChange={(e) =>
                    props.onUpdateShot({
                      ...activeShot,
                      lighting: {
                        ...activeShot.lighting,
                        shadows: { ...activeShot.lighting.shadows, softShadows: e.target.checked },
                      },
                    })
                  }
                />
                <span>حواف ظلال ناعمة (Soft Shadows)</span>
              </label>
              <label className="ms-field-sm">
                <span>دقة الظلال</span>
                <select
                  value={activeShot.lighting.shadows.resolution}
                  onChange={(e) =>
                    props.onUpdateShot({
                      ...activeShot,
                      lighting: {
                        ...activeShot.lighting,
                        shadows: {
                          ...activeShot.lighting.shadows,
                          resolution: Number(e.target.value) as 512 | 1024 | 2048,
                        },
                      },
                    })
                  }
                >
                  <option value={512}>512 (سريع)</option>
                  <option value={1024}>1024 (متوازن)</option>
                  <option value={2048}>2048 (سينمائي)</option>
                </select>
              </label>
            </div>
          </div>
        ) : null}

        {activeTab === "shot" ? (
          <div className="ms-insp-stack">
            <div className="ms-insp-box">
              <span className="ms-box-title">خصائص اللقطة الحالية</span>
              <label className="ms-field-sm">
                <span>الاسم</span>
                <input
                  value={activeShot.title}
                  onChange={(e) => props.onUpdateShot({ ...activeShot, title: e.target.value })}
                />
              </label>
              <label className="ms-field-sm">
                <span>الانتقال</span>
                <select
                  value={activeShot.transition}
                  onChange={(e) =>
                    props.onUpdateShot({ ...activeShot, transition: e.target.value as ShotTransitionType })
                  }
                >
                  <option value="cut">قطع مباشر (Cut)</option>
                  <option value="fade">تلاشي للأسود (Fade)</option>
                  <option value="dissolve">مزج ناعم (Dissolve)</option>
                  <option value="slide">انزلاق (Slide)</option>
                </select>
              </label>
              <button className="ms-btn-sm accent" onClick={props.onOpenLayerStudio}>
                <Layers size={13} /> فتح استوديو الطبقات والألوان لهذه اللقطة
              </button>
            </div>

            <div className="ms-insp-box">
              <span className="ms-box-title">البيئة والطقس للمشروع</span>
              <label className="ms-field-sm">
                <span>الوقت</span>
                <select
                  value={props.scenario.timeOfDay ?? "day"}
                  onChange={(e) => props.onUpdateEnvMeta({ timeOfDay: e.target.value as TimeOfDayId })}
                >
                  {Object.entries(TIMES_OF_DAY).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
              <label className="ms-field-sm">
                <span>الطقس</span>
                <select
                  value={props.scenario.weather ?? "clear"}
                  onChange={(e) => props.onUpdateEnvMeta({ weather: e.target.value as WeatherId })}
                >
                  {Object.entries(WEATHERS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>
        ) : null}
      </div>
    </aside>
  );
}
