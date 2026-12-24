# ركن الصغار — استوديو كرتون أطفال

استوديو ويب/أندرويد عربي (RTL) للأعمار 4–8: يبني الطفل حكاية من لقطات، يشاهدها كفيلم ثلاثي الأبعاد، ويصدّرها فيديو بالصوت. يعمل بلا إنترنت، بلا حساب، وبلا أي طلب شبكة بعد التحميل.

## لماذا هذا الاستوديو
- المستودع كله أدوات إنتاج للكبار (حروب/أكشن/خرائط)؛ لا شيء مصمم ليد طفل أو لشاشة هاتف صغيرة.
- الطفل يحتاج نتيجة في دقيقة: مشروع جاهز يُفتح مع التطبيق، وأزرار كبيرة بفعل واحد.
- المجال يسمح بمحرك واحد حتمي: نفس الحكاية تعطي نفس الفيلم إطارًا بإطار، بلا شبكة ولا نموذج خارجي.
- الأصول ثلاثية الأبعاد المنخفضة التفاصيل مناسبة للهاتف ولعمر 4–8، ومتاحة برخصة CC0 تسمح بالاستخدام والنشر دون قيود.
- لا عنف ولا خوف ولا إعلانات ولا تتبّع ولا حسابات = لا سطح مخاطر للأطفال.

## التشغيل
```bash
npm ci
npm run dev          # التطوير
npm run build        # حزمة الإنتاج في dist/
npm run typecheck    # tsc --noEmit
npm run check:catalog # فحص الكتالوج والتراخيص
```
لا يوجد خادم خلفي: كل شيء في الحزمة (`base: "./"`)، فتعمل من ملف أو من WebView.

## الأصول (CC0)
```bash
node tools/build-assets.mjs           # ينزّل ما ينقص ويستخرج النماذج/الأصوات
node tools/build-assets.mjs --force   # إعادة بناء كاملة
node tools/check-catalog.mjs content catalog.json content/CREDITS-AUTO.md public/assets
```
المصادر: Quaternius (مجموعات الحيوانات والطبيعة والمزرعة والغرفة) وKenney (أصوات). التفاصيل والروابط والبصمات في `content/CREDITS.md`، والقائمة المولّدة آليًا في `content/CREDITS-AUTO.md`. الموسيقى مؤلَّفة داخل الاستوديو (لا ملفات خارجية).

## الاختبار
```bash
node tools/smoke/serve.mjs dist 8099 &
CHROME="$(node -e "import('playwright').then(p=>console.log(p.chromium.executablePath()))")"
SIZE=390,844 bash tools/smoke/browser.sh "$CHROME" http://127.0.0.1:8099/ tools/smoke/smoke.json shots/portrait
```
- `tools/smoke/smoke.json` — سيناريو ويب كامل (14 خطوة) بلقطات وتقرير.
- `tools/smoke/film.json` — يصدّر الحكاية كاملة داخل المتصفح وينتظر نزول الملف (يستخدمه CI مع `ffprobe`).
- `tools/smoke/smoke-android.json` + `tools/smoke/smoke.sh` — نفس الأسلوب عبر `adb` على جهاز/محاكي، مع تصدير فيلم على الجهاز وسحبه.

## أندرويد
```bash
bash android/build-apk.sh   # يحتاج ANDROID_JAR وBUILD_TOOLS وjava 17
```
WebView يقدّم `dist/` من أصل `https://rakan.kids/`، والحفظ يذهب إلى `Download/RakanKids`. `minSdk 29`، `targetSdk 35`. الشاشة تعمل طولًا وعرضًا بلا إعادة تحميل.

## الحدود المعروفة
- التصدير يعتمد WebCodecs: على Android الحديث يخرج MP4/H.264+AAC، وعلى متصفح بلا AAC يخرج WebM/VP9+Opus، وإن غاب الاثنان يخرج MP4 بلا صوت مع إعلان ذلك.
- التصدير بالبرمجيات (بلا GPU) بطيء: 33 ثانية فيلمًا استغرقت ~5 دقائق على متصفح CI.
- لا مؤثرات انتقال بين المشاهد، ولا تسجيل صوت الطفل، ولا مشاركة اجتماعية عدا مشاركة الملف.
