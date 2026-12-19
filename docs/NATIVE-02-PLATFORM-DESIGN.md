# Native 02.1 — تصميم منصة Android ودورة الحياة وJNI/NDK

**المرجع المعماري:** `docs/RAKAN-NATIVE-CHARTER.md` (المرحلة 2: منصة Android) · `docs/NATIVE-CONTRACTS.md`  
**الحالة:** تصميم معتمد للتنفيذ — البناء الفعلي على NDK/GPU لم يبدأ بعد (`NOT VERIFIED` على جهاز).

---

## 1. خط الأساس الحالي في `android/`

| المسار | الدور الحالي |
|---|---|
| `android/AndroidManifest.xml` | تعريف التطبيق الحالي (`studio.rakanws.mobile`) وإذون التثبيت/التحديث |
| `android/build-release.sh` | سكربت بناء وتوقيع Java/DEX مباشر بدون Gradle أو NDK |
| `android/src/studio/rakanws/mobile/` | `StudioHubActivity.java`, `UpdateActivity.java`, `UpdateManager.java`, `UpdateStatusReceiver.java` |
| `android/demo.json`, `android/studios.json` | بيانات العرض الأولي للاستوديوهات بصيغة `rakan.film` |
| `version.properties` | الإصدار المنشور حاليًا: `VERSION_CODE=306` / `VERSION_NAME=3.1.4` |

> **قيد صارم:** لا يجوز كسر معرّف الحزمة `studio.rakanws.mobile` أو المفتاح الدائم في GitHub Secrets أو سلسلة التحديث داخل التطبيق (`docs/ANDROID-IN-APP-UPDATES.md`).

---

## 2. طبقة NDK/JNI المستهدفة

```text
Kotlin / Java (UI & Lifecycle)
  └── EngineHost.kt / EngineBridge.kt
        └── JNI (librakan_engine.so — C++20, NDK)
              ├── core/ (EngineCore, SceneClock, EventBus, JobQueue)
              ├── renderer/ (OpenGL ES 3.0 backend)
              └── scene/ (SceneManager, Entity, Transform)
```

### قواعد الحدود (مرتبطة بـ `docs/NATIVE-CONTRACTS.md`)
- **الملكية:** C++ يملك حالة المشهد وموارد GPU؛ Kotlin/Java يملك `Activity` و`Surface` والأذونات وتخزين الملفات.
- **الخيوط:**
  - UI Thread: اللمس ودورة الحياة والواجهات فقط.
  - Render Thread: استدعاءات `EGL` / `OpenGL ES 3.0` فقط.
  - Physics/Update: خطوة ثابتة (`SceneClock`) منفصلة عن معدل الرسم.
- **الأخطاء:** كل دالة JNI تعيد رمز خطأ رقمي أو `Result` منظم — ممنوع تمرير استثناءات C++ عبر حدود JNI.

---

## 3. آلة حالات دورة الحياة وفقدان GPU

| الحدث (Android) | استدعاء JNI المقابل | السلوك المطلوب |
|---|---|---|
| `onCreate` | `nativeCreate(cacheDir, filesDir)` | تهيئة `EngineCore` بدون إنشاء سياق GPU بعد |
| `surfaceCreated` | `nativeSurfaceCreated(surface, width, height)` | إنشاء/استعادة سياق `EGL` و`OpenGL ES 3.0` وإعادة رفع الموارد من الذاكرة المحلية |
| `surfaceChanged` | `nativeSurfaceChanged(width, height)` | تحديث `viewport` ونسبة العرض/الارتفاع بعد تدوير الشاشة |
| `onResume` | `nativeResume()` | استئناف `SceneClock` وحلقة الرسم |
| `onPause` | `nativePause()` | إيقاف `SceneClock` وحفظ حالة المشروع المحلية |
| `surfaceDestroyed` | `nativeSurfaceDestroyed()` | تحرير مقابض GPU بأمان مع إبقاء حالة المشهد في RAM |
| `onTrimMemory(level)` | `nativeTrimMemory(level)` | تفريغ الكاش الاختياري (خامات/ظلال غير ظاهرة) |
| `onDestroy` | `nativeDestroy()` | إيقاف الخيوط وتحرير الذاكرة بالكامل |

---

## 4. إدخال اللمس والاتجاه

- تُرسل أحداث اللمس (`ACTION_DOWN`, `ACTION_MOVE`, `ACTION_UP`, `ACTION_CANCEL`) عبر `nativeTouchEvent(pointerId, action, x, y, timestampNs)`.
- دعم الإيماءات الأساسية في المحرك: سحب بإصبع واحد (Orbit)، سحب بإصبعين (Pan)، قرص (Zoom).
- عند تدوير الشاشة، لا يُعاد بناء حالة المشهد أو الكاميرا؛ يُحدَّث `viewport` فقط.

---

## 5. خطة التنفيذ المتسلسلة (المهام القادمة)

1. **`Native 02.2` — هيكل C++ وNDK في CI:** إضافة `CMakeLists.txt` ومكتبة `librakan_engine.so` مبدئية + تحديث `.github/workflows/android-release.yml` لتثبيت NDK وبناء ABI `arm64-v8a` دون كسر توقيع `studio.rakanws.mobile`.
2. **`Native 02.3` — سطح OpenGL ES 3.0 واللمس:** شاشة معاينة 3D أصلية داخل التطبيق (`NativeViewportActivity`) تستقبل اللمس وتستعيد السياق عند الإيقاف/الاستئناف والتدوير.
3. **`Native 02.4` — التحقق على الهاتف الفعلي:** نشر تحديث عبر `android-release.yml -f publish=true` واختبار فتح `NativeViewportActivity` ودورة الحياة وفقدان GPU على هاتف المالك.
