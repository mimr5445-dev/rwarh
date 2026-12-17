"use client";

import { useMemo, useRef, useState } from "react";
import { Search, Upload, X } from "lucide-react";
import {
  ANIMATIONS,
  ANIM_CATEGORIES,
  CAMERA_MODES,
  CHARACTERS,
  CHARACTER_GROUPS,
  ENVIRONMENTS,
  LIBRARY_COUNTS,
  MATERIALS,
  MUSIC_TRACKS,
  PROPS,
  VEHICLES,
  VFX_EFFECTS,
  type AnimClipId,
  type CameraModeId,
  type CharacterAssetId,
  type CharacterGroup,
  type EnvironmentId,
  type MaterialPresetId,
  type MusicTrackId,
  type PropAssetId,
  type VehicleAssetId,
  type VfxEffectId,
} from "@/motion/catalog";
import { SCENARIO_CATEGORIES, type ScenarioCategoryId, type StudioPreset } from "@/motion/presets";
import type { AudioBusId, CastMember, LightingPresetId } from "@/motion/schema";
import type { StudioProfile } from "@/motion/studios";
import { CharacterThumb, EnvThumb, GenericThumb, MaterialThumb, VehicleThumb, VfxThumb } from "./AssetThumb";

export type LibraryTab =
  | "scenarios"
  | "characters"
  | "vehicles"
  | "air"
  | "sea"
  | "envs"
  | "props"
  | "vfx"
  | "cameras"
  | "lighting"
  | "materials"
  | "audio";

const LIGHTING_PRESET_CARDS: { id: LightingPresetId; name: string; desc: string }[] = [
  { id: "daylight", name: "إضاءة نهارية", desc: "شمس طبيعية ساطعة مع سماء نهارية متوازنة." },
  { id: "sunset", name: "غروب ذهبي", desc: "إضاءة دافئة مائلة مع حافة زرقاء باردة." },
  { id: "night", name: "ليل سينمائي", desc: "ضوء قمر بارد مع نقطة إضاءة دافئة قريبة." },
  { id: "studio", name: "استوديو ثلاثي النقاط", desc: "مفتاح + تعبئة + إضاءة حافة احترافية." },
  { id: "dramatic", name: "إضاءة درامية حادة", desc: "تباين عالٍ وكشافات موجهة بظلال دقيقة." },
  { id: "backlight", name: "إضاءة خلفية (Silhouette)", desc: "ضوء خلفي قوي يبرز حدود الشخصيات." },
  { id: "rainy", name: "أجواء ماطرة وغائمة", desc: "ضوء منتشر بارد مع انعكاس دافئ." },
];

interface AssetLibraryPanelProps {
  studio: StudioProfile;
  presets: StudioPreset[];
  activeScenarioTitle: string;
  activeEnvironment: EnvironmentId;
  selectedCast: CastMember | null;
  currentTime: number;
  onSelectPreset: (preset: StudioPreset) => void;
  onSpawnAsset: (kind: CastMember["kind"], asset: CastMember["asset"], name: string) => void;
  onChangeEnvironment: (envId: EnvironmentId) => void;
  onTriggerVfx: (effect: VfxEffectId) => void;
  onTriggerAnim: (anim: AnimClipId) => void;
  onCueCamera: (mode: CameraModeId) => void;
  onApplyLightingPreset: (preset: LightingPresetId) => void;
  onApplyMaterial: (matId: MaterialPresetId) => void;
  onCueMusic: (track: MusicTrackId) => void;
  onImportAudioFile: (file: File, bus: AudioBusId) => void;
}

export function AssetLibraryPanel(props: AssetLibraryPanelProps) {
  const [tab, setTab] = useState<LibraryTab>("scenarios");
  const [query, setQuery] = useState("");
  const [scenarioCat, setScenarioCat] = useState<ScenarioCategoryId | "all">("all");
  const [charGroup, setCharGroup] = useState<CharacterGroup | "all">("all");
  const [importBus, setImportBus] = useState<AudioBusId>("voiceover");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const q = query.trim().toLowerCase();
  const matches = (...texts: string[]) => !q || texts.some((t) => t.toLowerCase().includes(q));

  const sortedChars = useMemo(() => {
    const feat = new Set(props.studio.characters);
    return Object.values(CHARACTERS).sort((a, b) => Number(feat.has(b.id)) - Number(feat.has(a.id)));
  }, [props.studio.characters]);

  const sortedVehicles = useMemo(() => {
    const feat = new Set(props.studio.vehicles);
    return Object.values(VEHICLES).sort((a, b) => Number(feat.has(b.id)) - Number(feat.has(a.id)));
  }, [props.studio.vehicles]);

  const tabs: { id: LibraryTab; label: string; count?: number }[] = [
    { id: "scenarios", label: "السيناريوهات", count: props.presets.length },
    { id: "characters", label: "الشخصيات", count: LIBRARY_COUNTS.characters },
    { id: "vehicles", label: "المركبات" },
    { id: "air", label: "الطائرات" },
    { id: "sea", label: "السفن" },
    { id: "envs", label: "البيئات", count: LIBRARY_COUNTS.environments },
    { id: "props", label: "العناصر", count: LIBRARY_COUNTS.props },
    { id: "vfx", label: "المؤثرات", count: LIBRARY_COUNTS.effects },
    { id: "cameras", label: "الكاميرات", count: LIBRARY_COUNTS.cameras },
    { id: "lighting", label: "الإضاءة", count: LIGHTING_PRESET_CARDS.length },
    { id: "materials", label: "الخامات", count: LIBRARY_COUNTS.materials },
    { id: "audio", label: "الصوت", count: LIBRARY_COUNTS.music },
  ];

  return (
    <aside className="ms-panel ms-left-panel" aria-label="مكتبة الأصول والسيناريوهات">
      <div className="ms-panel-head">
        <h2>المكتبة والأصول</h2>
      </div>

      <label className="ms-search-bar">
        <Search size={14} />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="ابحث في الشخصيات، المشاهد، المؤثرات…"
        />
        {query ? (
          <button onClick={() => setQuery("")} aria-label="مسح البحث">
            <X size={13} />
          </button>
        ) : null}
      </label>

      <div className="ms-lib-tabs" role="tablist">
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            className={tab === t.id ? "active" : ""}
            onClick={() => setTab(t.id)}
          >
            <span>{t.label}</span>
            {t.count !== undefined ? <small className="latin">{t.count}</small> : null}
          </button>
        ))}
      </div>

      <div className="ms-panel-scroll">
        {tab === "scenarios" ? (
          <>
            <div className="ms-filter-row">
              <button className={scenarioCat === "all" ? "active" : ""} onClick={() => setScenarioCat("all")}>
                الكل ({props.presets.length})
              </button>
              {(Object.keys(SCENARIO_CATEGORIES) as ScenarioCategoryId[]).map((cat) => (
                <button
                  key={cat}
                  className={scenarioCat === cat ? "active" : ""}
                  onClick={() => setScenarioCat(cat)}
                >
                  {SCENARIO_CATEGORIES[cat]}
                </button>
              ))}
            </div>
            <div className="ms-asset-list">
              {props.presets
                .filter(
                  (p) =>
                    (scenarioCat === "all" || p.category === scenarioCat) &&
                    matches(p.scenario.title, p.blurb, p.id, p.scenario.environment),
                )
                .map((p) => (
                  <article
                    key={p.id}
                    className={`ms-asset-item ${props.activeScenarioTitle === p.scenario.title ? "is-active" : ""}`}
                  >
                    <EnvThumb swatch={ENVIRONMENTS[p.scenario.environment].swatch} />
                    <div className="ms-asset-info">
                      <strong>{p.scenario.title}</strong>
                      <small>
                        {SCENARIO_CATEGORIES[p.category]} · {p.scenario.duration}ث · {p.scenario.cast.length} عناصر
                      </small>
                      <p>{p.blurb}</p>
                    </div>
                    <button className="ms-add-btn" onClick={() => props.onSelectPreset(p)}>
                      تشغيل
                    </button>
                  </article>
                ))}
            </div>
          </>
        ) : null}

        {tab === "characters" ? (
          <>
            <div className="ms-filter-row">
              <button className={charGroup === "all" ? "active" : ""} onClick={() => setCharGroup("all")}>
                الكل
              </button>
              {(Object.keys(CHARACTER_GROUPS) as CharacterGroup[]).map((g) => (
                <button key={g} className={charGroup === g ? "active" : ""} onClick={() => setCharGroup(g)}>
                  {CHARACTER_GROUPS[g]}
                </button>
              ))}
            </div>
            <div className="ms-asset-list">
              {sortedChars
                .filter((c) => (charGroup === "all" || c.group === charGroup) && matches(c.name, c.role, c.id))
                .map((c) => (
                  <article key={c.id} className="ms-asset-item">
                    <CharacterThumb spec={c} />
                    <div className="ms-asset-info">
                      <strong>{c.name}</strong>
                      <small>
                        {c.role} · {CHARACTER_GROUPS[c.group]}
                      </small>
                      <p>{c.sidecar}</p>
                    </div>
                    <button
                      className="ms-add-btn"
                      onClick={() => props.onSpawnAsset("character", c.id as CharacterAssetId, c.name)}
                    >
                      إدراج
                    </button>
                  </article>
                ))}
            </div>
            {props.selectedCast?.kind === "character" ? (
              <div className="ms-subbox">
                <span className="ms-subbox-title">حركات سريعة لـ {props.selectedCast.label ?? props.selectedCast.id}</span>
                <div className="ms-mini-chips">
                  {Object.values(ANIMATIONS)
                    .filter((a) => matches(a.name, a.id))
                    .slice(0, 14)
                    .map((a) => (
                      <button key={a.id} onClick={() => props.onTriggerAnim(a.id as AnimClipId)} title={ANIM_CATEGORIES[a.category]}>
                        {a.name}
                      </button>
                    ))}
                </div>
              </div>
            ) : null}
          </>
        ) : null}

        {tab === "vehicles" || tab === "air" || tab === "sea" ? (
          <div className="ms-asset-list">
            {sortedVehicles
              .filter((v) => {
                if (tab === "air") return v.cls === "air";
                if (tab === "sea") return v.cls === "sea";
                return v.cls !== "air" && v.cls !== "sea";
              })
              .filter((v) => matches(v.name, v.role, v.id))
              .map((v) => (
                <article key={v.id} className="ms-asset-item">
                  <VehicleThumb cls={v.cls} />
                  <div className="ms-asset-info">
                    <strong>{v.name}</strong>
                    <small>{v.role}{v.armed ? ` · ${v.defaultWeapon}` : ""}</small>
                    <p>{v.sidecar}</p>
                  </div>
                  <button
                    className="ms-add-btn"
                    onClick={() => props.onSpawnAsset("vehicle", v.id as VehicleAssetId, v.name)}
                  >
                    إدراج
                  </button>
                </article>
              ))}
          </div>
        ) : null}

        {tab === "envs" ? (
          <div className="ms-asset-list">
            {Object.values(ENVIRONMENTS)
              .filter((e) => matches(e.name, e.mood, e.id))
              .map((e) => (
                <article key={e.id} className={`ms-asset-item ${props.activeEnvironment === e.id ? "is-active" : ""}`}>
                  <EnvThumb swatch={e.swatch} />
                  <div className="ms-asset-info">
                    <strong>{e.name}</strong>
                    <small>{e.mood}{e.indoor ? " · داخلية" : ""}</small>
                    <p>{e.desc}</p>
                  </div>
                  <button className="ms-add-btn" onClick={() => props.onChangeEnvironment(e.id as EnvironmentId)}>
                    تفعيل
                  </button>
                </article>
              ))}
          </div>
        ) : null}

        {tab === "props" ? (
          <div className="ms-asset-list">
            {Object.values(PROPS)
              .filter((p) => matches(p.name, p.id))
              .map((p) => (
                <article key={p.id} className="ms-asset-item">
                  <GenericThumb kind="prop" />
                  <div className="ms-asset-info">
                    <strong>{p.name}</strong>
                    <small>{p.destructible ? "قابل للتحطم" : "جسم ثابت"}</small>
                    <p>{p.sidecar}</p>
                  </div>
                  <button className="ms-add-btn" onClick={() => props.onSpawnAsset("prop", p.id as PropAssetId, p.name)}>
                    إدراج
                  </button>
                </article>
              ))}
          </div>
        ) : null}

        {tab === "vfx" ? (
          <div className="ms-asset-list">
            {Object.values(VFX_EFFECTS)
              .filter((v) => matches(v.name, v.id, v.desc))
              .map((v) => (
                <article key={v.id} className="ms-asset-item">
                  <VfxThumb id={v.id as VfxEffectId} />
                  <div className="ms-asset-info">
                    <strong>{v.name}</strong>
                    <small className="latin">{v.id}</small>
                    <p>{v.desc}</p>
                  </div>
                  <button className="ms-add-btn" onClick={() => props.onTriggerVfx(v.id as VfxEffectId)}>
                    تشغيل ({props.currentTime.toFixed(1)}ث)
                  </button>
                </article>
              ))}
          </div>
        ) : null}

        {tab === "cameras" ? (
          <div className="ms-asset-list">
            {Object.values(CAMERA_MODES)
              .filter((c) => matches(c.name, c.id, c.desc))
              .map((c) => (
                <article key={c.id} className="ms-asset-item">
                  <GenericThumb kind="camera" />
                  <div className="ms-asset-info">
                    <strong>{c.name}</strong>
                    <small className="latin">{c.id}</small>
                    <p>{c.desc}</p>
                  </div>
                  <button className="ms-add-btn" onClick={() => props.onCueCamera(c.id as CameraModeId)}>
                    تطبيق
                  </button>
                </article>
              ))}
          </div>
        ) : null}

        {tab === "lighting" ? (
          <div className="ms-asset-list">
            {LIGHTING_PRESET_CARDS.filter((l) => matches(l.name, l.desc, l.id)).map((l) => (
              <article key={l.id} className="ms-asset-item">
                <GenericThumb kind="light" />
                <div className="ms-asset-info">
                  <strong>{l.name}</strong>
                  <small className="latin">{l.id}</small>
                  <p>{l.desc}</p>
                </div>
                <button className="ms-add-btn" onClick={() => props.onApplyLightingPreset(l.id)}>
                  تطبيق
                </button>
              </article>
            ))}
          </div>
        ) : null}

        {tab === "materials" ? (
          <>
            <p className="ms-hint-box">
              {props.selectedCast
                ? `العنصر المحدد: ${props.selectedCast.label ?? props.selectedCast.id} — اختر خامة لتطبيقها فورًا.`
                : "حدّد شخصية أو مركبة أو مجسمًا من المسرح لتطبيق الخامة عليه."}
            </p>
            <div className="ms-asset-list">
              {Object.values(MATERIALS)
                .filter((m) => matches(m.name, m.id))
                .map((m) => (
                  <article
                    key={m.id}
                    className={`ms-asset-item ${props.selectedCast?.material === m.id ? "is-active" : ""}`}
                  >
                    <MaterialThumb
                      id={m.id as MaterialPresetId}
                      color={m.color}
                      roughness={m.roughness}
                      metalness={m.metalness}
                    />
                    <div className="ms-asset-info">
                      <strong>{m.name}</strong>
                      <small>
                        خشونة {m.roughness.toFixed(1)} · معدن {m.metalness.toFixed(1)}
                      </small>
                    </div>
                    <button
                      className="ms-add-btn"
                      disabled={!props.selectedCast}
                      onClick={() => props.onApplyMaterial(m.id as MaterialPresetId)}
                    >
                      تطبيق
                    </button>
                  </article>
                ))}
            </div>
          </>
        ) : null}

        {tab === "audio" ? (
          <>
            <div className="ms-subbox">
              <span className="ms-subbox-title">استيراد ملف صوتي محلي (MP3 / WAV / OGG)</span>
              <div className="ms-inline-pair">
                <select
                  value={importBus}
                  onChange={(e) => setImportBus(e.target.value as AudioBusId)}
                  className="ms-select-sm"
                >
                  <option value="voiceover">تعليق صوتي</option>
                  <option value="music">موسيقى</option>
                  <option value="sfx">مؤثرات صوتية</option>
                  <option value="ambience">أجواء محيطة</option>
                </select>
                <button className="ms-btn-xs-accent" onClick={() => fileInputRef.current?.click()}>
                  <Upload size={13} />
                  <span>رفع صوت</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="audio/*"
                  hidden
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) props.onImportAudioFile(f, importBus);
                    e.target.value = "";
                  }}
                />
              </div>
            </div>
            <div className="ms-asset-list">
              {Object.values(MUSIC_TRACKS)
                .filter((m) => matches(m.name, m.id, m.sidecar))
                .map((m) => (
                  <article key={m.id} className="ms-asset-item">
                    <GenericThumb kind="music" />
                    <div className="ms-asset-info">
                      <strong>{m.name}</strong>
                      <small className="latin">{m.id}</small>
                      <p>{m.sidecar}</p>
                    </div>
                    <button className="ms-add-btn" onClick={() => props.onCueMusic(m.id as MusicTrackId)}>
                      إدراج
                    </button>
                  </article>
                ))}
            </div>
          </>
        ) : null}
      </div>
    </aside>
  );
}
