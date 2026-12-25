## Kids Studio 1.0.0 (2026-12-24) — «ركن الصغار»: استوديو كرتون أطفال مستقل في `kids/`

**توسعة المحتوى (الجولة الثانية):** 15 صديقًا بدل 7 (ثور، حمار، حصانان، أيل، وثلاثة ديناصورات عاشبة)، 6 أماكن بدل 3 (الغابة، الحقل، البيت، البحر، الثلج، المخيم)، 6 أصدقاء على المسرح بدل 4، و60 لقطة بدل 40، ومكتبة 65 موديلًا (9.9MB).

**الحالة:** منشور كإصدار **Pre-release**: `kids-v1.0.0-build.38` (‏versionCode 1، versionName 1.0.0) — https://github.com/mimr5445-dev/rws2/releases/tag/kids-v1.0.0-build.38 — الملف `RakanKids-v1.0.0.apk` (3.25MB، SHA-256 `cacecbc9…047b`). بُني ووُقّع داخل التشغيل `51564107596`، وثُبّت على محاكي Pixel 6/API 35 ونجح السيناريو كاملًا، وصدّر فيلمًا على الجهاز: `h264 1280x720@30 + aac 48k stereo، 37.03s، 24.2MB`. الأدلة في `qa/kids/` وسجل الجلسة `docs/worklog/2026-12-24-kids-studio.md`.

**ما تغيّر:** إضافة تطبيق مستقل (Vite + React + three) للأعمار 4–8: مشروع جاهز «نجمة في الغابة»، محرر لقطات لمسي عربي كامل (7 أنواع حيوانات × 3 لوحات، 14 فعلًا، 3 أماكن × 3 أجواء × 5 كاميرات، كلام ومشاعر وموسيقى)، تراجع/إعادة وحفظ تلقائي، وتصدير فيلم MP4/H.264+AAC (أو WebM/VP9+Opus عند غياب المرمّز) بالصوت من `OfflineAudioContext`. الأصول 44 موديلًا و12 صوتًا من Quaternius وKenney برخصة CC0 مع كتالوج وفحص تراخيص آلي. لا يمس `src/motion/` ولا معرّفات Android المنشورة.

**الدليل:** `tsc --noEmit` و`vite build` ناجحان؛ CI «Kids Studio»: فحصان بالمتصفح (900×420 و390×844) بلا إخفاقات مطلوبة، وفيلم كامل من المتصفح `qa/kids/film/ffprobe.txt` = vp9 1280×720@30 / opus 48k stereo / 33.259s، مع إطارات مستخرجة في `qa/kids/film/`. لقطات الويب في `qa/kids/web-*`.

**ما لم يُختبر (`NOT VERIFIED`):** التشغيل على هاتف حقيقي (الأدلة من محاكي API 35)، سرعة التصدير على جهاز ضعيف، جودة الصوت بالسمع، والاستمرار بعد ترقية APK فعلية.

## Android 3.1.22 (324) — تحسين المشهد البحري السينمائي (تقدم MIM-229)

**ما تغيّر:** تعزيز رسم مشهد القصص البحري داخل `StudioSceneActivity` (OpenGL): طبقات ماء متعددة، سفينة أكثر تفصيلاً مع اهتزاز وتمايل مرتبط بساعة المشهد والرياح، أمواج ديناميكية أكثر، رذاذ/رغوة عند الرياح العالية، أضواء ملاحية نابضة. يظل كل شيء حتميًا من زمن المشهد ولا يغيّر عقود البيانات أو التوقيع.

**الدليل:** مراجعة الكود والتغيير في فرع `feat/marine-cinematic-enhance`. البناء الكامل لـ APK والتوقيع واختبار الجهاز الحقيقي ما زالا مطلوبين.

**ما لم يُختبر (`NOT VERIFIED`):** تشغيل المعاينة ثلاثية الأبعاد على جهاز Android حقيقي، تصدير MP4 كامل من المشهد المحسّن، قياسات FPS/ذاكرة/حرارة، استمرارية الحفظ بعد إغلاق التطبيق على الجهاز.

# بصمات الإصدار

## شخصية اختبار GLB حقيقية في الاستوديو (2026-12-23)
**ما تغيّر:** أُضيفت شخصية رجل عادية حقيقية (ليست مرسومة برمجيًا) إلى الاستوديو: `public/mocap/characters/rpm-man.glb` — أفاتار Ready Player Me/Wolf3D بهيكل متقدم مدقّق من ملف GLB نفسه: **67 مفصلاً** (عمود فقري 3 طبقات، عيون، أصابع كاملة 3+1×5 لكل يد = 40 مفصل إصبع، أصابع قدم) بأسماء Mixamo القياسية، وزر في الاستوديو «شخصية رجل GLB تجريبية» يحمّلها بنقرة ويسجّل خريطتها تلقائيًا. النسبة: CC-BY-4.0 من مخزن BabylonJS/Assets — انظر `public/mocap/characters/ATTRIBUTION.txt` (المصدر أيضًا يذكر mixamo.com). حجم الملف 9.4MB.

**الدليل:** `npm run mocap:verify` القسم 8 الجديد: 67 مفصلاً، 40 مفصل إصبع، الخريطة التلقائية كاملة (0 مفقود). باقي التحقق البصري في متصفح ما زال `NOT VERIFIED`.

## Mocap Studio — استوديو الالتقاط الحركي `/mocap` (2026-12-23)
**الحالة:** منفّذ على الويب (فرع `arena/982e7aaa-rws2`)؛ التحقق البصري على هاتف حقيقي وملف GLB حقيقي وتشغيل GPU خارجي حقيقي ما زالت `NOT VERIFIED` (انظر `docs/MOCAP-VALIDATION.md`).

**ما تغيّر:** استوديو فيديو→حركة 3D→شخصية متحركة داخل محرك RWS2 الحالي: استيراد/قصّ فيديو، إعادة بناء على الجهاز بـ MediaPipe Pose + رفع هندسي للعظام (تقدير 2.5D مصرّح به، لا FlowHMR)، أو اختياريًا عبر جسر GPU محلي يشغّل RGB MoCap CLI (موافقة صريحة فقط). صيغة حركة قابلة لإعادة الاستخدام `rws2-motion` v1 في `src/mocap/` (هيكل مصدر، إطارات كواتيرنيون، ثقة، تماسّات، سجل تصحيح؛ الخام منفصل دائمًا عن المصحّح)، إسقاط هيكلي بتعرف تلقائي Mixamo/UE/VRM + محرّر خريطة عظام وملفات تعريف، تصحيح تماسّات (كشف + تثبيت قدم/يد CCD + أرضية + حدود مفاصل + تنعيم) بمقاييس قبل/بعد، تشغيل متزامن مع الفيديو وكاميرات أمام/جانب/خلف/أعلى/حرّة، مشاريع IndexedDB تُفتح بلا إعادة استدلال، وتصدير JSON/BVH/GLB. دراسة النموذج المرجعي وقرارات الجدوى في ADR-0004.

**الدليل:** `npm run mocap:verify` ناجح بالكامل (32 فحصًا + فيديو حقيقي: 259 إطارًا من عينة RGB-MoCap، كشف وضعية 95.9%، انزلاق قدم 0.726←0.418 م/ث واهتزاز 64.1←17.9 بعد التصحيح)؛ `npx next typegen` + `tsc --noEmit` + `next build` ناجحة (مسار `/mocap`)؛ ESLint نظيف للملفات الجديدة. تفاصيل القياسات والحدود الصريحة في `docs/MOCAP-VALIDATION.md`.

**ما لم يُختبر (`NOT VERIFIED`):** العرض البصري في متصفح (لا متصفح في بيئة الوكيل)، شخصية GLB/FBX حقيقية من مستخدم (FBX غير مدعوم حاليًا — حوّل إلى GLB)، تشغيل RGB MoCap على GPU/Windows حقيقي عبر الجسر (مُختبر ضد CLI وهمي فقط)، وقياسات ذاكرة/حرارة/بطارية على هاتف Android فعلي.

## 25.0.1-hybrid / Android 3.1.21 (323) — تحسين توليد المشهد البحري من القصة
**الحالة:** جاهز للنشر عبر Android release workflow؛ يرفع VERSION_CODE إلى 323.

**ما تغيّر:** تحسين `openStoryComposer` / `generateMarineStoryScene` ليولّد حتى 5 لقطات مترابطة مع تصاعد الرياح حسب وجود عاصفة، اختيار إضاءة ليلية/ضبابية/ذهبية حسب النص، زر قصة بحرية افتراضية، وتفعيل الأشرطة السينمائية تلقائيًا. يبقى التوليد محليًا حتميًا بدون خدمات خارجية. يحتفظ بـ applicationId ومسار التوقيع والتحديث.

**الدليل:** الكود في `android/src/studio/rakanws/mobile/StudioSceneActivity.java` (commit 9e490e3 وما قبله). سيتم التحقق من بناء APK بعد تشغيل workflow.

**ما لم يُختبر (`NOT VERIFIED`):** تثبيت على جهاز حقيقي، معاينة 3D الفعلية، تصدير MP4 واستمرارية المشروع. لا محاكاة محيط/سفينة إجرائية كاملة بعد؛ المشهد يعتمد على استوديو الشخصيات الحالي مع أجواء وإضاءة معدّلة وتموجات/تمايل بسيط.

## 25.0.0-hybrid / Android 3.1.20 (322) — إنشاء مشهد بحري قصير من قصة عربية
## 25.0.0-hybrid / Android 3.1.20 (322) — إنشاء مشهد بحري قصير من قصة عربية
**الحالة:** منشور في GitHub Releases كـ`v3.1.20`؛ آخر إصدار (Latest) ورابط بياناته متاح للتطبيق.

**ما تغيّر:** إضافة مسار إدخال قصة محليًا في Android StudioSceneActivity، توليد أربع لقطات قابلة للمعاينة والتسجيل باستخدام Timeline وMP4 الحاليين، وتحريك السفينة وتموجات الماء. رفع رقم Android إلى `322 / 3.1.20` مع الحفاظ على `applicationId` وشهادة التوقيع ومسار التحديث.

**الدليل:** Android Actions run `50593465223` نجح في بناء arm64 NDK، تجميع APK وتوقيعه والتحقق منه، اختبارات بيانات الإصدار وDelta، ونشر `v3.1.20`. الأصول المنشورة: APK كامل، `update.json`, `checksums.txt`, وDelta من `v3.1.19`.

**ما لم يُختبر (`NOT VERIFIED`):** التثبيت من شاشة التحديثات على هاتف فعلي، تجربة إنشاء المشهد ومراجعة الفيديو المحفوظ، واستمرار المشاريع بعد التحديث.

## 25.0.0-hybrid / Android 3.1.19 (321) — 7 حركات GLB 2.0 + إخراج سينمائي MP4 (Letterbox + ترجمة عربية) + 4 أجواء إضاءة / Android 3.1.19 (321) — 7 حركات GLB 2.0 + إخراج سينمائي MP4 (Letterbox + ترجمة عربية) + 4 أجواء إضاءة
**السبب:** تنفيذ طلب المالك بعد تأكيد نجاح `v3.1.18 (320)` («نجح التالي»): ترقية المحرك إلى معلم `Engine 25.0` دون أي أذونات Android جديدة.

**ما تغيّر:**
- **حركتان جديدتان في C++20 و`GLB 2.0` (`7` حركات كاملة!) + توسعة `Pose Editor` (`character_animation.h`, `smooth_character_mesh.h`, `skeleton_rig_v2.h`, `engine_core.cpp`, `CharacterDefinitionModel.java`, `CharacterEditorActivity.java`):**
  - إضافة **`Victory` (`clipId=6`)** و**`Stealth` (`clipId=7`)** مع تضمين جميع الحركات الـ **7 (`Idle`, `Walk`, `Wave`, `Combat`, `Talk`, `Victory`, `Stealth`)** داخل ملف `.glb` الملوّن (`236,104 B`, `11` خامة PBR, `36` عظمة).
  - إضافة منزلقَي **`رفع الكتفين` (`params[34]`)** و**`نزول الركبتين / وقفة قتالية` (`params[35]`)** مع تعويض ارتفاع الجذر لإبقاء القدمين على الأرض، وتوافق خلفي كامل (`params[0..33]`, `JNI = 23`).
  - إضافة **4 شرائح تعبيرات وجه سريعة** (`طبيعي`, `سعيد`, `غاضب`, `مندهش`) داخل تبويب الحركة والوضعيات.
- **إخراج سينمائي مدمج داخل `MP4` (`StudioVideoRecorder.java`, `StudioSceneActivity.java`):**
  - أشرطة سينمائية اختيارية **`Letterbox 2.39:1`** + **ترجمة عربية RTL مدمجة داخل الفيديو** + **شارة اسم المتحدث النشط** + **علامة `RAKAN WS · STUDIO`** مرسومة مسبقًا لمرة واحدة في بدء التسجيل لتفادي أي عبء على الإطارات!
  - **5 نصوص حوار عربية جاهزة + `نص مخصّص`** (عبر `AlertDialog`).
  - **إصلاح الحالة الانتقالية لزر `toggleMp4Recording()`:** يعرض `⏳ ...` / `⏳ حفظ` حتى يؤكّد خيط GL بدء/إيقاف `MediaCodec`.
- **4 أجواء إضاءة سينمائية + مشهدَي `احتفال النصر` و`تسلل تكتيكي` (`StudioSceneActivity.java`):**
  - أوضاع **`افتراضي الاستوديو` / `غروب ذهبي` / `ليل نيون` / `فجر ضبابي`** لجميع الاستوديوهات السبعة، و`8` مشاهد كوريغرافيا جاهزة.
- رفع `version.properties` إلى `321 / 3.1.19` و`rakan_engine_version()` إلى `25.0.0-hybrid`.

**الدليل:** `ASan+UBSan` نظيف، `STRICT_V25_GLTF2_VALID_OK nodes=37 mats=11 anims=['Idle', 'Walk', 'Wave', 'Combat', 'Talk', 'Victory', 'Stealth'] bytes=236104`، `ALL_CPP_TESTS_PASSED=52`، `MOCK_JNI_BRIDGE_V25_COMPILED_OK` (`JNI_SYMBOLS_MATCH_COUNT=23`)، `JAVA_STATIC_CHECK_OK=8`، أذونات ثابتة (`INTERNET`, `REQUEST_INSTALL_PACKAGES`)، `inventory:check` PASS، `acos:check` PASS، `acos:test` 20/20 PASS.

**ما لم يُختبر (`NOT VERIFIED`):** تجميع NDK و`javac/d8` يتمّان في GitHub Actions؛ التحقق البصري الفعلي من أشرطة `Letterbox 2.39:1` والترجمة العربية واتجاهها RTL داخل `.mp4`، وأجواء الإضاءة الـ 4 واستيراد `.glb` بـ 7 حركات في Blender/Godot على `SM-N986U` تبقى `NOT VERIFIED` حتى يُثبَّت `v3.1.19`.

## 24.0.0-hybrid / Android 3.1.18 (320) — فيديو MP4 720p HD بصوت AAC متزامن + حركتا قتال وحوار + مخرج صوت ومتحدثين
**السبب:** تنفيذ طلب المالك بعد تأكيد نجاح `v3.1.17 (319)` («جاهز التالي»): استكمال منظومة الإنتاج السينمائي على الهاتف دون أي أذونات Android جديدة.

**ما تغيّر:**
- **فيديو `MP4` بدقة `720p HD / 360p` مع مسار صوت `AAC-LC` حقيقي (`StudioVideoRecorder.java`, `WavLipSyncHelper.java`, `StudioSceneActivity.java`):**
  - إضافة **`decodePcm16Mono(byte[])`** لدعم فك ترميز ملفات `RIFF/WAVE PCM` (`8/16-bit`, أحادي/ستيريو) من الصوت التجريبي أو من ملف `.wav` مستورد عبر SAF (`ACTION_OPEN_DOCUMENT`).
  - ترقية **`StudioVideoRecorder`** إلى دقة اختيارية **`720p HD (1280×720, 4.2 Mbps)` / `360p سريع (640×360, 1.8 Mbps)`** مع مسار صوت **`audio/mp4a-latm` AAC-LC @ 96kbps** متزامن تمامًا مع إطارات الفيديو داخل نفس حاوية `.mp4` (وتراجع آمن لصامت عند عدم توفر مشفّر AAC).
- **مخرج الصوت وتبادل المتحدثين على المسرح (`StudioSceneActivity.java`):**
  - أزرار **`🎙 صوت عربي تجريبي`** و**`📂 استيراد WAV`** و**`🔇 صامت`** واختيار المتحدث (**`تبادل تلقائي` / `أ` / `ب` / `ج` / `د` / `بلا حركة شفاه`**) حيث يستخدم المتحدث النشط **WAV RMS Lip Sync + حركة `Talk`** بينما ينظر الباقون نحوه (`Look-At`)!
- **حركتان جديدتان في C++20 وGLB 2.0 + توسعة `Pose Editor` (`character_animation.h`, `smooth_character_mesh.h`, `skeleton_rig_v2.h`, `engine_core.cpp`, `CharacterDefinitionModel.java`, `CharacterEditorActivity.java`):**
  - إضافة **`Combat` (`clipId=4`)** و**`Talk` (`clipId=5`)** وتضمين **جميع الحركات الـ 5 (`Idle`, `Walk`, `Wave`, `Combat`, `Talk`)** داخل ملف **`GLB 2.0`** المصدَّر (`217,448 B`).
  - إضافة مشهدَي **`مبارزة قتالية`** و**`حوار سينمائي`** إلى الاستوديوهات السبعة.
  - إضافة منزلقَي **`ثني المرفقين` (`params[32]`)** و**`إمالة الرأس التعبيرية` (`params[33]`)** مع الحفاظ على التوافق الخلفي الكامل (`params[0..31]` و`JNI = 23`).
- رفع `version.properties` إلى `320 / 3.1.18` و`rakan_engine_version()` إلى `24.0.0-hybrid`.

**الدليل:** `ASan+UBSan` نظيف، `STRICT_V24_GLTF2_VALID_OK nodes=37 mats=11 anims=['Idle', 'Walk', 'Wave', 'Combat', 'Talk'] bytes=217448`، `ALL_CPP_TESTS_PASSED=52`، `JNI_SYMBOLS_MATCH_COUNT=23`، `JAVA_STATIC_CHECK_OK=8`، أذونات ثابتة (`INTERNET`, `REQUEST_INSTALL_PACKAGES`)، `inventory:check` PASS، `acos:check` PASS، `acos:test` 20/20 PASS.

**ما لم يُختبر (`NOT VERIFIED`):** تجميع NDK و`javac/d8` يتمّان في GitHub Actions؛ تسجيل فيديو `MP4 720p + AAC` فعليًا، مزامنة الصوت مع الشفاه على `SM-N986U`، أداء 4 شخصيات × 36 عظمة، واستيراد `.glb` بـ 5 حركات في Blender/Godot تبقى `NOT VERIFIED` حتى يُثبَّت `v3.1.18`.

## 23.0.0-hybrid / Android 3.1.17 (319) — GLB 2.0 ملوّن (11 خامة PBR + 3 حركات) + فيديو MP4 + حتى 4 شخصيات + محرر وضعيات يدوي
**السبب:** تنفيذ طلب المالك بعد تأكيد نجاح `v3.1.16 (318)` («نجح الامر التالي»): دمج المحاور الثلاثة المقترحة في إصدار متكامل واحد دون أي أذونات Android جديدة.

**ما تغيّر:**
- **تصدير `GLB 2.0` ملوّن وكامل (`engine/character/skeleton_rig_v2.h`, `engine/core/engine_api.h`, `engine_core.cpp`, `jni_bridge.cpp`):**
  - إضافة **`rakan_engine_character_export_glb_ex`** و**`nativeExportGlbColored`** (`JNI = 23` مع توافق خلفي كامل مع `nativeExportGlb`).
  - فصل مثلثات الشبكة حسب `SmoothMaterialId (0..10)` إلى **11 primitive/material PBR `metallicRoughness`** بألوان خطية دقيقة (`sRGB → linear`) بما فيها المعدن والدرع (`metallicFactor: 0.70 / 0.88`).
  - تضمين **3 مقاطع حركة هيكلية كاملة `animations[]` (`Idle`, `Walk`, `Wave`)** بكواترنيون وحدة `VEC4` مطابق تمامًا لترتيب `R = Rz * Ry * Rx` في المحرك!
- **تسجيل وتصدير فيديو `H.264 MP4` من الاستوديوهات الـ 7 (`StudioVideoRecorder.java`, `UpdateFileProvider.java`, `StudioSceneActivity.java`):**
  - تسجيل `640×360` @ `20 FPS` باستخدام **`MediaCodec` (`COLOR_FormatYUV420Flexible` / `Image.getPlanes()`) + `MediaMuxer`** (صفر مكتبات خارجية وصفر أذونات جديدة).
  - زر **`● MP4` / `⏹ MP4`** داخل شريط المشهد والـ Timeline مع فتح قائمة المشاركة/الحفظ عبر `UpdateFileProvider` (`video/mp4`).
- **حتى 4 شخصيات معًا على المسرح (`StudioSceneActivity.java`):**
  - التبديل بين **`2` / `3` / `4` شخصيات** بتشكيل سينمائي وتوجيه `Look-At` وظلال ووضع `X-Ray 36 عظمة` للجميع مع حفظ الاختيارات لكل استوديو.
- **محرر وضعيات يدوي (`Pose Editor` — `params[28..31]`, `CharacterEditorActivity.java`, `CharacterDefinitionModel.java`):**
  - منزلقات **`ميل الجذع`**, **`رفع الذراع اليسرى`**, **`رفع الذراع اليمنى`**, **`فتح الفك اليدوي`** مع زر **`إعادة ضبط الوضعية اليدوية`** — تؤثر مباشرةً على المجسّم وهيكل الـ 36 عظمة معًا.
- رفع `version.properties` إلى `319 / 3.1.17` و`rakan_engine_version()` إلى `23.0.0-hybrid`.

**الدليل:** `ASan+UBSan` نظيف، `STRICT_V23_GLTF2_VALID_OK nodes=37 mats=11 prims=11 tris=4038 anims=['Idle', 'Walk', 'Wave'] bytes=197732` (تحقق من وحدة جميع كواترنيونات الحركة ومحاذاة `bufferViews`)، `ALL_CPP_TESTS_PASSED=52`، `JNI_SYMBOLS_MATCH_COUNT=23`، `JAVA_STATIC_CHECK_OK=7`، أذونات ثابتة (`INTERNET`, `REQUEST_INSTALL_PACKAGES`)، `inventory:check` PASS، `acos:check` PASS، `acos:test` 20/20 PASS.

**ما لم يُختبر (`NOT VERIFIED`):** تجميع NDK و`javac/d8` يتمّان في GitHub Actions؛ تسجيل فيديو `MP4` فعلي عبر `MediaCodec`، أداء 4 شخصيات × 36 عظمة، واستيراد `.glb` الملوّن بالحركات في Blender/Godot على `SM-N986U` تبقى `NOT VERIFIED` حتى يُثبَّت `v3.1.17`.

## 22.0.0-hybrid / Android 3.1.16 (318) — GLB 2.0 مكسوّ بالأوزان (Skins/JOINTS_0/WEIGHTS_0/IBM) + مسجّل مشاهد Timeline + إزالة Vercel
**السبب:** تنفيذ طلب المالك بعد تأكيد نجاح `v3.1.15 (317)` («ممتاز انت تفاجئني كل مره»): مواصلة التطوير في الواقعية والاستوديوهات وإزالة جميع عناصر Vercel الخارجية المرتبطة بالمشروع.

**ما تغيّر:**
- **تصدير `GLB 2.0` مكسوّ حقيقي (`skins` + `JOINTS_0` + `WEIGHTS_0` + `inverseBindMatrices`) (`engine/character/skeleton_rig_v2.h`, `engine/core/engine_core.cpp`):**
  - حساب أوزان **Dual-Weight Linear Blend Skinning** تلقائيًا لكل رأس (`2,183` رأسًا × 2 أقرب عظمتين، مجموع الأوزان = `1.0` بدقة تامة) مع `inverseBindMatrices` (`36 × MAT4` مطابقة عمودًا بعمود لمعكوس وضعية الراحة!).
  - تصدير العقد الـ `37` (`0..35` العظام + `36` الشبكة المربوطة عبر `"skin":0`) و`min`/`max` لمحاذاة معيار Khronos `glTF 2.0` للعمل الفوري داخل **Blender / Godot / Unity / Three.js**.
  - **إصلاح خطأ حقيقي مُكتشف بـ `ASan` ومُدقِّق glTF:** في `v3.1.15` كان `buildExtendedRig36()` يخزّن `b.name.c_str()` كمؤشر معلّق (`dangling pointer`) لكائن محلي منتهٍ — أُصلح بتخزين `std::string name` مباشرةً.
- **مسجّل المشاهد السينمائية (Timeline) وجزيئات الرياح (`StudioSceneActivity.java`):**
  - حفظ وتشغيل حتى **8 لقطات مفتاحية (Key Shots)** لكل استوديو مع انتقال ناعم `smoothstep` بين الكاميرا والرياح والمشهد ووضع الهيكل، ومحفوظ تلقائيًا عبر `SharedPreferences`.
  - إضافة **قرص شمس/قمر أفقي** و**مشاعل/فوانيس/أبراج نيون** و**28 جزيئة جوّية ثلاثية الأبعاد تتحرك فعليًا بسرعة `studioWind`** ملوّنة حسب كل استوديو.
- **مفتاح الألوان التشريحية الـ 5 داخل محرر الشخصيات (`CharacterEditorActivity.java`):**
  - ظهور شريط تعريف ملون تلقائيًا عند تفعيل وضع `X-Ray` أو `عظام` يوضّح مجموعات العظام الـ 36.
- **إزالة مشاريع Vercel الخارجية وتنظيف المستودع:**
  - حذف مشروعي Vercel `rws2` (`prj_CCKNdP5KTWry4ExwNE3ZjamLVbvy`) و`rws2-ve5w` (`prj_kNMwwHcKZXWhGGjdVHJ36RRbSR3V`) وتأكيد رجوع `projects: []` للبحث `rws2`؛ وتحديث `docs/inventory/`, `docs/INDEX.md`, `docs/BASELINE.md`, `docs/commands/*`, `OPEN_QUESTIONS.md`, `HANDOFF.md`.
- رفع `version.properties` إلى `318 / 3.1.16` و`rakan_engine_version()` إلى `22.0.0-hybrid`.

**الدليل:** `ASan+UBSan` نظيف على `character_rig36_physics_test.cpp`، `STRICT_GLTF2_SKIN_VALID_OK nodes=37 joints=36 verts=2183 glb=168000B`، `IBM_COL_MAJOR_EXACT_MATCH_ALL_36_BONES_OK`، `ALL_CPP_TESTS_PASSED=52` بصفر تحذيرات، مع تحديث فهرس المستودع واجتياز `inventory:check` و`acos:check`/`acos:test`.

**ما لم يُختبر (`NOT VERIFIED`):** تجميع NDK و`javac/d8` يتمّان في GitHub Actions؛ استيراد `GLB` المكسوّ في Blender/Godot وتشغيل Timeline والجزيئات وقياسات `FPS/RAM` على الهاتف المادي `SM-N986U` تبقى `NOT VERIFIED` حتى يُثبَّت `v3.1.16`.

## 21.0.0-hybrid / Android 3.1.15 (317) — هيكل عظمي شبكي 36 عظمة + فيزياء الحركة/2-Bone IK + مخرج الاستوديوهات 3D
**السبب:** تنفيذ طلب المالك بعد تأكيد نجاح `v3.1.14 (316)` («نجح الامر»): تطوير فيزياء الحركة، توسيع شبكة العظام ببناء العظام بشكل شبكي مرئي، وتعميق الربط بالاستوديوهات.

**ما تغيّر:**
- **هيكل عظمي شبكي متكامل من `36 عظمة` (`engine/character/skeleton_rig_v2.h`):**
  - توسيع `StandardHumanoidRig` من 20 إلى **36 عظمة هرمية** (`Jaw`, `LeftEye`/`RightEye`, أصابع اليدين `Thumb/Index/Middle`، أصابع القدمين `LeftToe/RightToe`، وسلاسل الفيزياء الثانوية `HairTailMid/Tip`, `DrapeLeft/Right`, `SkirtHem`).
  - بناء **شبكة عظام ثمانية الأوجه (Blender-style diamonds)** جاهزة للرسم على GPU ملوّنة حسب 5 مجموعات تشريحية (عمود فقري ذهبي، ذراعان وأصابع سماوي، ساقان وأقدام أخضر، رأس وفك وعينان بنفسجي، فيزياء شعر وثوب برتقالي).
  - ترقية `rakan_engine_character_export_glb` ليصدّر **GLB 2.0 كامل يضم العقد الـ 36 الهرمية** (`nodes[0..35]`) مع الشبكة.
- **فيزياء الحركة و2-Bone IK (`engine/character/motion_physics.h`):**
  - حل `solveTwoBoneLegIK` (قانون جيب التمام) للورك والركبة والكاحل مع تثبيت القدم على `y=0` لمنع الانزلاق أو اختراق الأرضية.
  - دوران معاكس بين الحوض والصدر + تنفس طبيعي + انثناء الأصابع + دفع أصابع القدمين (`Toe-Off`) + **توجيه نظر متعدد العظام (`Look-At`)** يوزّع زاوية الالتفات بين الرقبة (`30%`) والرأس (`50%`) والعينين (`20%`).
  - فيزياء رياح وتخميد نابضي (`windStrength` + `physicsDamping`) تحرّك فعلياً رؤوس شبكة **الشماغ، ذيل الحصان، وذيل الثوب** وعظامها معاً.
- **معاينة `X-Ray` للعظام + مخرج استوديوهات 3D (`StudioShaderHelper.java`, `CharacterEditorActivity.java`, `StudioSceneActivity.java`):**
  - وضع عرض 3 مراحل: **مجسّم فقط ← مجسّم + هيكل 36 عظمة X-Ray ← هيكل فقط** داخل كلٍّ من المحرر والاستوديوهات السبعة!
  - 6 زوايا **كاميرا مخرج سينمائية** بانتقال زنبركي ناعم + `Look-At` تلقائي بين الشخصيتين في `حوار`/`مواجهة` + منزلقات رياح وتخميد + **حفظ تلقائي لكل استوديو** عبر `SharedPreferences`.
- رفع `version.properties` إلى `317 / 3.1.15` و`rakan_engine_version()` إلى `21.0.0-hybrid` (`params[28]` متوافق خلفياً مع `24`/`25`).

**الدليل:** `ALL_CPP_TESTS_PASSED=52` (`-Wall -Wextra -Werror -fno-exceptions -Iengine`)، `RIG36_PHYSICS_TESTS_PASSED (bones=36, rigMeshTris=568, kneeDeg=53.2341, rigGlb=121128B)`، `CHARACTER_SMOOTH_MESH_TESTS_PASSED (build=271us)`، `C_API_V21_0_OK ver=21.0.0-hybrid bones=36 charTris=4038 rigTris=568 rigGlbBytes=121336`، تطابق **22** دالة JNI، وفحوص Java 8 و`inventory:check` و`acos:check`/`acos:test`.

**ما لم يُختبر (`NOT VERIFIED`):** تجميع NDK و`javac/d8` يتمّان في GitHub Actions؛ القياسات الحية على الهاتف المادي `SM-N986U` (أرقام FPS/RAM مع رسم شبكتَي عظام 36×2 و`X-Ray`، واستيراد ملف `GLB` الـ 36 عظمة في Blender) تبقى `NOT VERIFIED` حتى يُثبَّت `v3.1.15`.

## 20.2.0-hybrid / Android 3.1.14 (316) — جودة الشخصية + WAV RMS Lip Sync + مشاهد الاستوديوهات 3D + Shadow Map ومقياس الأداء
**السبب:** تنفيذ المحاور الأربعة (`1` + `2` + `3` + `4`) المطلوبة بعد تأكيد نجاح `v3.1.13 (315)` على الهاتف المادي («نجح الامر»).

**ما تغيّر:**
- **1. ترقية جودة الشخصية والخامات الإجرائية (`smooth_character_mesh.h` + `StudioShaderHelper.java`):**
  - تسريحتان جديدتان (`ponytail` ذيل حصان، `shemagh` شماغ وعقال تراثي)، زي جديد (`thobe` ثوب طويل مع شريط أمامي)، و4 إكسسوارات (`none`, `glasses`, `backpack`, `circlet`).
  - تحسينات هندسية (ياقة، إبزيم حزام، نعل حذاء، إبهام لليد، دقة حلقات أعلى) وتصحيح ترتيب قنوات الألوان `SmoothMaterialId 5..10` (العيون والقزحية والحواجب وجوف الفم والشفاه والمعدن).
  - تفاصيل إجرائية داخل `FS_SMOOTH` (بدون تضخيم ملفات): مسام وتورّد بشرة، لمعان خصل الشعر، نسيج قماش للعلوي/البنطال، حبيبات جلد للحذاء، وشبكة أرضية متدرجة.
- **2. Lip Sync صوتي حقيقي بملف WAV (`wav_lip_sync.h` + `WavLipSyncHelper.java`):**
  - محلل `RIFF PCM 8/16-bit` أحادي/ثنائي القناة في C++20 مع غلاف طاقة `RMS` ومعدل عبور الصفر `ZCR` للتمييز بين الصوائت (`AA`/`EE`/`OH`/`OU`) والاحتكاكيات (`SS`/`FF`) والصمت (`Sil`).
  - اختبار `engine/tests/character_wav_lip_sync_test.cpp` ودوال C API/JNI `rakan_engine_character_load_wav` / `rakan_engine_character_eval_wav_lip_sync` ومواءمة أسماء `VisemeChannel` الـ 15 كاملةً.
  - زر **«🎙 صوت WAV تجريبي»** (توليد موجة نطق عربية مسموعة فورًا) + **«📂 استيراد WAV»** عبر SAF بدون أي أذونات + عداد طاقة `RMS` حيّ.
- **3. ربط الشخصيات المحفوظة بالاستوديوهات السبعة 3D (`StudioSceneActivity.java`):**
  - مشهد OpenGL ES 3.0 فوري يعرض شخصيتين محفوظتين من `CharacterLibraryStore` داخل أيٍّ من الاستوديوهات السبعة (`android/studios.json`) مع إضاءة وأرضية وديكورات خاصة بكل استوديو و4 أوضاع كوريغرافيا (`مواجهة`, `حوار مع Lip Sync`, `عرض وتقديم`, `مسيرة ثنائية`).
  - ربط مباشر من `StudioHubActivity` (زر رئيسي + زر `3D` لكل استوديو) ومن شريط `StudioActivity` ومن `CharacterEditorActivity`.
- **4. Shadow Map حقيقي (`1024×1024` 3×3 PCF) + عداد `FPS/RAM` اختياري (`StudioShaderHelper.java`):**
  - FBO عمق مادي مع رجوع آمن لظل التلامس إذا لم يكتمل FBO على أي تعريف GPU.
  - زر **«أداء»** اختياري يعرض FPS وزمن الإطار ووقت بناء شبكة C++20 وذاكرة Java/Native/المتاحة فعليًا على الجهاز.
- رفع `version.properties` إلى `316 / 3.1.14` و`rakan_engine_version()` إلى `20.2.0-hybrid`.

**الدليل:** `ALL_CPP_TESTS_PASSED=51` (`-Wall -Wextra -Werror -fno-exceptions -Iengine`)، `CHARACTER_SMOOTH_MESH_TESTS_PASSED (verts=2008, tris=3744, build=279us, glb=109928B)`، `C_API_V20_2_OK (vc=2183, tris=4038, wavFrames=25, wavJaw=22, wavRms=0.988)`، نجاح `jni_bridge.cpp` (`-D__ANDROID__` ومحاكاة `jni.h`)، تطابق 19 دالة JNI، وفحوص Java 8 و`inventory:check` و`acos:check`/`acos:test`.

**ما لم يُختبر (`NOT VERIFIED`):** تجميع NDK و`javac/d8` يتمّان في GitHub Actions؛ القياسات الحية على الهاتف المادي `SM-N986U` (أرقام FPS/RAM مع `PCF 1024`، جودة الصوت والمزامنة مع WAV، وظهور شخصيتين في `StudioSceneActivity`) تبقى `NOT VERIFIED` حتى يُثبَّت `v3.1.14`.

## 20.1.0-hybrid / Android 3.1.13 (315) — شبكة بشرية ناعمة + Lip Sync حيّ + إضاءة استوديو وGLB مباشر
**السبب:** تفعيل البنود `1` و`2` و`3` المطلوبة بعد تثبيت وقبول `v3.1.12 (314)` على الهاتف المادي: ترقية العرض ثلاثي الأبعاد من مكعبات مفصلية إلى شبكة إجرائية ناعمة من C++20 عبر JNI، تفعيل مزامنة الشفاه الحية على `VisemeChannel` (`MIM-221`)، وترقية واجهة وإضاءة الاستوديو وإضافة تصدير/فحص/مشاركة GLB 2.0 مباشرةً على Android بدون أذونات تخزين.

**ما تغيّر:**
- وحدتا C++20 جديدتان في `engine/character/`:
  - `lip_sync.h` (`LipSyncController` على `VisemeChannel` مع فك UTF-8 عربي/إنجليزي + ثنائي `th` + مساعد غلاف RMS وحماية `NaN`) مع اختبار `engine/tests/character_lip_sync_test.cpp`.
  - `smooth_character_mesh.h` (`SmoothMaterialId` 0..10، `buildSmoothCharacter` و`buildSmoothCharacterBuffer` بتنسيق 7 float متداخل، جسم/أطراف/جذع/عنق/أحذية منحوتة + `buildHeadMesh` + `ExpressionController` + شفاه/جوف فم متحرك + شعر Hair Cards + طبولوجيا ثابتة أثناء الرمش والنطق) مع اختبار `engine/tests/character_smooth_mesh_test.cpp`.
- ترقية C API وJNI (`engine/core/{engine_api.h,engine_core.cpp,jni_bridge.cpp}`) إلى `20.1.0-hybrid` بإضافة `rakan_engine_character_build_mesh`, `rakan_engine_character_lip_sync`, `rakan_engine_character_export_glb`, `rakan_engine_character_validate_glb` (وإضافة `UpdateFileProvider` لنوع MIME `model/gltf-binary`).
- ترقية Android (`NativeEngineBridge.java`, `CharacterDefinitionModel.java`, `CharacterEditorActivity.java`):
  - مظلل GLES 3.0 لكل مادة PBR + Wrap-SSS + ACES مع حماية `pow()` على GPUs المحمولة + 3 أوضاع إضاءة (استوديو/ذهبي/نيون) + منصة دائرية وظل تلامس + رجوع آمن (`Java fallback`) إذا تعذّر JNI.
  - تكبير بإصبعين (`ScaleGestureDetector`) + تركيز كاميرا على الوجه/كامل + رمش تلقائي + منزلقات وجه إضافية (`عرض الأنف`, `ارتفاع الحاجب`, `طول الذقن`, `اتجاه النظر`, `مفاجأة`) + بطاقة نطق عربي/إنجليزي وشارة `Viseme`.
  - تصدير وفحص/استيراد `GLB 2.0` عبر Android SAF (`ACTION_CREATE_DOCUMENT`/`ACTION_OPEN_DOCUMENT`) ومشاركة عبر `UpdateFileProvider` بدون أي أذونات تخزين.
- رفع `version.properties` إلى `315 / 3.1.13`.

**الدليل:** `ALL_CPP_TESTS_PASSED=50` (`-Wall -Wextra -Werror -fno-exceptions -Iengine`)، `C_API_V20_1_OK` (`verts=1668`, `tris=3120`, `build=269us`, `glb=91560B`, `lipDelta=0.0144m`)، نجاح تجميع `jni_bridge.cpp` مع `-D__ANDROID__` ومحاكاة `jni.h`، تطابق 17 دالة JNI بين Java وC++، ونجاح فحص Java 8 الساكن وفحوص المستودع (`inventory:check`, `acos:check`, `acos:test`, اختبارات delta/metadata).

**ما لم يُختبر (`NOT VERIFIED`):** تجميع NDK الفعلي و`javac/d8` يتمّان في GitHub Actions؛ القياسات الحية على الهاتف المادي `SM-N986U` (معدل الإطارات FPS/الذاكرة/الحرارة، المظهر الفعلي للشبكة الناعمة، سلوك الـSAF ومشاركة GLB) تبقى `NOT VERIFIED` حتى يُثبَّت الإصدار على الجهاز.

## 20.0.0-hybrid / Android 3.1.12 (314) — إتمام Character Engine 20 ومحرر الشخصيات الأصلي
**السبب:** إتمام المهام المتبقية (`MIM-220`–`MIM-227`) ضمن معلم `Character Engine 20 — Hybrid Realistic` وإصلاح عطل تضمينات CI في `native-engine.yml`.

**ما تغيّر:**
- وحدات C++20 في `engine/character/`: `pbr_material.h`, `facial_rig.h`, `humanoid_skinning.h`, `character_animation.h`, `modular_appearance.h`, `character_physics.h`, `sha256.h`, `rkc_container.h` (محدّث), `glb_character_bridge.h` مع 7 اختبارات وحدة ومقاييس أداء على host CPU (`-Wall -Wextra -Werror -fno-exceptions`).
- ربط `engine/core/engine_api.h`, `engine_core.cpp`, `jni_bridge.cpp` بدالتَي `rakan_engine_character_stats` و`rakan_engine_character_digest` وتحديث `rakan_engine_version()` إلى `20.0.0-hybrid`.
- محرر ومكتبة شخصيات أصلية لنظام Android في `CharacterDefinitionModel.java`, `CharacterLibraryStore.java`, `CharacterEditorActivity.java` (OpenGL ES 3.0 + RTL + Undo/Redo + حفظ ذري) مع زر في `StudioHubActivity.java` ورفع `version.properties` إلى `314 / 3.1.12`.
- إصلاح `native-engine.yml` (`-Iengine`) و`engine/CMakeLists.txt` وفهرسة المستندات الناقصة في `docs/INDEX.md` لتمرير `inventory:check`.

**الدليل:** `ALL_CPP_TESTS_PASSED=48` (`-Wall -Wextra -Werror -fno-exceptions`)، نجاح فحوص ACOS وdelta/release metadata و`inventory:check`.

**ما لم يُختبر (`NOT VERIFIED`):** العرض المرئي واللمس واستقرار FPS/الذاكرة/الحرارة وبقاء البيانات بعد ترقية APK على هاتف مادي (`SM-N986U`). Lip Sync الصوتي مؤجَّل حتى اعتماد اختبار قنوات Viseme.

## 5.0.0 — سبعة استوديوهات ومكتبة موسّعة
**السبب:** طلب صاحب المشروع استوديوهات أكثر وأكثر تطورًا ومكتبة واسعة. الاستوديو السابق كان واحدًا بثماني شخصيات وست آليات وست بيئات.

**ما تغيّر:**
- صفحة اختيار في `/` وسبعة استوديوهات (`/studios/[id]` و`/motion`)، كلٌّ بلون ومشهد افتتاحي وأصول مقترحة، والمكتبة كاملة متاحة في أيٍّ منها.
- المكتبة: 28 شخصية (كانت 8)، 12 آلية (6)، 12 بيئة (6)، 14 جسمًا (3)، 32 حركة (16)، 8 مشاعر (5)، 22 كاميرا (12)، 14 مسارًا صوتيًا (6)، 7 مؤثرات (3)، 12 مشهدًا جاهزًا (4).
- وقت اليوم (فجر، نهار، غروب، ليل) والطقس (صافٍ، مطر، غبار، ثلج، ضباب) لكل مشهد خارجي.
- الواجهة: خط زمني بخمسة مسارات، بحث وتصنيف في المكتبة، أداة «تموضع»، حذف عنصر مع أحداثه، إعدادات المشهد (عنوان، مدة، وقت، طقس)، تبويبات حركات في لوحة الشخصية، ارتفاع الطائرات.
- الكتالوج صار مصدرًا واحدًا تُشتق منه الأنواع ودليل المخرج وفحص السيناريو.

**إصلاحات اكتُشفت أثناء العمل:** انظر WS5-001 إلى WS5-003 في `docs/ERRORS.md`.

**الدليل:** `scripts/studios-smoke.cjs` على معاينة حيّة: السبعة تُعرض وتتحرك، أعداد المكتبة مطابقة، إضافة شخصية وحركة وطقس ومؤثر تُكتب في السيناريو، سيناريو خاطئ يُرفض، كل الآليات والأجسام والشخصيات تُبنى، 40 فعلًا و22 كاميرا و12 بيئة و4 أوقات و5 أجواء و7 مؤثرات تعمل بلا خطأ تشغيل. أغلفة الصفحة الرئيسية لقطات حقيقية من المحرك.

**ما لم يُختبر أو لم يُبنَ:** الأداء على هاتف مادي (الاختبار في متصفح بلا بطاقة رسوم). الصوت يُولَّد برمجيًا ولم يُراجَع سمعًا في هذه البيئة. تصدير الفيديو يعمل بزمن العرض الحقيقي ولم يُعَد اختباره في هذا الإصدار. الرسوم ثلاثية الأبعاد مبسّطة الأشكال وليست واقعية تصويريًا. تطبيق أندرويد الأصلي ما زال لصيغة اللوحات ولا يضم هذه الاستوديوهات.


## 3.0.0 — غرفة إخراج متعددة اللقطات + Android أصلي

**السبب:** كانت الشاشة السابقة تعزف سيناريو واحدًا ولا تُسلّم فيلمًا متعدد اللقطات أو ملف APK حقيقيًا. الهدف ربط الشاشة واليد والملف بناتج يمكن تنزيله وتطويره، مع إبقاء السيناريوهات القديمة في مسارها.

**التغييرات:**

- عقد `rakan.film` بإصدار صريح ومُحقّق مراجع ومدد وعلامات. ثلاثة مواقع تصوير ثابتة، مسافر مستقل بقناة شفافية، أربع حركات كاميرا، عدسات 24/35/50/85، ومقاسان صوتيان أصليان وصمت.
- واجهة RTL، شاشة مراقبة سينمائية، تنقّل بالزمن، مسار صورة ومسار صوت، تحريك باللمس، ترتيب ونسخ وحذف اللقطات وتاريخ تراجع محلي. معرّف `stage` لا يتغير مع اسم اللقطة.
- مسودة محلية مع حفظ صريح للمشروع في PostgreSQL. جرى الحفاظ على قاعدة السيناريوهات السابقة بدل إسقاطها.
- تنزيل فيديو أو PNG أو JSON؛ مسار رسم واحد للمعاينة والإخراج. موجات الصوت مستخرجة من PCM.
- تطبيق Android مكتوب بـJava وCanvas وMediaCodec وMediaMuxer وMediaPlayer، بلا WebView أو خدمة توليد. أصول مضمّنة، حفظ محلي ومنتقي ملفات، بناء مستقل موقّع للمعاينة.
- حزمة مخرج قابلة للتنزيل، ومصدر قابل للنقل، ومسار بناء GitHub Actions. لم يُنشأ مستودع خارجي ولم يُنشر تطبيق بحساب المالك.
- المصدر والفهرس: `README.md` و`docs/EXTENSIONS.md`. تعليمات الدخول المحدثة: `AGENTS.md`. لا يوجد تغيير في معنى فصول الدستور الأصلية.

**الدليل:** `scripts/studio-smoke.mjs`، لقطة أولى مرسومة فعليًا في متصفح الهاتف المحاكى، ملف فيديو مع مساري صورة وصوت، وAPK تم التحقق من توقيعه. حدود التحقق في `docs/RELEASE-2.0.md` و`docs/ERRORS.md`.

**ما لم يُدّعَ:** تحريك هيكلي للشخصية المصورة، أو تفوق زمني على أدوات الاستوديوهات العالمية، أو نشر متجر، أو اختبار هاتف مادي لم يحدث.

## MIM-229 — Cinematic Engine 21: تصميم مسار القصة إلى فيلم طويل (2026-12-20)
**السبب:** بدء المهمة التابعة بعد إغلاق `MIM-228` لتوثيق الرؤية السينمائية الجديدة دون فتح مسار تنفيذ موازٍ.

**ما تغيّر:** أُضيف `docs/CINEMATIC-21-ARCHITECTURE.md` بجرد وحدات Native/ويب الحالية، فجوات الملكية، عقد أولي، استمرارية بحرية، مقارنة خيارات وخطة مراحل. وفي `StudioSceneActivity` أضيف إدخال قصة عربي محلي يحول النص (بقاعدة بسيطة لا AI) إلى أربع لقطات قابلة للتحرير/المعاينة على استوديو القصص، مع حركة قابلة للتكرار للسفينة وتموجات الماء، ويعيد استخدام Timeline وMP4 recorder القائمين. حُدّث فهرس الوثائق. Linear: `MIM-229` أصبح In Progress ومعلم Cinematic Engine 21 المرتبط؛ نُشر تحديث للمشروع.

**الدليل:** قراءة ملفات الوحدات المذكورة وتسجيل مساراتها؛ `git diff --check` PASS، `node scripts/check-governance.mjs` PASS، و`npm run inventory:check` PASS (45 صفًا، 50 مستندًا مفهرسًا، لا مسارات مفقودة ولا روابط مكسورة).

**ما لم يُختبر (`NOT VERIFIED`):** لم يُشغّل بناء أو اختبار أو benchmark؛ لا تحقق جهاز فعلي ولا تصيير فيلم طويل أو توافق Native v4/v5. لا قرار معماري نهائي ولا تنفيذ محرك في هذه المهمة.
