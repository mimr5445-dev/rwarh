# HANDOFF — تسليم جلسة Mocap Studio (2026-12-23)

| الحقل | القيمة |
| --- | --- |
| آخر تحديث | 2026-12-23 UTC — جلسة استوديو الالتقاط الحركي |
| الفرع | `arena/982e7aaa-rws2` (من `82cf061` على main) |
| المهمة | تنفيذ Motion Capture Studio داخل RWS2 على نموذج RGB-MoCap — منفّذ على الويب في `/mocap` |
| ما أُنجز | صيغة `rws2-motion` v1 + BVH import/export (`src/mocap/format.ts`)، هيكل قياسي وملاءمة علامات (`skeleton.ts`)، إسقاط هيكلي Mixamo/UE/VRM + محرر خريطة (`retarget.ts`)، تصحيح تماس بإطارات عظمية CCD (`correction.ts`)، واجهة استدلال: MediaPipe على الجهاز + جسر GPU اختياري (`inference.ts`، `tools/mocap-bridge/`)، مشاريع IndexedDB، واجهة كاملة (`src/components/mocap/`)، حركة تجريبية حقيقية في `public/mocap/demo-motion.json` |
| ما يعمل ومُتحقَّق | `npm run mocap:verify` ناجح (32 فحصًا رقميًا + فيديو حقيقي 259 إطارًا)؛ `tsc` و`next build` وESLint للملفات الجديدة نظيفة؛ جسر Bridge مُختبر ضد CLI وهمي |
| ما لم يُختبر | العرض البصري في متصفح (لا متصفح في بيئة الوكيل)، ملف GLB حقيقي من مستخدم (وFBX غير مدعوم)، تشغيل RGB-MoCap على Windows/GPU حقيقي، قياسات هاتف Android (ذاكرة/حرارة/بطارية) — كلها `NOT VERIFIED` مع قائمة فحص المالك في `docs/MOCAP-VALIDATION.md` |
| الخطوة التالية | المالك يفتح `/mocap` من المعاينة الحية: حمّل «حركة تجريبية حقيقية» وشغّلها، جرّب كاميرات وخطًا زمنيًا، ثم استورد فيديو قصيرًا وأعد بناءه على الجهاز، وأخيرًا جرّب شخصية GLB حقيقية إن توفرت — وسجّل الملاحظات |
| تحذيرات | لا تدّعِ أن FlowHMR/ExMR/GVHMR يعملان على Android (ADR-0004). المحرك المحلي MediaPipe تقدير 2.5D مصرّح به في الواجهة. لا تغيير في `applicationId`/توقيع Android ولا في عقود `rakan.motion`/`rakan.film` |
| مستمر من الجلسة السابقة | MIM-229 (Android 3.1.21 / VERSION_CODE 323): بانتظار نشر workflow واختبار جهاز حقيقي من المالك — لم يتأثر بهذه الجلسة |
| أسئلة المالك | بعد تجربة `/mocap`: هل الحركة التجريبية واضحة ومتزامنة؟ وهل تريد لاحقًا تطبيق Android أصلي بنفس واجهة الاستدلال (MediaPipe Tasks Android) أم يكفي الويب المثبّت؟ |
