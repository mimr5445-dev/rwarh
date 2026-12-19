# جرد أولي لوظائف الحركة ومصفوفة النقل

المهمة MIM-154؛ خط الأساس `17a64911ff9edba95620be7391e10ab7bd6415ad`، فحص شفرة ساكن في 2026-12-18. هذه نقطة انطلاق وليست مواصفات مكتملة أو دليل تشغيل أو قبول البوابة. «مستهدف» يعني أن الوحدة الأصلية لم تُثبت هنا. على كل صف لاحقًا إضافة حالات اختبار قابلة لإعادة التشغيل ونتائجها على المنصتين.

## نطاق الاستوديوهات
`src/motion/studios.ts` يعرّف في `STUDIO_ORDER` اثني عشر وضعًا: `cinematic`, `storyboard`, `creator`, `documentary`, `geopolitical`, ثم `battle`, `action`, `story`, `strategy`, `explainer`, `history`, `free`. الميثاق يضمن السبعة الأخيرة كحد أدنى؛ لا يجوز إسقاط الأوضاع الخمسة الأخرى من الجرد دون قرار موثق. الواجهة ومزايا كل وضع تحتاج جردًا واختبارات مستقلة.

## عقد الأحداث
العقد `MotionEvent` في `src/motion/schema.ts:221` والتنفيذ في `src/motion/engine.ts:1075`. لكل حدث وقت `t` ومعرف اختياري؛ التفاصيل الآتية تصف شكل البيانات لا ضمان جودة التشغيل أو التكافؤ بين اليد والملف.

| النوع | حقول أساسية واختيارية بارزة | الوحدة الأصلية المقابلة المستهدفة | اختبار التكافؤ المطلوب |
|---|---|---|---|
| `move` | actor، toX/toZ، dur، speed/emotion/easing اختيارية | الحركة والزمن | إدخال يدوي واستيراد، منتصف الحركة ونهايتها والبحث الزمني |
| `action` | actor، anim، dur، emotion/lookAt/easing | الشخصيات والتحريك | مزج وانتقال وفحص معرف غير صالح |
| `vehicle_move` | actor، toX/toZ، dur، toY/easing | الكيانات والتحريك | أرض وجو مع حفظ واستعادة |
| `fire` | actor، targetX/targetZ، weapon/dur | الأحداث والمؤثرات والصوت | إعادة تشغيل والبحث والتزامن |
| `vfx` | effect، x/z، scale/dur/intensity | المؤثرات | توليد وتنظيف وتحديد الجودة |
| `camera` | mode، dur، target/focalLength/easing | الكاميرا والزمن | انتقال، هدف مفقود، بحث زمني |
| `music` | track، volume/fade | الصوت والزمن | إيقاف واستئناف وتقديم/إرجاع |
| `caption` | text، dur، x/y | واجهة النص والزمن | ظهور واختفاء وتصدير |

المخطط يقبل `rakan.motion` v4 وv5 (`schema.ts:317,572`)؛ فحص الحقول والافتراضات وفروق الإصدارات لكل منهما ما زال مطلوبًا. أمثلة أحداث مضمنة في `schema.ts:818` وما يليها، و`presets.ts`؛ لم تُسجل هنا نتيجة تشغيلها.

## الكاميرا
المعرفات في `src/motion/catalog.ts` والفرع التنفيذي في `src/motion/engine.ts:1484`: `free_orbit`, `establishing`, `follow_smooth`, `close_up`, `over_shoulder`, `low_hero`, `crane_rise`, `orbit_dramatic`, `handheld_action`, `top_tactical`, `dolly_track`, `dutch_tension`, `pull_back`, `push_in`, `whip_pan`, `birds_eye`, `ground_level`, `pov`, `two_shot`, `vertigo`, `rear_follow`, `side_profile`. يجب اختبار هندسة اللقطات والانتقالات والعدسة واللمس لكل وضع، لا الاكتفاء بوجود الفرع.

## مصفوفة الأنظمة الإضافية
| الوظيفة | المصدر الحالي | وحدة Native المستهدفة | المطلوب قبل المطابقة |
|---|---|---|---|
| المكتبة والشخصيات والآليات والأجسام | `src/motion/catalog.ts`, `humanoid.ts`, `vehicles.ts` | الأصول والشخصيات والمشهد | جرد المعرفات والخصائص والحركات ومصادر الملفات وحقوقها |
| البيئات والطقس والإضاءة | `environments.ts`, `lighting.ts`, `vfx.ts` | المشهد والإضاءة والمؤثرات | اختبارات لكل بيئة ووقت وطقس ومقارنة المخرجات |
| الخط الزمني والتعديل | `src/components/motion/MultiTrackTimeline.tsx`, `MotionStudio.tsx` | Timeline وواجهة Android | جرد أفعال اللمس وربط كل فعل بحدث واختبار مكافئ للسيناريو |
| حفظ محلي | `src/motion/storage.ts` يستخدم IndexedDB وتفضيلات localStorage | تخزين المشاريع وSQLite/ملفات | اختبار حفظ واستعادة وهجرة؛ لا تفترض أن أنواع التخزين متطابقة |
| تصدير/استيراد | `src/components/motion/ExportProjectModals.tsx`, `schema.ts` | formats والتصدير | عينات v4/v5 وفاسدة وجولات حفظ/استيراد |
| صوت | `src/motion/audio.ts` | Audio وTimeline | تدقيق الفعلي وقياس التزامن على هاتف |
| تطبيق اللوحات السابق | `android/src/studio/rakanws/mobile`, `android/demo.json` | مسار التوافق للمنتج القديم | اختبار مشاريع `rakan.film` والترقية دون فقد البيانات |

فحص الأصول والتراخيص والعقود التفصيلية منفصل في MIM-152/153. ما زال جرد خصائص الأحداث والتحقق والواجهات والحفظ والفيزياء وسلوك كل استوديو، وتسجيل حالات اختبار فعلية، غير مكتمل؛ لذلك تبقى MIM-154 مفتوحة.
