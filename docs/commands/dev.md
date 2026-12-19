# أوامر التطوير والبناء (الويب)

> الصفحة الأم: `docs/commands/INDEX.md`. هذه الأوامر **تحتاج بيئة تنفيذ** (حاسوب أو CI). لا تفترض وجود حاسوب لدى المالك.

## 1. التحقق من الإصدارات (قبل أي شيء)

| الأمر | النتيجة المتوقعة هنا | الحالة |
| --- | --- | --- |
| `node -v` | `v22.22.3` | `VERIFIED 2026-12-18` |
| `npm -v` | `10.9.8` | `VERIFIED 2026-12-18` |
| `git --version` | `2.39.5` أو أحدث | `VERIFIED 2026-12-18` |
| `node -p "require('./package.json').dependencies.next"` | إصدار Next المثبَّت (16.4.6 وقت القياس) | `VERIFIED 2026-12-18` |

**قيد معلن:** Firebase يطلب Node ≥ 24.12، والبيئة المرجعية 22.x، و`package.json` بلا `engines` (`OPS-001`, `Q-004`). لا تُرقِّ البيئة من تلقاء نفسك.

## 2. تثبيت الاعتماديات

| الأمر | المتطلبات | النتيجة | ملاحظات | الحالة |
| --- | --- | --- | --- | --- |
| `npm install --no-audit --no-fund` | Node 22+ | `node_modules/` (547 حزمة) | تحذيرات `EBADENGINE` متوقعة | `VERIFIED 2026-12-18` |
| `npm ci` | **`package-lock.json` موجود** | مثبَّت مطابق | **يفشل حاليًا**: لا يوجد `package-lock.json` (المستودع فيه `bun.lock`) → `OPS-002` | `VERIFIED كفشل 2026-12-18` |
| `bun install` | bun مثبَّت | `node_modules/` | لا يُستخدم في هذا المستودع حاليًا (`Q-004`) | `NOT VERIFIED` |
| `npm prune` | بعد تعديل الحزم | إزالة ما لا لزوم له | اختياري | `NOT VERIFIED` |

**تراجع:** احذف `node_modules/` وأعد `npm install`. `node_modules/` غير متعقَّب في Git.

## 3. تشغيل التطبيق محليًا

| الأمر | النتيجة | الحالة |
| --- | --- | --- |
| `npm run dev` | خادم على `0.0.0.0:3000` — الصفحة `/` تعمل | `VERIFIED 2026-12-18` (عبر مسارات HTTP: `/`, `/motion`, `/studios/<id>`, `/studio`, `/read` (307) …) |
| `npm run start` | يعمل **بعد** `npm run build` فقط | `NOT VERIFIED` في هذه الجلسة |
| `npm run dev -- --port 3001` | منفذ بديل عند التعارض | `NOT VERIFIED` |

**من الهاتف:** لا نستخدم خادم ويب بعد حذف مشاريع Vercel بطلب المالك؛ المسار العملي هو تطبيق Android الأصلي عبر GitHub Releases.

## 4. بناء الويب

| الأمر | النتيجة المتوقعة | الحالة |
| --- | --- | --- |
| `npx next typegen` | يولّد أنواع المسارات، exit 0 | `VERIFIED 2026-12-18` |
| `npm run typecheck` (`tsc --noEmit`) | exit 0، صفر أخطاء | `VERIFIED 2026-12-18` |
| `npm run lint` (`eslint .`) | exit 0، **11 تحذيرًا قائمًا** | `VERIFIED 2026-12-18` |
| `npm run build` (`next build`) | نجاح، 19 صفحة و24 مسارًا | `VERIFIED 2026-12-18` |
| `npm run inventory:check` | `PASS` (45 صفًا، 208 ملفًا مغطى) | `VERIFIED 2026-12-18` |

**قبل كل تسليم:** الأربعة + الفاحص. أي خروج غير `0` = انحدار: سجّله في `docs/ERRORS.md` قبل أي عمل جديد.

## 5. التصدير والأصول (سكربتات)

| الأمر | الغرض | النتيجة | الحالة |
| --- | --- | --- | --- |
| `node scripts/build-cast.mjs` | توليد أصول الشخصيات | ملفات في `public/` | `NOT VERIFIED` — يولّد أصولًا ثنائية؛ لا تشغّله إلا بمهمة |
| `node scripts/build-sound.mjs` | توليد الأصوات | ملفات `public/sound/*.wav` | `NOT VERIFIED` |
| `node scripts/waveforms.mjs` | موجات صوتية للعرض | مخرجات مساعدة | `NOT VERIFIED` |
| `node scripts/sync-release.mjs`, `source-release.mjs` | مزامنة/تجميع حزمة الإصدار | ملفات في `public/releases/` | `NOT VERIFIED` |

**تحذير:** هذه السكربتات تكتب أصولًا. تشغيلها بلا مهمة يخلق تغييرات ثنائية ضخمة. ملفات الإصدار لا تُضاف يدويًا (`PROJECT_CONSTITUTION.md` §4.4).

## 6. من الهاتف — البديل الواقعي

لا يوجد مسار لتشغيل هذه الأوامر من الهاتف لأن **لا CI للويب** (`Q-005`). البدائل الحالية:

1. وكيل يعمل في بيئة تنفيذ ويشغّل الأوامر ويوثّق النتيجة.
2. تثبيت آخر APK من GitHub Releases لتجربة تطبيق Android الأصلي مباشرةً.
3. بعد إقرار `Q-005`: سير عمل GitHub يشغّل `typecheck` و`lint` و`build` و`inventory:check` على كل PR — **عندها فقط** يصبح الفحص متاحًا من الهاتف.
