# دليل المساهمة والتطوير — مشروع «تحدي»

أهلاً بك في مشروع **تحدي**! هذا الدليل يوضح الخطوات المعتمدة لكل مطور يشارك في تطوير المنصة حتى يبقى الكود نظيفاً وآمناً ومستقراً.

---

## 1. استراتيجية الفروع (Branch Strategy)

| الفرع | الغرض | قواعد الدمج |
|---|---|---|
| `main` | نسخة الإنتاج المستقرة فقط | يُمنع الـ Push المباشر. لا يُدمج فيه إلا من `develop` بعد المراجعة والاختبار. |
| `develop` | **فرع التطوير الرئيسي** لجميع المطورين | نقطة البداية لكل ميزة أو إصلاح. كل Pull Request جديد يُفتح تجاه `develop`. |
| `feat/<name>` | ميزة جديدة (مثال: `feat/leaderboard-redis`) | يتفرع من `develop` ويُدمج فيه عبر PR. |
| `fix/<name>` | إصلاح خطأ (مثال: `fix/tts-mobile-safari`) | يتفرع من `develop` ويُدمج فيه عبر PR. |
| `content/<name>` | إضافة أو مراجعة أسئلة (مثال: `content/science-batch-2`) | يتفرع من `develop` ويُدمج فيه عبر PR. |
| `docs/<name>` | تحديث التوثيق فقط | يتفرع من `develop` ويُدمج فيه عبر PR. |

---

## 2. خطوات العمل للمطورين (خطوة بخطوة)

### الخطوة 1: تجهيز المشروع محلياً
```bash
git clone https://github.com/eidsid/tahaddi-quiz.git
cd tahaddi-quiz

# تأكد أنك على فرع develop وأنه محدّث
git checkout develop
git pull origin develop

# تثبيت الاعتمادات
npm ci

# إعداد متغيرات البيئة المحلية (لا ترفع .env.local أبداً)
cp .env.example .env.local
```

### الخطوة 2: إنشاء فرع لمهمتك
اختر اسماً واضحاً ومختصراً باللغة الإنجليزية يعبّر عن المهمة:
```bash
git checkout -b feat/your-feature-name
# أو لإصلاح مشكلة:
# git checkout -b fix/your-bug-name
# أو لإضافة أسئلة:
# git checkout -b content/questions-batch-2
```

### الخطوة 3: تنفيذ التعديل وفق قواعد المشروع
- **المعمارية:** حافظ على فصل الواجهة (`src/components`) عن منطق اللعب والاقتصاد والأمان (`src/lib`) وعن بيانات الأسئلة (`src/data`).
- **الأداء والتحمّل:** تجنّب أي استعلام أو طلب API متكرر لكل ضغطة زر؛ فضّل الحزم القابلة للتخزين على الـ CDN/Edge (`Cache-Control` + `ETag`).
- **الأمان والخصوصية:**
  - لا تضع أي مفاتيح سرية أو Tokens أو كلمات مرور داخل الكود أو Git.
  - استخدم `Zod` (`src/lib/validation.ts`) للتحقق من أي مدخلات في أي API جديد.
  - طبّق `checkRateLimit` (`src/lib/rate-limit.ts`) على أي مسار API جديد.
  - لا تثق في أي درجة أو عملات أو وقت يرسله المتصفح في الأوضاع التنافسية.
  - حافظ على **أقل قدر من البيانات الشخصية** لأن المنصة متاحة للأطفال والكبار.
- **التصميم والواجهة:**
  - نستخدم **Vanilla CSS** داخل `src/app/globals.css` (بدون إضافة مكتبات تنسيق ثقيلة دون اتفاق مسبق).
  - ادعم الاتجاه العربي **RTL** والوضعين **الفاتح والداكن** وتأكد أن أزرار اللمس لا تقل عن `44px`.
  - أبقِ إعدادات الصوت (TTS) داخل نافذة الإعدادات فقط، وتأكد أن العداد ينتظر انتهاء القراءة ويقف الصوت فوراً عند الإجابة.
- **جودة الأسئلة:** عند إضافة أو تعديل أسئلة في `src/data/questions.ts`، تأكد من دقة المعلومة علمياً/تاريخياً/دينياً ومن عدم وجود تكرار ومن وجود شرح واضح ومختصر.

### الخطوة 4: تشغيل جميع الفحوصات قبل الرفع
**لا تفتح Pull Request قبل نجاح الأوامر الخمسة التالية بدون أخطاء:**
```bash
npm run lint                # فحص جودة الكود وقواعد React
npm run typecheck           # فحص أنواع TypeScript
npm run validate:questions  # التحقق من سلامة وعدم تكرار بنك الأسئلة
npm test                    # اختبارات الوحدة (الأمان والاقتصاد والصوت)
npm run build               # التأكد من نجاح بناء نسخة الإنتاج
```

### الخطوة 5: عمل Commit واضح
نستخدم صيغة **Conventional Commits**:
- `feat: add weekly leaderboard caching`
- `fix: stop TTS audio immediately on skip`
- `content: add 30 reviewed geography questions`
- `docs: update deployment guide for Cloudflare`
- `refactor: extract lifeline button component`

```bash
git add -A
git commit -m "feat: short clear description"
git push -u origin feat/your-feature-name
```

### الخطوة 6: فتح Pull Request إلى فرع `develop`
1. افتح مستودع المشروع على GitHub واضغط **Compare & pull request**.
2. **تأكد أن الـ Base branch هو `develop` وليس `main`.**
3. املأ نموذج الـ Pull Request بالكامل، وأرفق **لقطات شاشة (موبايل + ديسكتوب / فاتح + داكن)** لأي تعديل في الواجهة.
4. انتظر نجاح فحص **GitHub Actions CI** ومراجعة مسؤول المشروع قبل الدمج (Merge).

### الخطوة 7: التحديث الدوري قبل مهامك الجديدة
```bash
git checkout develop
git pull origin develop
```

---

## 3. دورة الإصدار إلى `main` (لمدير المشروع فقط)
عندما يصبح فرع `develop` جاهزاً ومختبراً لإصدار جديد:
1. يُفتح Pull Request من `develop` إلى `main`.
2. تُراجع التغييرات ويُتأكد من نجاح CI واختبارات المعاينة (واختبار الضغط `k6` للتغييرات الكبيرة).
3. يتم الدمج إلى `main` ونشر نسخة الإنتاج.

---

## 4. تشغيل نسخة الإنتاج محلياً (Standalone)
لأن المشروع يستخدم `output: "standalone"` في `next.config.ts`، شغّله كالتالي بعد `npm run build`:
```bash
npm run start:standalone
```
أو عبر Docker لمحاكاة البيئة الكاملة (Next.js + PostgreSQL + Redis):
```bash
docker compose up --build
```
