# عقود الوحدات وتوافق المشاريع (MIM-162 / Native 01.3)

تاريخ التوثيق: 2026-12-19 UTC · الفرع: `arena/18073991-rws2` · المرجع المعماري: `docs/RAKAN-NATIVE-CHARTER.md`

> هذه الوثيقة تحدّد العقود بين طبقة Android (Kotlin/Java) ونواة المحرك (C++ عبر JNI) وقواعد توافق المشاريع القديمة (`rakan.motion` v4/v5 و`rakan.film`). **لا توجد اختبارات توافق فعلية على محرك Native بعد؛ جميع اختبارات الاستيراد والترقية: `NOT VERIFIED`.**

## 1. عقد Kotlin ↔ C++ (JNI)
- **طبقة Android (Kotlin/Java):** مسؤولة عن واجهة المستخدم، دورة حياة النشاط/السطح (`SurfaceHolder` / `TextureView`)، اللمس، إدارة الملفات، والصوت النظامي.
- **نواة المحرك (C++):** مسؤولة عن المشهد (Scene)، الكيانات، الوقت (`Clock`)، الكاميرا، التحريك، الفيزياء، والمُصيِّر (`Renderer` — يبدأ بـOpenGL ES 3.x، ولا يُضاف Vulkan إلا بقياس أداء يثبت المكسب).
- **حدود الاستدعاءات الأساسية (مقترحة للبوابة التالية):**
  - `nativeCreate(surface, config) -> long handle`
  - `nativeResize(handle, width, height)`
  - `nativeLoadProject(handle, jsonPayload) -> int statusCode`
  - `nativeSetTime(handle, seconds)` / `nativePlay(handle)` / `nativePause(handle)`
  - `nativeTouch(handle, action, x, y, pointerId)`
  - `nativeDestroy(handle)`
- **قاعدة السلامة:** لا تُنفَّذ شفرة من ملفات المشروع (`rakan.motion` أو `rakan.film`)؛ جميع المدخلات بيانات تُفحص عبر Schema صارم.

## 2. عقد الوقت والحركة والفيزياء
- ساعة المشهد (`SceneClock`) هي المصدر الوحيد للزمن بالثواني (`double t`).
- **التحريك والفيزياء:** عند وجود تعارض بين Animation clip ومحاكاة Physics لنفس العظمة/الكيان، تكون الأولوية للمسار المُصرَّح به في نوع الحدث (`move`/`vehicle_move`/`action` → تحريك موجّه؛ الأجسام الحرة → فيزياء).
- **البحث الزمني (Scrubbing):** يجب أن يكون `evaluate(t)` حتميًا قدر الإمكان بحيث يعطي النتيجة نفسها عند القفز المباشر إلى الزمن `t`.

## 3. توافق صيغ المشاريع والهجرة

| الصيغة | الإصدار | المصدر المرجعي | حالة التوافق في Native |
|---|---|---|---|
| `rakan.motion` | `v4` | `src/motion/schema.ts:318` | `NOT VERIFIED` (يلزم مستورد + اختبارات) |
| `rakan.motion` | `v5` | `src/motion/schema.ts:318,785` | `NOT VERIFIED` (يلزم توثيق فروق v4→v5 + اختبارات) |
| `rakan.film` | السابق | `android/demo.json` + `android/src/` | يُحفظ المسار القديم دون حذف؛ اختبار الترقية وحفظ البيانات: `NOT VERIFIED` |

## 4. ما لم يُختبر بعد (`NOT VERIFIED`)
- استيراد مشاريع `rakan.motion` v4 وv5 الفعلية داخل نواة C++.
- التوافق الخلفي والهجرة لمشاريع `rakan.film` وحفظ بيانات المستخدم عبر تحديث APK.
- قياس الأداء والذاكرة على هاتف Android فعلي.
