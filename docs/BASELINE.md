# تقرير خط الأساس — Rakan WS / rws2

> مهمة Linear: **MIM-30 — M0.1 تدقيق المستودع وتثبيت خط الأساس** (مشروع «Rakan WS — Cinematic Scenario Studio»، معلم M0).
> الغرض: وصف المستودع كما هو، بأدلة قابلة لإعادة التشغيل، **قبل** أي إعادة هيكلة أو تثبيت تقنية أو إنشاء ملفات كثيرة.
> لا يتخذ هذا التقرير قرارًا تقنيًا نهائيًا، ولا يعتمد مكتبة أو محركًا.

| البند | القيمة |
| --- | --- |
| المستودع | `github.com/mimr5445-dev/rws2` (عام، الفرع الافتراضي `main`) |
| الالتزام المرجعي | `17a64911ff9edba95620be7391e10ab7bd6415ad` — `Merge pull request #1 from mimr5445-dev/arena/29894da6-rws2`، 2026-12-18 08:45 +0300 |
| فرع العمل الحالي | `arena/cfa781fa-rws2` على الالتزام نفسه، دون تغييرات تطبيقية |
| تاريخ التدقيق | 2026-12-18 |
| بيئة الفحص | Linux sandbox، Node `22.22.3`، npm `10.9.8`، نسخة محلية **shallow (depth = 1)** |
| نطاق التغيير في هذه المهمة | إضافة هذا التقرير + أربعة سطور في `docs/ERRORS.md` فقط. **لا تعديل على ملفات التطبيق**، ولا أصول، ولا `package.json`. |

---

## 1. ما هذا المستودع فعليًا

تطبيق Next.js واحد يضم عدة منتجات متعايشة:

1. **Rakan Studios 5.0** — تجربة استوديوهات ثلاثية الأبعاد في المتصفح: صفحة اختيار `/`، ثم `/studios/[id]` و`/motion` فوق محرك `src/motion/` (three.js).
2. **استوديو اللوحات 3.0** — `/studio` فوق `src/studio/` (لقطات ولوحات وصوت وتصدير فيديو في المتصفح).
3. **المسرح الأول** — `/studio/classic` فوق `src/engine/` (يُحفظ ولا يُحذف حسب `AGENTS.md`).
4. **الدستور** — `/read` و`/brief` و`/ledger` و`/map` و`/search` من `content/constitution/` وواجهات برمجية للقراءة/الكتابة.
5. **تطبيق Android أصلي** — `android/` بلغة Java، **لصيغة اللوحات `rakan.film` فقط**، ولا يحتوي استوديوهات الحركة (مثبت في `docs/ERRORS.md` بند `WS5-004`).

الأحجام الفعلية في الالتزام المرجعي:

| المقياس | القيمة | المصدر |
| --- | --- | --- |
| ملفات متتبعة في Git | 232 ملفًا | `git ls-files` |
| حجم شجرة العمل | 26 MB | `du -sh --exclude=.git .` |
| كود الويب | 24,338 سطرًا في 96 ملف `.ts`/`.tsx` | `find src … \| xargs wc -l` |
| كود Android | 2,685 سطرًا في 10 ملفات `.java` | `find android/src …` |
| سكربتات | 1,240 سطرًا في 11 ملفًا (`scripts/`) | `find scripts …` |
| مسارات API | 11 | `src/app/api/**/route.ts` |
| فصول الدستور | 17 | `content/constitution/chapters` |
| مكتبة الحركة | 28 شخصية، 15 آلية، 16 بيئة، 14 جسمًا، 32 حركة، 8 مشاعر، 22 كاميرا، 14 مسارًا صوتيًا، 12 مؤثرًا، 12 سيناريو جاهزًا | `src/motion/catalog.ts` + `src/motion/presets.ts` |

> ملاحظة مهمة: أرقام المكتبة أعلاه **مستخرجة من الكود**، وهي تخالف ما تقوله `README.md` و`AGENTS.md` و`CHANGELOG.md` (انظر §5).

---

## 2. خريطة البنية الفعلية

### 2.1 الويب — `src/`

| المسار | الدور | نقاط دخول / ملاحظات |
| --- | --- | --- |
| `src/app/page.tsx` | صفحة الاختيار: 7 استوديوهات متخصصة + 5 أوضاع إنتاج سابقة | يبني البطاقات من `STUDIO_ORDER` و`PRODUCTION_MODE_ORDER` في `src/motion/studios.ts:224-225` |
| `src/app/studios/[id]/page.tsx` | 12 مسارًا ثابتًا عبر `generateStaticParams` | `src/motion/studios.ts` يحوي 12 ملف استوديو: `storyboard, creator, cinematic, documentary, geopolitical` + `battle, action, story, strategy, explainer, history, free` |
| `src/app/motion/page.tsx` | الاستوديو الحر | نفس محرك `MotionStudio` |
| `src/motion/` | المحرك والكتالوج والعقد | `engine.ts` 1,709 سطرًا، `schema.ts` 956، `catalog.ts` 541، إضافة إلى `environments/humanoid/vehicles/vfx/lighting/compositing/textures/audio/storage/presets` |
| `src/components/motion/` | واجهة المحرك | `MotionStudio.tsx`, `AssetLibraryPanel.tsx`, `MultiTrackTimeline.tsx`, `InspectorPanel.tsx`, `LayerCompositingModal.tsx`, `ExportProjectModals.tsx` |
| `src/studio/` | استوديو اللوحات 3.0 | `model.ts` (تحقق العقد)، `render.ts`, `sound.ts`, `export.ts`, `workstation.tsx`, `timeline.tsx` |
| `src/engine/` | المسرح الأول | `world.ts`, `assets.ts`, `audio.ts`, `textures.ts`, `validate.ts` |
| `src/app/api/` | 11 مسارًا | `films`, `scripts`, `scripts/[id]`, `notes`, `notes/[id]`, `checks`, `ledger`, `motion-projects`, `motion-projects/[id]`, `health`, `export` |
| `src/db/` | Drizzle + Postgres | `schema.ts` (9 جداول)، `index.ts` (Pool + **بديل وهمي** عند غياب `DATABASE_URL`) |
| `src/lib/` | الطبقات الوسيطة | `docs.ts`, `ensure.ts` (DDL عند الطلب)، `queries.ts`, `studio-queries.ts`, `motion-db.ts`, `memory-db.ts`, `firestore-store.ts`, `firebase.ts`, `firebase-validation.ts` |
| `content/constitution/` | بيانات الدستور | 17 فصلًا + `parts.json` + `checks.json` + `ledger.json` + `version.txt` |
| `public/` | الأصول العامة | 21 MB، منها 18 MB في `public/releases/` |

### 2.2 الأندرويد — `android/`

| المسار | الدور |
| --- | --- |
| `AndroidManifest.xml` | `minSdk 26` / `targetSdk 35`، صلاحيتان: `INTERNET` و`REQUEST_INSTALL_PACKAGES` |
| `build-release.sh` | بناء يدوي بلا Gradle: `aapt2` → `javac` → `d8` → `zipalign` → `apksigner`، ثم تحقق |
| `src/studio/rakanws/mobile/*.java` | 10 ملفات: `StudioActivity` (857 سطرًا)، `StudioHubActivity`، `FilmModel`، `UpdateManager`، `MovieWriter`، `DeltaPatch`، `UpdateActivity`، `UpdateStatusReceiver`، `UpdateFileProvider`، `StudioCatalog` |
| `studios.json` / `demo.json` | 7 استوديوهات (يفحصها البناء: `grep -c '"id"' == 7`) |
| `update.properties` | مصدر التحديث: `https://github.com/mimr5445-dev/rws2/releases/latest/download/update.json` |

### 2.3 السكربتات والوثائق

| المسار | الدور |
| --- | --- |
| `scripts/studios-smoke.cjs` | اختبار المتصفح لسبعة استوديوهات (Playwright) — **بوابة القبول المعلنة في `AGENTS.md`** |
| `scripts/studio-smoke.mjs` | اختبار المتصفح لاستوديو اللوحات `/studio` |
| `scripts/android-delta*.mjs`, `android-release-metadata*.mjs` | مولّدات التحديث التفاضلي وبيانات الإصدار + اختباراتها |
| `scripts/build-cast.mjs`, `build-sound.mjs`, `waveforms.mjs`, `sync-release.mjs`, `source-release.mjs` | توليد أصول/حزم إصدار |
| `docs/ERRORS.md`, `CHANGELOG.md` | سجل الأخطاء وبصمات الإصدار (موجودان) |
| مفقود حسب خطة M0 (حالُه عند `2d3199b`) | `docs/decisions/`، `docs/quality/`، `WORK_LOG.md`، `HANDOFF.md`، `OPEN_QUESTIONS.md`، `PROJECT_CONSTITUTION.md`، `CONTRIBUTING.md`، `docs/commands/INDEX.md` |

> **تحديث لاحق:** أُنشئت `PROJECT_CONSTITUTION.md` و`CONTRIBUTING.md` و`docs/INDEX.md` في M0.2 (`3eaeb95`)، وأُنشئت `docs/decisions/` و`docs/templates/` و`docs/quality/ERROR_LOG.md` و`WORK_LOG.md` و`HANDOFF.md` و`OPEN_QUESTIONS.md` في M0.3 (`MIM-32`). ما بقي: فهرس M0.4 و`docs/commands/INDEX.md` في M0.5. هذا التقرير يبقى صورة عند `2d3199b` ولا يُعاد كتابته.

---

## 3. أدلة التشغيل — ما تحقق فعليًا

كل ما يلي نُفِّذ على الالتزام `17a6491` في هذه البيئة. الأوامر قابلة لإعادة التشغيل.

| # | الأمر | النتيجة | الحكم |
| --- | --- | --- | --- |
| 1 | `npm install --no-audit --no-fund` | 547 حزمة، زمن ≈ 2 دقيقة، مع تحذيرات `EBADENGINE` | ✅ نجح مع تحذيرات |
| 2 | `npx next typegen` | «Types generated successfully» | ✅ |
| 3 | `npx tsc --noEmit` | لا مخرجات، رمز الخروج 0 | ✅ |
| 4 | `npx eslint .` | 0 أخطاء، 11 تحذيرًا: 10 × `@next/next/no-img-element`، 1 × `react-hooks/exhaustive-deps` | ✅ (تحذيرات فقط) |
| 5 | `npm run build` | «Compiled successfully»، 19 صفحة ثابتة، 24 مسارًا، 12 مسار استوديو | ✅ |
| 6 | `npm run start` (0.0.0.0:3000) | «Ready in 151ms» | ✅ |
| 7 | `curl` على 12 مسار صفحة | `/`, `/motion`, `/studios/story`, `/studios/battle`, `/studio`, `/studio/classic`, `/read` → 307, `/map`, `/ledger`, `/brief`, `/search` كلها 200 (أحجام 10–177 KB) | ✅ |
| 8 | `curl /api/health` | `{"ok":true,"mode":"memory"}` | ⚠️ صادق لكنه «سليم» بلا تخزين دائم |
| 9 | `curl /api/films`, `/api/scripts`, `/api/motion-projects` | 200 بأجسام فارغة | ✅ |
| 10 | `curl /api/notes`, `/api/checks`, `/api/ledger` | 405 (POST فقط) | ℹ️ سلوك مقصود: الكتابة فقط |
| 11 | `node scripts/android-delta-test.mjs` | `PASS ABKDIFF1 round-trip, compact COPY, and tamper rejection` | ✅ |
| 12 | `node scripts/android-release-metadata-test.mjs` | `PASS release manifest, checksums, snapshot, delta base, and version rejection` | ✅ |
| 13 | `sha256sum` على لقطة الإصدار | `App-v3.1.1.apk` = `6c39ee5d…4f64` يطابق `update.json` و`.sha256`، و`App-v3.1.0.apk` = `1d1e49e3…ae17` يطابق `patch.baseSha256`، والأحجام مطابقة | ✅ |

### 3.1 لم يُتحقق في هذه البيئة — `NOT VERIFIED`

| البند | السبب | ما يلزم لإغلاقه |
| --- | --- | --- |
| `scripts/studios-smoke.cjs` و`studio-smoke.mjs` | تنزيل متصفح Playwright محجوب في البيئة (`Failed to download Chrome for Testing`) | تشغيلهما على معاينة حيّة من جهاز/CI يملك المتصفح |
| الفحص الساكن يشير إلى أن `studios-smoke.cjs` **سيفشل** | محدّدات وأسماء تبويبات غير موجودة في `src` (§6) | إصلاح السكربت أو الواجهة ثم تشغيله |
| `android/build-release.sh` وبناء APK | لا يوجد Android SDK 35 ولا مفتاح التوقيع (`RAKAN_RELEASE_STORE`) | تشغيل GitHub Actions مع الأسرار |
| التثبيت والتحديث التفاضلي على جهاز مادي | لا جهاز في البيئة | جهاز Android 8+ |
| أداء المحرك على جهاز حقيقي، الصوت، تصدير الفيديو | لا بطاقة رسوم ولا إخراج صوتي في البيئة | جهاز مادي |
| قراءة/كتابة Firestore الحقيقية | لا تسجيل دخول في البيئة؛ القواعد تشترط بريدًا موثّقًا | جلسة موثّقة |
| نشر Vercel (`rws2` و`rws2-ve5w`) | **محذوف بطلب المالك (2026-12-19)** | لا نحتاج مواقع ويب؛ تطبيق Android أصلي فقط |

> قاعدة `docs/ERRORS.md` مطبقة: لا يُقال «تم اختباره» بلا منصة وملف ناتج. كل بند أعلاه مكتوب بحدوده.

---

## 4. التخزين: ثلاث طبقات متوازية (جوهر خطر فقدان البيانات)

| الطبقة | الملفات | من يكتب | من يقرأ | مصير البيانات |
| --- | --- | --- | --- | --- |
| **Firestore** (عميل) | `src/lib/firebase.ts`, `firestore-store.ts`, `firestore.rules` | المستخدم المسجّل فقط (قواعد: بريد موثّق + `ownerId == uid`) | مكوّنات الواجهة | دائم داخل مشروع Firebase `ai-studio-applet-webapp-90b2c` |
| **Postgres** عبر 11 مسار API | `src/db/index.ts`, `schema.ts`, `lib/*-db.ts`, `lib/ensure.ts` | بدون تسجيل دخول، أو كمرآة إضافية | `/api/motion-projects`, `/api/films`, `/api/scripts` (قراءة) | دائم **فقط** عند وجود `DATABASE_URL` |
| **IndexedDB / localStorage** (جهاز) | `src/motion/storage.ts`, `src/studio/workstation.tsx` | كل حفظ محلي/تلقائي | المكتبة المحلية | يبقى على الجهاز، ويضيع بمحو بيانات المتصفح |
| **بديل وهمي في الذاكرة** | `src/db/index.ts:14-71` (Proxy)، `src/lib/memory-db.ts` | كل مسار API عند غياب `DATABASE_URL` | نفس العملية | **يضيع عند إعادة التشغيل أو تغيير نسخة الخدمة** |

الأدلة الحاسمة:

1. `src/db/index.ts:5` يقرأ `process.env.DATABASE_URL`، وعند غيابه يطبع `[AI Studio] Database not connected — using mock` وينشئ قاعدة وهمية تُرجع `[]` وتتجاهل الكتابة. هذا ظهر فعليًا أثناء `npm run build` و`npm start`.
2. `/api/health` يعيد `{"ok":true,"mode":"memory"}` — أي أن مراقبة الصحة ستعطي «سليم» بينما لا يوجد تخزين دائم.
3. `src/components/motion/MotionStudio.tsx:709-742`: إن كان المستخدم مسجّلًا → Firestore ثم رسالة «حُفظ المشروع محليًا وسحابيًا»؛ وإلا → `POST /api/motion-projects` **مع تجاهل الفشل** ورسالة «حُفظ المشروع محليًا». في وضع الذاكرة تكون هذه الكتابة بلا أثر بعد إعادة التشغيل.
4. المسارات `/api/notes` و`/api/checks` و`/api/ledger` **POST فقط** (405 على GET)، أي أنها أرشيف كتابة لا مصدر قراءة؛ القراءة من Firestore.
5. `src/lib/memory-db.ts` يحفظ الحالة في متغير وحدة داخل العملية — لا مشاركة بين نسخ Serverless.
6. `src/app/api/films/route.ts:17` يعيد `updatedAt: row.createdAt.toISOString()` بينما العمود في `studioScripts` هو `created_at` فقط — توصيف زمني مضلّل.

هذا يفسّر مشروع «RWS Persistence & Stability» (MIM-5…MIM-9) لكنه **لا يُغلق** أيًا منها؛ التقرير يوثّق السلوك القائم فقط.

---

## 5. انحراف الوثائق عن الكود (بالأرقام)

| العنصر | ما تقوله `README.md` / `AGENTS.md` / `CHANGELOG.md` | الكود الفعلي (`src/motion/catalog.ts`, `presets.ts`) | الحكم |
| --- | --- | --- | --- |
| شخصيات | 28 | 28 (`CHARACTER_DEFS`) | ✅ مطابق |
| آليات/مركبات | 12 | **15** (`VEHICLE_DEFS`، منها 3 جوية و2 بحرية) | ❌ انحراف |
| بيئات | 12 | **16** (`ENV_DEFS`) | ❌ انحراف |
| أجسام/عناصر | 14 | 14 (`PROP_DEFS`) | ✅ |
| حركات | 32 | 32 (`ANIM_DEFS`) | ✅ |
| مشاعر | 8 | 8 (`EMOTIONS`) | ✅ |
| كاميرات | 22 | 22 (`CAMERA_DEFS`) | ✅ |
| مسارات صوتية | 14 | 14 (`MUSIC_DEFS`) | ✅ |
| مؤثرات | 7 | **12** (`VFX_DEFS`) | ❌ انحراف |
| سيناريوهات جاهزة | 12 | 12 (`STUDIO_PRESETS`) | ✅ |
| عقد السيناريو | `rakan.motion` **version 4** | `schema.ts:318` يقبل `4 \| 5`، و`MOTION_VERSION = "5.0.0"`، والافتراضي في عدة مواضع 4 | ⚠️ غير موثّق الترحيل |
| بطاقات الصفحة الرئيسية | «7 استوديوهات» | 7 متخصصة + 5 أوضاع إنتاج = **12 بطاقة** في `/` | ⚠️ يحتاج توضيحًا |

نص `README.md:7` و`AGENTS.md:6` و`CHANGELOG.md:8` ما زال يحمل 12/12/7. والصفحة الرئيسية تعرض الأرقام من `LIBRARY_COUNTS` (أي 15/16/12) فتكون الواجهة والوثيقة على خلاف.

---

## 6. الاختبارات وبوابات القبول

| الأداة | الحالة | الدليل |
| --- | --- | --- |
| `scripts/studios-smoke.cjs` | **معطّل فعليًا** — يبحث عن `.ms-subtabs`, `.ms-card`, `.ms-nav`, `.ms-range`, `.ms-time-readout`, `.ms-action-dock`, `.ms-dock-tabs`, `.ms-seg`؛ **لا وجود لأي منها في `src`** (الواجهة الحالية تستخدم `ms-lib-tabs`, `ms-tool-rail`, `ms-shell`, `ms-hud-btn`, `ms-tl-*`). كما يطلب تبويبات «الآليات/الأجسام/الحركات» بينما التسميات الحالية «المركبات/العناصر/الكاميرات/…». ويؤكد عدد بطاقات `hub-card == 7` والصفحة تعرض 12. | `grep -rl` لكل محدّد → 0 نتائج؛ `src/components/motion/AssetLibraryPanel.tsx:133-146` |
| أعداد المكتبة داخل الاختبار | 12 آلية / 12 بيئة / 7 مؤثرات مقابل 15 / 16 / 12 في الكتالوج | `scripts/studios-smoke.cjs:52,113,115,157` |
| `scripts/studio-smoke.mjs` | محدّداته موجودة فعلًا («استوديو الإخراج»، `hand-panel`، «تحريك الشخصية»، `rakan.workspace.v2`) | `grep` → نتائج 1–5 ملفات |
| `firestore.rules.test.ts` | بيانات حالات فقط (`DIRTY_DOZEN_TESTS`)، **بلا مشغّل** ولا سكربت `test` | `package.json` لا يحوي `test` |
| CI | ملف واحد `.github/workflows/android-release.yml`، يعمل بـ`workflow_dispatch` فقط، ويشترط 3 أسرار (`RAKAN_RELEASE_KEYSTORE_B64`, `RAKAN_STORE_PASSWORD`, `RAKAN_KEY_PASSWORD`). **لا CI للويب**: لا typecheck/lint/build/اختبار متصفح | `.github/workflows/` |
| `sharp` اللازم لـ`CAPTURE=1` | غير موجود في التبعيات | `grep sharp package.json` → لا شيء |

خلاصة: بوابة `AGENTS.md` («`node scripts/studios-smoke.cjs` قبل الدمج») **غير قابلة للتنفيذ اليوم**؛ إما أن الواجهة تغيّرت دون تحديث الاختبار، أو العكس. لا يمكن الحكم أيّهما الصحيح قبل قرار المالك (§10 سؤال 5).

---

## 7. الأندرويد: خطّ بناء صارم، تحقق غير منفَّذ

نقاط القوة (من قراءة `android/build-release.sh` و`UpdateManager.java`):

- التحقق عند البناء: `versionCode`/`versionName` من `version.properties`، وجود 7 استوديوهات في `android/studios.json`، تطابق أصوات WAV المعبأة بايتًا ببايت، تطابق `studios.json`، توقيعات v1+v2+v3، تطابق شهادة APK مع الشهادة الدائمة، ومنع تنازل `versionCode` أو تغيّر الشهادة مقابل `RAKAN_BASELINE_APK`.
- التحديث الذاتي: HTTPS فقط، متابعة تحويلات HTTPS فقط، تحقق حجم + SHA-256 + **تطابق توقيع APK مع التطبيق المثبت** (`UpdateManager.java:183-330`).
- لقطة الإصدار `releases/snapshot/update.json` متسقة مع الملفات (تم التحقق بـ`sha256sum`).

المخاطر المتبقية: البناء كله مشروط بأسرار GitHub ومفتاح دائم خارج المستودع؛ لا اختبار على جهازين (بند `WS2-006` مفتوح)؛ التطبيق لا يضم استوديوهات الحركة (`WS5-004`).

---

## 8. وزن المستودع والملفات الثنائية

| البند | القيمة |
| --- | --- |
| `public/releases/` | 18 MB: أربعة APK (3.3 MB لكل منها) + مصدر ZIP 3.5 MB + حزمة مخرج 1.1 MB |
| تكرار APK | `App-v3.1.1.apk` موجود مرتين (`public/releases/` و`releases/snapshot/`) |
| `public/sound/` | 3.1 MB: ستة WAV × 529 KB |
| `.git` | 11 MB |
| LFS | غير مستخدم |

الأثر: استنساخ أثقل وضجيج في المراجعات، وازدواج مصدر الحقيقة بين GitHub Releases والملفات المتتبعة. لم يُغيَّر شيء في هذه المهمة. (حُذفت مشاريع Vercel الخارجية لاحقًا بطلب المالك في 2026-12-19.)

---

## 9. قائمة المخاطر

| # | الخطر | الشدة | الدليل | بوابة الإغلاق المقترحة |
| --- | --- | --- | --- | --- |
| R1 | بوابة القبول المعلنة معطّلة (اختبار v5 لا يعمل مع الواجهة الحالية) | **عالية** | §6 | تشغيل الاختبار على معاينة حيّة بعد إصلاح المحدّدات أو اعتماد بديل، وتوثيق الناتج |
| R2 | ثلاث طبقات تخزين + بديل صامت في الذاكرة + `/api/health` يقول `ok` | **عالية** | §4 | قرار مالك بمسار واحد «حقيقة»، ثم اختبار: حفظ → إعادة تشغيل → استرجاع |
| R3 | لا CI للويب (typecheck/lint/build/اختبار) | **عالية** | §6 | مهمة CI بحد أدنى `typecheck + build` على كل دفعة |
| R4 | انحراف الوثائق عن الكتالوج (12/12/7 مقابل 15/16/12) | متوسطة | §5 | تحديث README/AGENTS/CHANGELOG أو تعديل الكتالوج — قرار مالك |
| R5 | عدم توافق بيئة Node: Firebase يطلب `>=24.12.0` والبيئة 22.22.3، وبلا `engines`/`packageManager` مع وجود `bun.lock` واستخدام npm | متوسطة | §3 بند 1 | تثبيت مدير الحزم وإصدار Node، وتوثيقه |
| R6 | إعدادات/أسرار في Git: `firebase-applet-config.json` (مفتاح عميل + معرّف قاعدة)، و`drizzle.config.json` باعتماد `postgres:postgres@127.0.0.1` | متوسطة | الملفان | نقل الإعداد إلى متغيرات بيئة (مفتاح Firebase العميل يبقى عامًا لكن يجب أن يكون صريحًا) |
| R7 | ملفات ثنائية في Git بلا LFS | متوسطة | §8 | نقل APK/ZIP إلى Releases مع بيان `sha256` |
| R8 | عقد `rakan.motion` يقبل 4 و5 بلا وثيقة ترحيل أو اختبار تحويل | متوسطة | `src/motion/schema.ts:318,572,785` | حالة اختبار: v4 → v5 → تصدير، وتوثيق الفروق |
| R9 | بيانات وصفية مضلّلة: `/api/films` يعيد `createdAt` كـ`updatedAt` | منخفضة | `src/app/api/films/route.ts:17` | تصحيح الاسم أو إضافة `updated_at` |
| R10 | تكرار فحص الأصوات/الاستوديوهات داخل بناء الأندرويد يعتمد على `grep` نصي | منخفضة | `android/build-release.sh:14-23` | تحقق JSON فعلي قبل أي تعديل على الكتالوج |

---

## 10. أسئلة مفتوحة تحتاج قرار المالك

1. **أي مسار تخزين هو «الحقيقة»؟** Firestore أم Postgres أم IndexedDB؟ وما مصير البديل في الذاكرة؟
2. هل الاعتماد على Firebase (مشروع `ai-studio-applet-webapp-90b2c`) مقصود دائم أم مؤقت لمرحلة النموذج؟
3. هل يجب أن يعمل المستخدم بلا تسجيل دخول ويحفظ؟ (اليوم: الحفظ السحابي يتطلب بريدًا موثّقًا، والبديل مساحة عمل واحدة مشتركة).
4. هل نبقى على Next 16 / React 19 / three 0.187 كأساس، أم أن هذا نفسه يخضع لإثبات M1 قبل التثبيت؟
5. **الكتالوج: 15 آلية و16 بيئة و12 مؤثرًا هي الصحيح، أم 12/12/7؟** الجواب يحدد اتجاه إصلاح الوثائق والاختبار.
6. هل عقد `version 5` هو الافتراضي الجديد، مع قبول `4` للقراءة فقط؟ وما سياسة الترحيل للمشاريع المحفوظة؟
7. هل الأوضاع الخمسة (`storyboard/creator/cinematic/documentary/geopolitical`) جزء من المنتج أم إرث يُخفى؟
8. هل تُنقل APK/ZIP إلى GitHub Releases (مع LFS أو بدونه) ويُخفَّف المستودع؟
9. من يملك مفتاح التوقيع الدائم وأسرار CI؟ وما إجراء فقدانه؟
10. هل يُسمح بتشغيل CI للويب على كل دفعة (بناء + نسخ احتياطي للأصول)؟

---

## 11. ما لم يُغيّر وما لم يُعتمد

- **لم تُعدّل** أي ملفات تطبيق أو أصول أو إعدادات بناء.
- **لم تُعتمد** تقنية أو مكتبة جديدة، ولم يُتخذ قرار معماري. التقرير يصف فقط.
- السطور المضافة إلى `docs/ERRORS.md` تسجل ما لوحظ أثناء التدقيق بحالة «مفتوح»، ولا تغلق أي عطل.

## 12. الخطوة التالية المقترحة (تنتظر قرارًا، ولا تُنفَّذ هنا)

1. حسم السؤالين 1 و5 لأنهما يحددان معنى «الحقيقة» و«النجاح».
2. إصلاح أو تعليق بوابة القبول صراحةً قبل أي ميزة جديدة.
3. إنشاء سجلات الحكم (MIM-32) بعد صدور القرار، لا قبلها.
4. بعدها فقط: إثبات الخط الرأسي الصغير (M1/M2) باختبار جهاز مادي.

---

### ملحق: أوامر إعادة إنتاج الأدلة

```bash
git rev-parse HEAD
npm install --no-audit --no-fund
npx next typegen && npx tsc --noEmit
npx eslint .
npm run build && npm run start &
curl -s localhost:3000/api/health
node scripts/android-delta-test.mjs
node scripts/android-release-metadata-test.mjs
sha256sum releases/snapshot/App-v3.1.1.apk public/releases/App-v3.1.0.apk
grep -rl "ms-subtabs" src || echo "stale selector"
```

> أي بند في هذا التقرير بلا أمر إعادة إنتاج أو مرجع ملف/سطر يُعدّ ادعاءً غير موثق، ويجب حذفه أو إثباته قبل الاعتماد عليه.
