# ACOS — طبقة التحكم في مستودع rws2

> المواصفة الكاملة: [`SPEC.md`](SPEC.md) · القرار: [`docs/decisions/0003-acos-طبقة-التحكم.md`](../docs/decisions/0003-acos-طبقة-التحكم.md)

ACOS (Agent Civilization Operating System) منظومة حوكمة مستقلة قابلة للاستنساخ: أدوار، دورة حياة مهمة، خمس بوابات، سجل غير قابل للتلاعب، وسياسة تُفحص بالاختبارات. هنا تعمل **متحكّمة بالمشروع**: لا يُغلق عمل ولا يُمرَّر إصدار بلا دليل يُسجَّل فيها.

## الأوامر

```bash
npm run acos:test     # 20 اختبارًا بلا اعتماديات
npm run acos:check    # التحقق من سلامة سلسلة السجل
npm run acos          # المساعدة
```

أمثلة مباشرة:

```bash
node acos/cli.mjs status
node acos/cli.mjs claim  --task MIM-200 --actor agent-x --role builder
node acos/cli.mjs gate   --gate G3 --evidence evidence,unverified --task MIM-200
node acos/cli.mjs close  --task MIM-200 --actor agent-v --role verifier \
  --evidence "npm run acos:test" --unverified "NOT VERIFIED: لم يُشغَّل على جهاز أندرويد"
node acos/cli.mjs roles
```

مسار السجل الافتراضي `acos/state/ledger.jsonl` (غير متتبَّع في Git) ويمكن تغييره بـ`--ledger`.

## البنية

| الملف | الدور |
| --- | --- |
| `SPEC.md` | الدستور: الأدوار، الحالات، البوابات، القواعد، حدود التكامل مع Linear |
| `registry.mjs` | الأدوار، الحالات، الانتقالات، فصل الواجبات |
| `gates.mjs` | البوابات G0–G4 ورموز الأدلة المعروفة |
| `policy.mjs` | القواعد P1–P6 ودوال الفحص |
| `ledger.mjs` | سلسلة التجزئات: إضافة، فحص، استلامات نشطة (دوال نقية) |
| `cli.mjs` | الواجهة: `status`, `verify`, `claim`, `log`, `gate`, `close`, `roles` |
| `test/acos.test.mjs` | 20 اختبارًا عبر `node --test` — تشمل كشف التلاعب بالسجل |

## الحدود الحالية (بصراحة)

- CI: `.github/workflows/acos.yml` يشغّلها عند push/PR **تشخيصيًا** (لا حجب حتى `MIM-169`). أول تشغيل على GitHub نجح: Run `50404039866`.
- **NOT VERIFIED:** لا مزامنة آلية مع Linear API؛ الربط بمعرّف المهمة يدويًا.
- التفعيل الحالي **إجرائي** لا حظر آلي؛ يصبح إلزاميًا بقرار المالك.
