# Rakan Native Engine (`engine/`)

نواة محرك **C++20** (بدون استثناءات `-fno-exceptions`) متوافقة مع Android NDK (`arm64-v8a`) ومربوطة بـ Java/Kotlin عبر JNI.

## الوحدات

| المسار | المرحلة | الوصف |
|---|---|---|
| `core/engine_api.h`, `core/engine_core.cpp`, `core/jni_bridge.cpp` | Native 02 | عقد C ABI، دورة الحياة، وجسر JNI لـ `NativeEngineBridge` |
| `core/scene_clock.h`, `core/scene_manager.h` | Native 03 | ساعة مشهد ثابتة الخطوة (`fixed_dt = 1/60s`) وكيانات `Entity`/`Transform` |
| `core/event_bus.h`, `core/job_queue.h`, `core/resource_cache.h` | Native 03 | ناقل أحداث متزامن، طابور مهام FIFO، ومتتبع ميزانية ذاكرة الموارد |
| `renderer/camera.h`, `renderer/quality_tier.h` | Native 04 | `Mat4` (column-major)، `OrbitCamera`، ومستويات الجودة `Eco/Balanced/High/Ultra` |
| `renderer/gl_shaders.h`, `renderer/mesh_primitives.h` | Native 04 | شيدرات OpenGL ES 3.0 الأساسية ومكعب إجرائي 3D |
| `assets/asset_registry.h` | Native 05 | سجل الأصول المحلي مع منع المعرّفات المكررة |
| `animation/skeleton.h` | Native 06 | `Bone` / `Skeleton` / `Keyframe` / `AnimationClip` |
| `physics/physics_world.h` | Native 07 | `RigidBody` / `AABB` وتكامل الجاذبية وتصادم الأرضية |
| `vfx/vfx_emitter.h` | Native 08 | مؤثرات `Smoke/Fire/Dust/Rain/Sparks/Explosion` بميزانية حسب الجودة |
| `audio/audio_timeline.h` | Native 09 | مسارات `Dialogue/Music/Sfx` وتلاشي الصوت المتزامن مع `sim_time` |
| `timeline/scenario_timeline.h` | Native 10 | محول بيانات آمن فقط لـ `rakan.motion` v4 وv5 |
| `studios/studio_profile.h` | Native 11 | ملفات الاستوديوهات السبعة (`battle`, `action`, `story`, `strategy`, `explainer`, `history`, `free`) |
| `core/export_settings.h` | Native 12 | إعدادات تصدير الفيديو المحلي وعلم الإلغاء الآمن |

## التحقق والبناء

- **اختبارات الوحدة محليًا:**
  ```bash
  for src in engine/tests/*.cpp; do
    name="$(basename "$src" .cpp)"
    g++ -std=c++20 -Wall -Wextra -fno-exceptions "$src" -o "/tmp/$name" && "/tmp/$name"
  done
  ```
- **CI (GitHub Actions):** `.github/workflows/native-engine.yml` يشغّل جميع اختبارات الوحدة ويبني **`librakan_engine.so`** لمعمارية **`arm64-v8a`** باستخدام Android NDK وCMake.
