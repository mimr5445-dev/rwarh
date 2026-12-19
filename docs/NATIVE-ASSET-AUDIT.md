# جرد الأصول والتراخيص والتوافق (MIM-157 / Native 01.2)

تاريخ التدقيق: 2026-12-19 UTC · الفرع: `arena/18073991-rws2` · الأساس: `17a64911`

> هذا التقرير يفصل بوضوح بين **التعريفات البرمجية الإجرائية** (لا ملفات ثلاثية الأبعاد مرفقة) وبين **الملفات الإنتاجية الفعلية** داخل المستودع. كل ترخيص لم يثبت بملف `LICENSE` أو بيان مصدر موثّق يبقى **`NOT VERIFIED`**.

## 1. ملخص تنفيذي
- **ملفات النماذج ثلاثية الأبعاد (`.glb` / `.gltf`):** **لا توجد (0 ملفات)** في `public/` أو `android/`.
- جميع الشخصيات والآليات والبيئات والأجسام والحركات والمؤثرات في محرك الحركة `src/motion/` **مُعرَّفة إجرائيًا بالشفرة** (`catalog.ts`, `humanoid.ts`, `vehicles.ts`, `environments.ts`, `vfx.ts`).
- عند الانتقال إلى محرك Native (C++ / OpenGL ES)، يجب إمّا توليد هذه الأصول إجرائيًا بنفس المعرّفات أو تحويلها إلى ملفات `.glb` أصلية مع **حفظ المعرّفات المنشورة كما هي**.

## 2. الملفات الإنتاجية الفعلية في `public/`

| المجلد | النوع | العدد | الملفات | الترخيص / المصدر |
|---|---|---:|---|---|
| `public/frames/` | WebP | 23 | `dunes`, `gate`, `merchant`, `night`, `oasis`, `roof`, `ruins`, `souq`, `traveler` (مع `-poster`/`-thumb`) | `NOT VERIFIED` (لا يوجد manifest تراخيص) |
| `public/hub/` | JPG | 7 | `action`, `battle`, `explainer`, `free`, `history`, `story`, `strategy` | مولّدة/ملتقطة من المشروع (`CAPTURE=1 scripts/studios-smoke.cjs`) — توثيق المصدر: `NOT VERIFIED` |
| `public/sound/` | WAV | 6 | `crowd.wav`, `drums.wav`, `night.wav`, `rain.wav`, `score.wav`, `wind.wav` | `NOT VERIFIED` (لا يوجد manifest تراخيص) |
| `public/` & `public/images/` | PNG/SVG | 4 | `icon-192.png`, `icon-512.png`, `icon.svg`, `images/emblem.png` | أصول هوية المشروع — توثيق المصدر: `NOT VERIFIED` |

## 3. بيانات التوافق في `android/`
- `android/demo.json` — بيانات عرض `rakan.film` للتطبيق الأصلي السابق.
- `android/studios.json` — قائمة الاستوديوهات للتطبيق الأصلي السابق.

## 4. الفجوات المطلوب إغلاقها قبل Native 02+
1. **لا يوجد `assets-manifest.json`** يربط كل ملف فعلي ببصمة SHA-256 وحجم الملف ومصدره وترخيصه.
2. **انحراف أعداد الكتالوج (`WS5-006`):** `README.md`/`AGENTS.md`/`CHANGELOG.md` تذكر أرقامًا أقدم من `LIBRARY_COUNTS` الفعلي في `src/motion/catalog.ts` (`vehicles: 15`, `environments: 16`, `effects: 12`).
3. **مصفوفة توافق الشخصيات والحركات:** اختبار جميع أزواج (شخصية × حركة × انفعال) على الويب وNative: **`NOT VERIFIED`**.
