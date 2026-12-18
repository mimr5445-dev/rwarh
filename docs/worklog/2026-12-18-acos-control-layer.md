# سجل جولة — ACOS طبقةَ تحكم في المستودع

| الحقل | القيمة |
| --- | --- |
| التاريخ | 2026-12-18 |
| الفرع | `arena/cfa781fa-rws2` |
| الطلب | استنساخ منظومة ACOS وجعلها المتحكّمة بالمشروع وبناؤها في المستودع |
| القرار | `docs/decisions/0003-acos-طبقة-التحكم.md` |
| مشروع Linear | ACOS `33ec92ed-cf58-49cf-8910-56eebc024505` |

## 1. ما كان قائمًا قبل الجولة

مشروع ACOS في Linear أُنشئ في 2026-12-15 بحالة `planned`، وتقدّم 0، وبلا مهام ولا مستندات ولا مسؤول (سعة `has_next_page=false` في كل استعلام). عمليًا: وصف بلا تنفيذ.

في المستودع كانت الحوكمة نصوصًا: `PROJECT_CONSTITUTION.md`، `AGENTS.md`، `docs/ERRORS.md`، `docs/decisions/`. لا أداة قابلة للتشغيل تمنع «تم» بلا دليل، ولا سجلًا يكشف التعديل بأثر رجعي. `node_modules` غير موجود في هذه البيئة، ولا يوجد مجلد `tests/` ولا سكربت بوابة حوكمة على هذا الفرع.

## 2. ما بُني

حزمة `acos/` — ESM خالص، بلا اعتماديات، تعمل بـ`node` 22 فقط:

| الملف | المحتوى |
| --- | --- |
| `acos/SPEC.md` | المواصفة: الغاية، ما ليست، الأدوار الخمسة، دورة الحياة، بوابات G0–G4، القواعد P1–P6، تكامل Linear، الاستنساخ، الحدود |
| `acos/registry.mjs` | `ROLES` (owner/architect/builder/verifier/archivist)، `STATES`، `TRANSITIONS`، `canTransition`، `roleCan`، `assertSeparation` |
| `acos/gates.mjs` | `GATES` G0–G4 و`EVIDENCE_KINDS` (10 رموز)، `evaluateGate`، `evaluatePipeline` |
| `acos/policy.mjs` | `RULES` P1–P6 و`checkClaim`/`checkClose`/`checkRole`/`checkCompletion` |
| `acos/ledger.mjs` | `canonical`، `hashEntry` (SHA-256)، `appendEntry`، `verifyChain`، `activeClaims`، `parseLedger`/`serialize` — دوال نقية |
| `acos/cli.mjs` | `status` · `verify` · `claim` · `log` · `gate` · `close` · `roles`، مع `--ledger` قابل للتغيير |
| `acos/test/acos.test.mjs` | 20 اختبارًا بـ`node --test` |

الربط بالمشروع:
- `package.json`: `acos`, `acos:test`, `acos:check`.
- `.gitignore`: `acos/state/` (السجل المحلي ليس مصدر الحقيقة).
- `docs/INDEX.md`: ثلاثة صفوف (README، SPEC، ADR-0003).
- `AGENTS.md`: قسم `3.5 ACOS — طبقة التحكم` يوجب تسجيل الدليل قبل «تم» ويصرّح بأن التفعيل **إجرائي** لا حظر آلي.
- `docs/decisions/README.md`: صف ADR-0003 في الفهرس.

## 3. الدليل (قابل لإعادة التشغيل)

```
$ npm run acos:test
# tests 20 · pass 20 · fail 0

$ npm run acos:check
✔ سلسلة السجل سليمة

$ node acos/cli.mjs claim --task MIM-XXX --actor agent-cfa781fa --role builder --ledger /tmp/acos-demo/ledger.jsonl
✔ سُجّل claim #1 — 03cd030766e6
$ node acos/cli.mjs gate --gate G1 --evidence spec,acceptance --task MIM-XXX --ledger /tmp/acos-demo/ledger.jsonl
✔ سُجّل gate #2 — 383d8e3a3a2f
$ node acos/cli.mjs status --ledger /tmp/acos-demo/ledger.jsonl
الأحداث: 2 · سلامة السلسلة: سليمة · MIM-XXX: استلام نشط — agent-cfa781fa

$ npm run inventory:check      # أول تشغيل: FAIL بسبب سجل جولة سابقة غير مفهرس
النتيجة: FAIL — مستندات غير مذكورة في docs/INDEX.md: docs/worklog/2026-12-18-linear-project-separation.md
# بعد فهرسة السجلين
النتيجة: PASS — لا مسار مفقود، ولا عنصر غير مفهرس، ولا معرّف مكرر، ولا رابط مكسور.
```

اختبارات تغطي السلوك الحاكم لا الشكل: تعديل حدث بعد الختم يكسر السلسلة، حذف حدث من الوسط يكشفه `seq`، استلام ثانٍ من وكيل آخر يُرفض بـP1، إغلاق بلا `NOT VERIFIED` يُرفض بـP2، والمدقّق لا يعتمد الإصدار (P4).

## 4. ما لم يُختبر / عوائق

- بوابات المشروع شُغِّلت بعد `npm install` (547 حزمة، تحذيرات EBADENGINE لـfirebase على Node 22.22.3): `npx next typegen` = 0 · `npm run typecheck` = 0 · `npm run lint` = 0 أخطاء و11 تحذيرًا (مطابق لخط الأساس) · `npm run build` = 0 · `npm run inventory:check` = PASS. لا أثر لـ`acos/` على أي منها.
- **NOT VERIFIED:** لا CI يشغّل `acos:check` آليًا (`Q-005`)، فلا حظر على الدمج بعد.
- **NOT VERIFIED:** لا مزامنة آلية مع Linear API؛ الربط بمعرّف المهمة يدويًا.
- **`inventory:check` FAIL** بسبب ملف سجل الجولة السابقة غير المفهرس (ديون سابقة، ليس من هذه الجولة) — عولج في نفس الالتزام بإضافة صفَّي worklog إلى `docs/INDEX.md` ثم إعادة التشغيل.

## 5. حدود لم تُكسر

لا تغيير في `src/` ولا في الكتالوج ولا في عقود `rakan.motion`/`rakan.film`، ولا اعتمادية جديدة، ولا سرّ جديد، ولا حذف أو إعادة تسمية لملف قائم. الملفات المضافة فقط: `acos/**` + ADR + هذا السجل، مع تعديلات إضافية على `package.json`، `.gitignore`، `AGENTS.md`، `docs/INDEX.md`، `docs/decisions/README.md`، `CHANGELOG.md`، `WORK_LOG.md`.

## 6. الربط في Linear (نُفِّذ)

| الأثر | المعرّف |
| --- | --- |
| وثيقة مشروع rws2: «ACOS — طبقة التحكم: دليل التشغيل والربط» | `70857f43-586c-4c81-bc0e-e56de284a0fc` |
| MIM-168 — بناء طبقة التحكم وربطها (Done) | `7db26780-14b5-4a2f-9593-ae36ba6cef0c` |
| MIM-169 — تثبيت البوابة إلزاميًا في CI (Backlog، في مشروع ACOS) | `da3e0132-404e-4ab2-ad7b-bbe3a4893726` |
| تحديث مشروع ACOS: حالة `started` من 2026-12-18، صحة `onTrack`، تحديث حالة | `d45c1f2c-eccb-4a58-8494-506f0531ebca` |
| تعليق التسليم على MIM-168 | `2654b5e0-c45c-414a-bc6b-f5c8750644ce` |

مشروع ACOS: `33ec92ed-cf58-49cf-8910-56eebc024505` — انتقل من `planned` (تقدّم 0، بلا مهام) إلى `started` بمهمة واحدة معلّقة بانتظار قرار المالك.

## 7. الدفعة الثانية — CI تشخيصي بلا حجب (قرار المالك)

المالك اختار: تشغيلها في CI **بلا حجب**، ودفع الفرع بلا PR، ثم العودة لمهام المنتج.

- `.github/workflows/acos.yml`: على `push`/`pull_request`/يدوي — `node --test acos/test` · رحلة CLI (`claim → gate → verify → close`) على سجل مؤقت · إثبات رفض الاستلام المزدوج (P1) · `acos/cli.mjs verify` للسجل المحلي إن وُجد.
- بلا `npm install`: الحزمة لا تعتمد على شيء، فالخطوة تستغرق ثواني لا دقائق.
- **لا حجب:** لا شروط حماية على الفرع؛ `MIM-169` تبقى مفتوحة للجزء الحاجب.
- الدليل محليًا: نفس الأوامر نُفِّذت يدويًا ونجحت (20/20، رحلة سليمة، P1 رفض).
- **VERIFIED 2026-12-18:** بعد الدفع، شغّل GitHub Actions الـworkflow ونجح — Run `50404039866`، المهمة `ACOS checks` = success.

