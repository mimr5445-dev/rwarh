# أوامر أندرويد — البناء والتوقيع والتحديث

> الصفحة الأم: `docs/commands/INDEX.md`. **هذا هو المسار الوحيد القابل للتنفيذ من الهاتف** (عبر GitHub Actions). كل ما هنا يحتاج أسرارًا مضبوطة مسبقًا.

## 1. الحقائق الحالية

| البند | القيمة | المرجع |
| --- | --- | --- |
| الإصدار | `VERSION_NAME=3.1.1`، `VERSION_CODE=303` | `version.properties` |
| ما يشمله التطبيق | 7 استوديوهات لوحات فقط (`rakan.film`) — **لا استوديوهات الحركة** | `WS5-004` |
| سير العمل | `.github/workflows/android-release.yml` — `workflow_dispatch` فقط (لا يعمل تلقائيًا) | الملف نفسه |
| ما يبنيه السير | APK موقَّع + patch + `update.json` + Release على GitHub + التزام لقطة في `releases/snapshot/` | الملف |
| الأسرار المطلوبة | `RAKAN_RELEASE_KEYSTORE_B64`, `RAKAN_STORE_PASSWORD`, `RAKAN_KEY_PASSWORD` | السير |
| المفتاح | **دائم ولا يُدوَّر ولا يُولَّد جديد**؛ البناء يرفض تغيير الشهادة | `CONTRIBUTING.md` §7 |

## 2. تشغيل البناء من الهاتف (المسار الرسمي)

1. افتح `github.com/mimr5445-dev/rws2` → تبويب **Actions**.
2. اختر **Rakan WS Android** من القائمة اليسرى.
3. زر **Run workflow** → اختر الفرع (`main` أو فرع المهمة) → **Run**.
4. راقب الخطوات. السير يفشل عمدًا إن غابت الأسرار أو تغيّرت الشهادة أو كانت بصمة اللقطة السابقة غير مطابقة.
5. عند النجاح: **Releases** يحمل APK، و**Artifacts** يحمل حزمة `Rakan-WS-Android-release`.

| النتيجة | الحالة |
| --- | --- |
| السير نفسه لم يُشغَّل من هذه البيئة (يتطلب أسرار المالك) | `NOT VERIFIED` |
| تنزيل APK من `public/releases/` | `VERIFIED 2026-12-18` (الملفات موجودة وبصماتها مطابقة) |

**التراجع:** إن فشل السير بعد إنشاء Release، احذف الـRelease من الواجهة، وأعد التشغيل من الالتزام السابق. لا تُحرّر `version.properties` للتراجع؛ صحّح السبب أولًا.

## 3. البناء المحلي (بديل غير متاح للمالك)

```bash
export ANDROID_HOME=/path/to/sdk
export ANDROID_JAR=$ANDROID_HOME/platforms/android-35/android.jar
export ANDROID_TOOLS=$ANDROID_HOME/build-tools/35.0.0
export RAKAN_RELEASE_STORE=/path/to/rakan-release.p12
export RAKAN_STORE_PASSWORD=…        # لا تكتبه في أي ملف متعقَّب
export RAKAN_KEY_ALIAS=upload
bash android/build-release.sh
```

| المتطلب | الشرط |
| --- | --- |
| JDK | 21 |
| Android SDK | `platforms;android-35` و`build-tools;35.0.0` |
| أدوات | `javac`, `d8`, `aapt2`, `zipalign`, `apksigner`, `openssl` |
| مفتاح | PKCS12 دائم باسم مستعار `upload` |

**الحالة:** `NOT VERIFIED` — لم يُبنَ APK في هذه البيئة (لا SDK ولا مفتاح)، و`يحتاج حاسوبًا`.

**ما يتحقق منه السكربت قبل البناء:** صحة `VERSION_CODE`/`VERSION_NAME`، وجود 7 استوديوهات بالمعرّفات المتوقعة، وجود الأصوات الستة (`wind rain crowd drums night score`)، وجود المفتاح، وأن الاسم المستعار `upload`.

## 4. بعد البناء — ما يجب التحقق منه

| الفحص | الأمر/المكان | النتيجة المتوقعة | الحالة |
| --- | --- | --- | --- |
| بصمة APK | `sha256sum public/releases/App-v3.1.1.apk` | تطابق `update.json.apk.sha256` | `VERIFIED 2026-12-18` |
| حجم الملف | مقارنة `size` في `update.json` | مطابق | `VERIFIED 2026-12-18` |
| بيانات التحديث | `node scripts/android-release-metadata-test.mjs` | PASS | `VERIFIED 2026-12-18` |
| التحديث التفاضلي | `node scripts/android-delta-test.mjs` | PASS | `VERIFIED 2026-12-18` |
| **التثبيت والتحديث على جهاز حقيقي** | هاتف المالك: تثبيت v3.1.0 ثم تحديثه إلى v3.1.1 | يعمل التحديث بنفس التوقيع | `NOT VERIFIED` — مهمة `MIM-155` |

## 5. تنزيل APK وتثبيته

1. من الهاتف: `github.com/…/releases` أو الرابط المباشر `…/public/releases/App-v3.1.1.apk`.
2. اسمح بـ«تثبيت من مصدر غير معروف» لهذا المتصفح مرة واحدة.
3. إن كان هناك إصدار مثبَّت سابقًا بنفس التوقيع، فالتحديث يمرّ؛ وإلا يرفض النظام — وهذا سلوك مقصود (`UpdateManager` يتحقق من الشهادة).

## 6. ما لا تفعله

- لا تولّد مفتاحًا جديدًا ولا تغيّر `RAKAN_KEY_ALIAS`.
- لا ترفع APK يدويًا إلى `public/releases/`.
- لا تعدّل `version.properties` إلا في مهمة إصدار، وبزيادة `VERSION_CODE`.
- لا تضع كلمة مرور المخزن في Git أو في أي ملف متعقَّب.
