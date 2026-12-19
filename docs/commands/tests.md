# أوامر الاختبار وبوابات القبول

> الصفحة الأم: `docs/commands/INDEX.md`. **كل صف هنا يقول الحقيقة عن حاله** — لا أحد يعلن نجاح اختبار لم يُشغَّل (`PROJECT_CONSTITUTION.md` §7).

## 1. البوابات الأربع (يجب أن تخرج 0)

| # | الأمر | النتيجة هنا | الحالة |
| --- | --- | --- | --- |
| 1 | `npx next typegen` | exit 0 | `VERIFIED 2026-12-18` |
| 2 | `npm run typecheck` | exit 0، صفر أخطاء | `VERIFIED 2026-12-18` |
| 3 | `npm run lint` | exit 0، 0 أخطاء، 11 تحذيرًا | `VERIFIED 2026-12-18` |
| 4 | `npm run build` | نجاح، 19 صفحة / 24 مسارًا | `VERIFIED 2026-12-18` |
| 5 | `npm run inventory:check` | PASS — 45 صفًا، 208 ملفًا، 0 خطأ | `VERIFIED 2026-12-18` |

## 2. اختبارات تعمل الآن (لا تحتاج متصفحًا)

| الأمر | ماذا يفحص | النتيجة | الحالة |
| --- | --- | --- | --- |
| `node scripts/android-delta-test.mjs` | مولّد التحديث التفاضلي (patch) | PASS | `VERIFIED 2026-12-18` |
| `node scripts/android-release-metadata-test.mjs` | بيانات الإصدار: `version`, `sha256`, `size`, `url` | PASS | `VERIFIED 2026-12-18` |
| `npm run inventory:check` | الفهرس: مسارات، تغطية، تكرار، روابط | PASS | `VERIFIED 2026-12-18` |
| `sha256sum public/releases/*.apk` ومقارنته بـ`update.json` | تطابق بصمات APK المنشورة | مطابق (v3.1.1 / 303) | `VERIFIED 2026-12-18` |
| `npm run acos:test` | اختبارات طبقة التحكم ACOS (أدوار، بوابات، سياسة، سلامة السجل) | 20/20 ناجح | `VERIFIED 2026-12-18` |
| `npm run acos:check` | سلامة سلسلة تجزئات سجل ACOS المحلي | سليم (أو «سليم» بسجل فارغ) | `VERIFIED 2026-12-18` |

**التراجع:** لا شيء — كلها قراءة فقط.

## 2.1 ACOS في CI (تشخيصي — لا يحجب)

`.github/workflows/acos.yml` يشغّل عند كل `push` و`pull_request`: اختبارات ACOS، رحلة CLI على سجل مؤقت، فحص رفض الاستلام المزدوج (P1)، وسلامة سجل ACOS إن وُجد — **بلا `npm install`** لأن الحزمة بلا اعتماديات.

- **ليس بوابة حجب:** لا شروط حماية على الفرع، والدمج لا يتوقف على نتيجته.
- التثبيت الحاجب متعقَّب في `MIM-169` وينتظر قرار المالك.
- **VERIFIED 2026-12-18:** أول تشغيل فعلي نجح — Run `50404039866` على `arena/cfa781fa-rws2` (المهمة `ACOS checks`: success).

## 3. اختبارات لا تعمل (معلنة صراحةً)

| الاختبار | لماذا لا يعمل | ما يلزم لتشغيله | المرجع |
| --- | --- | --- | --- |
| `node scripts/studios-smoke.cjs` — بوابة القبول المعلنة لسبعة استوديوهات | محدّداته (`.ms-card`, `.ms-lib-tabs`, `.hub-card`) وتسميات تبويباته لم تعد تطابق الواجهة الحالية | إصلاح المحددات ثم تشغيله على معاينة حيّة | `WS5-005`, `Q-003` |
| `node scripts/studio-smoke.mjs` | يحتاج Playwright + متصفح Chromium، و`npx playwright install chromium` **يفشل** في هذه البيئة | بيئة بها مكتبات المتصفح، أو CI | `docs/BASELINE.md` §3 |
| `firestore.rules.test.ts` | ملف حالات بلا مشغّل مضبوط في المستودع | إضافة مشغّل `@firebase/rules-unit-testing` بمهمة مستقلة | — |

> **قاعدة صارمة:** إن لم تستطع تشغيل اختبار، اكتب `NOT VERIFIED` في تعليق المهمة. لا تكتب «تم اختباره».

## 4. فحوص يدوية سريعة (بلا أدوات)

| الفحص | كيف | ما تبحث عنه | الحالة |
| --- | --- | --- | --- |
| المسارات الأساسية | `curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:3000/` | 200 — و`/read` يعيد 307 | `VERIFIED 2026-12-18` |
| صحة الخدمة | `curl -s http://127.0.0.1:3000/api/health` | `{"ok":true,"mode":"memory"}` عند غياب `DATABASE_URL` | `VERIFIED 2026-12-18` |
| أعداد المكتبة الحقيقية | `node --experimental-strip-types /tmp/count.mjs` (يستورد `src/motion/catalog.ts`) | 28/15/16/14/32/8/22/14/12/9 | `VERIFIED 2026-12-18` |
| روابط الوثائق | `npm run inventory:check` | لا رابط مكسور | `VERIFIED 2026-12-18` |

## 5. من الهاتف

| تريد | المسار | الحالة |
| --- | --- | --- |
| معرفة إن كان البناء يمرّ | لا طريق مباشر اليوم؛ راقب حالة PR/CI إن أُنشئ (`Q-005`) | ❌ حتى إقرار CI |
| تشغيل بناء أندرويد واختباراته | Actions → «Rakan WS Android» (يشغّل اختباري delta/metadata داخل السير) | ✅ ممكن |
| رؤية النتيجة بصريًا | تثبيت APK من GitHub Releases | ✅ ممكن (تطبيق Android أصلي فقط) |
