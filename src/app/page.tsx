import fs from "node:fs";
import path from "node:path";
import type { CSSProperties } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Clapperboard,
  Compass,
  Film,
  Globe2,
  GraduationCap,
  Heart,
  Landmark,
  Layers,
  Map as MapIcon,
  Swords,
  Video,
  Zap,
} from "lucide-react";
import { FirebaseAuthButton } from "@/components/firebase-provider";
import { LIBRARY_COUNTS, MOTION_VERSION } from "@/motion/catalog";
import { presetsFor, STUDIO_PRESETS } from "@/motion/presets";
import { PRODUCTION_MODE_ORDER, STUDIO_ORDER, STUDIOS, type StudioId } from "@/motion/studios";
import "./hub.css";

export const metadata = {
  title: "Rakan Motion Studio — منصة الإنتاج السينمائي ثلاثية الأبعاد",
  description:
    "بيئة عمل متكاملة لإنتاج المشاهد السينمائية والوثائقية والجيوسياسية: محرك 3D، إضاءة متعددة، معالجة ألوان، طبقات مستقلة لكل لقطة، وخط زمني احترافي.",
};

const ICONS: Record<StudioId, typeof Swords> = {
  storyboard: Layers,
  creator: Video,
  cinematic: Clapperboard,
  documentary: Film,
  geopolitical: Globe2,
  battle: Swords,
  action: Zap,
  story: Heart,
  strategy: MapIcon,
  explainer: GraduationCap,
  history: Landmark,
  free: Compass,
};

const COVER_FALLBACK: Partial<Record<StudioId, string>> = {
  storyboard: "story",
  creator: "action",
  cinematic: "battle",
  documentary: "explainer",
  geopolitical: "strategy",
};

const SPECIALIZED_STUDIOS: StudioId[] = STUDIO_ORDER.filter(
  (id) => !PRODUCTION_MODE_ORDER.includes(id),
);

const STATS: [number, string][] = [
  [LIBRARY_COUNTS.characters, "شخصية"],
  [LIBRARY_COUNTS.vehicles, "آلية وسفينة وطائرة"],
  [LIBRARY_COUNTS.environments, "بيئة"],
  [LIBRARY_COUNTS.props, "جسمًا"],
  [LIBRARY_COUNTS.animations, "حركة"],
  [LIBRARY_COUNTS.cameras, "كاميرا"],
  [LIBRARY_COUNTS.effects, "مؤثرًا بصريًا"],
  [STUDIO_PRESETS.length, "سيناريو جاهز"],
];

export default function StudiosHub() {
  const resolveCover = (id: StudioId) => {
    const candidate = fs.existsSync(path.join(process.cwd(), "public", "hub", `${id}.jpg`))
      ? id
      : COVER_FALLBACK[id];
    if (candidate && fs.existsSync(path.join(process.cwd(), "public", "hub", `${candidate}.jpg`))) {
      return `/hub/${candidate}.jpg`;
    }
    return null;
  };

  return (
    <main className="hub" dir="rtl">
      <header className="hub-top">
        <div className="hub-brand">
          <strong className="latin">RAKAN MOTION STUDIO</strong>
          <small className="latin">PRO WORKSTATION · v{MOTION_VERSION}</small>
        </div>
        <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
          <Link href="/studios/cinematic" className="hub-toplink hub-toplink-accent">
            افتح الاستوديو السينمائي <ArrowLeft size={14} />
          </Link>
          <Link href="/mocap" className="hub-toplink hub-toplink-accent">
            الالتقاط الحركي <ArrowLeft size={14} />
          </Link>
          <FirebaseAuthButton className="hub-toplink" />
          <Link href="/read" className="hub-toplink">
            غرفة الدستور
          </Link>
        </div>
      </header>

      <section className="hub-hero">
        <h1>استوديو إخراج ثلاثي الأبعاد متكامل من الفكرة حتى الفيديو النهائي</h1>
        <p>
          محرك ثلاثي الأبعاد بإضاءة وظلال متعددة، واستوديو طبقات ومعالجة ألوان مستقل لكل لقطة، وخط زمني من ١٣ مسارًا،
          ومكتبة تضم {STUDIO_PRESETS.length} سيناريو جاهزًا وأدوات إخراج تفاعلية وتصدير فيديو متعدد الدقات.
        </p>
        <ul className="hub-stats">
          {STATS.map(([n, label]) => (
            <li key={label}>
              <strong className="latin">{n}</strong>
              <span>{label}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="hub-section" aria-label="أوضاع الإنتاج الخمسة">
        <div className="hub-section-head">
          <h2>أوضاع الإنتاج الاحترافية</h2>
          <span>اختر بيئة الإخراج الأنسب لمشروعك — جميع الأدوات والمكتبة متاحة بالكامل في كل وضع</span>
        </div>
        <div className="hub-grid hub-grid-modes">
          {PRODUCTION_MODE_ORDER.map((id) => {
            const studio = STUDIOS[id];
            const Icon = ICONS[id];
            const cover = resolveCover(id);
            const scenes = presetsFor(id).length;
            return (
              <Link
                key={id}
                href={`/studios/${id}`}
                className="hub-card hub-card-mode"
                style={{ "--accent": studio.accent } as CSSProperties}
              >
                <div className="hub-cover">
                  {cover ? <img src={cover} alt={`لقطة من ${studio.name}`} loading="lazy" /> : null}
                  <span className="hub-icon">
                    <Icon size={20} />
                  </span>
                </div>
                <div className="hub-body">
                  <small className="latin">{studio.en}</small>
                  <h2>{studio.name}</h2>
                  <p>{studio.desc}</p>
                  <div className="hub-meta">
                    <span>{scenes} سيناريو متاح</span>
                    <span>{studio.characters.length || LIBRARY_COUNTS.characters} شخصية مميزة</span>
                  </div>
                  <span className="hub-enter">
                    بدء الإنتاج <ArrowLeft size={15} />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="hub-section" aria-label="الاستوديوهات التخصصية">
        <div className="hub-section-head">
          <h2>الاستوديوهات التخصصية والمشاهد الموضوعية</h2>
          <span>مسارات سريعة للمعارك، الأكشن، القصص، الخرائط، الشروحات، والتاريخ</span>
        </div>
        <div className="hub-grid">
          {SPECIALIZED_STUDIOS.map((id) => {
            const studio = STUDIOS[id];
            const Icon = ICONS[id];
            const cover = resolveCover(id);
            const scenes = id === "free" ? STUDIO_PRESETS.length : STUDIO_PRESETS.filter((p) => p.studio === id).length;
            return (
              <Link
                key={id}
                href={id === "free" ? "/motion" : `/studios/${id}`}
                className="hub-card"
                style={{ "--accent": studio.accent } as CSSProperties}
              >
                <div className="hub-cover">
                  {cover ? <img src={cover} alt={`لقطة من ${studio.name}`} loading="lazy" /> : null}
                  <span className="hub-icon">
                    <Icon size={20} />
                  </span>
                </div>
                <div className="hub-body">
                  <small className="latin">{studio.en}</small>
                  <h2>{studio.name}</h2>
                  <p>{studio.desc}</p>
                  <div className="hub-meta">
                    <span>{scenes} مشاهد مخصصة</span>
                    <span>{studio.characters.length || LIBRARY_COUNTS.characters} شخصية {id === "free" ? "" : "مقترحة"}</span>
                  </div>
                  <span className="hub-enter">
                    ادخل الاستوديو <ArrowLeft size={15} />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="hub-legacy">
        <h2>الإصدارات السابقة</h2>
        <div>
          <Link href="/studio">استوديو اللوحات المصوّرة</Link>
          <Link href="/studio/classic">المسرح الأول</Link>
          <Link href="/read">غرفة الدستور وسجل المشروع</Link>
        </div>
      </section>
    </main>
  );
}
