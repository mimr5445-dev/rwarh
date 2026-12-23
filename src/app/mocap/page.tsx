import { MocapStudio } from "@/components/mocap/MocapStudio";
import "./mocap.css";

export const metadata = {
  title: "استوديو الالتقاط الحركي — Rakan Studios",
  description:
    "حوّل فيديو شخص يتحرك إلى حركة ثلاثية الأبعاد قابلة للتعديل، أسقطها على شخصية ثلاثية الأبعاد (مدمجة أو GLB)، صحّح التماسات، ثم احفظ وصدّر الحركة.",
};

export default function MocapPage() {
  return <MocapStudio />;
}
