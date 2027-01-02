# قائمة التطوير الإلزامية خطوة بخطوة — مشروع «تحدي» (Global Roadmap & To-Do List)

> **القاعدة الذهبية (مُطبَّقة آلياً عبر `npm run check:roadmap` وCI):**
> **يُمنع منعاً باتاً لأي مطور أو وكيل ذكي الانتقال إلى أي خطوة أو وضع علامة إنجاز فيها قبل إتمام جميع مهام الخطوة السابقة بنسبة 100% واجتياز شروط الإغلاق (Definition of Done).**

---

## آلية العمل الإلزامية لأي مطور يدخل المشروع

1. قبل كتابة أي سطر كود، شغّل الأمر التالي لمعرفة الخطوة النشطة حالياً ومتطلباتها:
   ```bash
   npm run roadmap:status
   ```
2. اعمل **فقط** داخل مهام الخطوة التي حالتها `IN_PROGRESS`.
3. بعد إتمام جميع مهام الخطوة والتحقق منها، حوّل حالتها من `IN_PROGRESS` إلى `DONE`، ثم افتح الخطوة التالية فقط بتغيير حالتها من `LOCKED` إلى `IN_PROGRESS`.
4. تأكد من نجاح جميع الفحوصات قبل أي Commit أو Pull Request:
   ```bash
   npm run check:roadmap
   npm run lint
   npm run typecheck
   npm run validate:questions
   npm test
   npm run build
   ```

---

## السجل التأسيسي المنجز (Baseline)

### STEP-00: النواة التأسيسية للمنصة العربية (MVP + AdSense Skeleton)
- **Status:** `DONE`
- **Phase:** Baseline
- **Goal:** بناء منصة أسئلة عربية سريعة وآمنة للعب الفوري مع هيكل إعلانات مهيأ مسبقاً.
- **Required Env Keys:** `SESSION_SECRET`, `ADMIN_API_TOKEN`
- **Tasks:**
  - [x] `S00-T1` بناء واجهة اللعب العربية (`RTL`) مع 6 أوضاع لعب و5 وسائل مساعدة واقتصاد محلي وعجلة يومية وPWA.
  - [x] `S00-T2` تأمين جلسات اللعب بتوقيع `HMAC-SHA256` والتحقق عبر `Zod` وترويسات CSP/HSTS في `next.config.ts`.
  - [x] `S00-T3` تجهيز فاحص سلامة بنك الأسئلة `validate:questions` وصفحات المنصة الأساسية (`/about`, `/privacy`, `/terms`, `/contact`, `/faq`).
  - [x] `S00-T4` إضافة البنية الأولية لإعلانات Google AdSense (`src/lib/ads.ts`, `AdBanner.tsx`, `/ads.txt`, `StoreSheet.tsx`) وربطها بإعدادات الإدارة.
- **Definition of Done:**
  - `npm run lint && npm run typecheck && npm run validate:questions && npm test && npm run build` تنجح بالكامل.

---

## المرحلة 1: الأساس السحابي، بنك الأسئلة، والتحليلات (Cloud DB & Observability)

### STEP-01: ربط قاعدة البيانات Cloudflare D1 وUpstash Redis الموزّع وتشغيلهما
- **Status:** `DONE`
- **Phase:** Phase 1 — Cloud Infrastructure
- **Goal:** نقل الأسئلة والجلسات والبلاغات وإعدادات الموقع إلى Cloudflare D1 مع Rate Limiting موزّع عبر Upstash Redis وفحص صحة موحد.
- **Required Env Keys:** `SESSION_SECRET`, `ADMIN_API_TOKEN`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `IP_HASH_SALT`
- **Owner Requirements:**
  - ربط Cloudflare D1 binding (`DB`) في إعدادات Cloudflare Workers / OpenNext عند النشر الإنتاجي.
  - إنشاء قاعدة Upstash Redis مجانية وتوفير `UPSTASH_REDIS_REST_URL` و`UPSTASH_REDIS_REST_TOKEN`.
  - اعتماد قيم الإنتاج لـ `SESSION_SECRET` و`ADMIN_API_TOKEN` و`IP_HASH_SALT`.
- **Tasks:**
  - [x] `S01-T1` بناء طبقة قاعدة البيانات السحابية `src/lib/db.ts` (Cloudflare D1) مع Fallback للبنك الثابت وطبقة الكاش `src/lib/questions-source.ts`.
  - [x] `S01-T2` ربط `/api/reports` و`/api/admin/questions` و`/api/admin/overview` و`/api/admin/settings` و`/api/settings` و`/api/sessions/verify` بقاعدة D1.
  - [x] `S01-T3` ترقية `src/lib/rate-limit.ts` لاستخدام `@upstash/redis` مع إبقاء Fallback للذاكرة المحلية عند التطوير بدون Redis.
  - [x] `S01-T4` تحديث `/api/health` لفحص جاهزية قاعدة البيانات D1 وRedis وإرجاع مصدر البيانات الفعلي.
  - [x] `S01-T5` إضافة اختبارات وحدة للـ Rate Limiting وFallback الإعدادات والإعلانات (`tests/infra.test.mts`).
- **Definition of Done:**
  - مسارات الـ API تقرأ وتكتب في D1، Rate Limiting يدعم Upstash Redis، و`/api/health` وجميع الاختبارات تنجح بدون أخطاء.

### STEP-02: استكمال لوحة الإدارة (البلاغات + الصعوبة) وتوسيع بنك الأسئلة إلى 1,000+ سؤال عربي
- **Status:** `IN_PROGRESS`
- **Phase:** Phase 1 — Content & Editorial Engine
- **Goal:** إكمال لوحة `/admin` لإدارة بلاغات اللاعبين واستيراد الأسئلة الجماعي، ورفع بنك الأسئلة العربي من 300 إلى 1,000+ سؤال مدقق.
- **Required Env Keys:** `ADMIN_API_TOKEN`
- **Owner Requirements:**
  - مراجعة واعتماد الأسئلة الحساسة (الدينية والتاريخية) قبل النشر العام.
  - الاحتفاظ برمز `ADMIN_API_TOKEN` القوي وعدم مشاركته علناً.
- **Tasks:**
  - [x] `S02-T1` إضافة مسار `/api/admin/reports` (GET/PATCH) وتبويب مراجعة وحل البلاغات داخل لوحة `/admin` (`AdminReportsPanel`).
  - [x] `S02-T2` إضافة استيراد جماعي (Bulk JSON/CSV Import) داخل `AdminQuestions.tsx` مع معاينة الأخطاء قبل الحفظ في D1.
  - [ ] `S02-T3` إضافة مؤشرات أداء الأسئلة (نسبة الإجابة الصح لكل سؤال) في `/admin` وتصفية الأسئلة التي تحتاج مراجعة.
  - [ ] `S02-T4` توسيع بنك الأسئلة العربي من 300 إلى 1,000+ سؤال موثق وموزع بتوازن على التصنيفات والصعوبات مع اجتياز `npm run validate:questions`.
- **Definition of Done:**
  - يمكن للمشرف مراجعة وإغلاق البلاغات واستيراد دفعات أسئلة من `/admin`، ويحتوي البنك ≥ 1,000 سؤال عربي مدقق.

### STEP-03: نظام التحليلات ومراقبة الأخطاء (Analytics & Observability)
- **Status:** `LOCKED`
- **Phase:** Phase 1 — Measurement
- **Goal:** قياس سلوك اللاعبين بدقة (الاحتفاظ، التسرب، الأرباح) واكتشاف أي عطل فور حدوثه دون انتهاك خصوصية الأطفال.
- **Required Env Keys:** `SENTRY_DSN`, `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_POSTHOG_HOST`
- **Owner Requirements:**
  - إنشاء مشروع على **Sentry** (مراقبة الأخطاء) وتوفير `SENTRY_DSN`.
  - إنشاء مشروع على **PostHog** أو **Google Analytics 4** وتوفير مفتاح التتبع العام.
- **Tasks:**
  - [ ] `S03-T1` دمج Sentry للخادم والمتصفح مع حذف أي بيانات حساسة (PII scrubbing) قبل الإرسال.
  - [ ] `S03-T2` إنشاء طبقة تحليلات موحدة `src/lib/analytics.ts` تتعقب الأحداث الأساسية: `round_started`, `round_completed`, `lifeline_used`, `store_opened`, `ad_reward_completed`, `challenge_shared`.
  - [ ] `S03-T3` ضمان احترام وضع حماية الأطفال (`is_minor_safe`) وتعطيل التتبع الشخصي تلقائياً لمن هم دون السن القانوني.
- **Definition of Done:**
  - الأخطاء تصل إلى Sentry، ولوحة Funnel في PostHog/GA4 تسجل دورة اللعب كاملة من الزيارة حتى نهاية الجولة.

---

## المرحلة 2: الحسابات السحابية، المتصدرين، والدوريات (Retention Engine)

### STEP-04: حسابات اللاعبين الاختيارية ومزامنة التقدم السحابي
- **Status:** `LOCKED`
- **Phase:** Phase 2 — Cloud Identity
- **Goal:** تمكين اللاعب من حفظ عملاته ونجومه والستريك سحابياً عند الرغبة مع بقاء اللعب الفوري كضيف بدون تسجيل إجباري.
- **Required Env Keys:** `AUTH_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `APPLE_ID`, `APPLE_SECRET`
- **Owner Requirements:**
  - إنشاء OAuth 2.0 Client IDs في **Google Cloud Console** (`GOOGLE_CLIENT_ID` + `GOOGLE_CLIENT_SECRET`).
  - إعداد **Apple Sign-In** (عند الجاهزية لدعم iOS/Apple).
- **Tasks:**
  - [ ] `S04-T1` دمج Auth.js (NextAuth v5) بدعم تسجيل الدخول الاختياري عبر Google وApple وتوليد ملف في `player_profiles`.
  - [ ] `S04-T2` بناء آلية ترقية سلسة (Guest-to-Account Merge) تدمج تقدم `localStorage` مع السحابة بأمان دون مضاعفة العملات أو الغش.
  - [ ] `S04-T3` ربط الجلسات التنافسية المكتملة بحساب اللاعب وتحديث نقاط الخبرة والستريك عبر السيرفر.
- **Definition of Done:**
  - اللاعب يبدأ اللعب بدون حساب، وإذا سجل دخوله ينتقل تقدمه وتُحفظ نتائجه عبر الأجهزة المختلفة.

### STEP-05: لوحات المتصدرين الحقيقية والدوريات الأسبوعية (Leagues)
- **Status:** `LOCKED`
- **Phase:** Phase 2 — Competition & Habit Loops
- **Goal:** تحويل اللعب الفردي إلى منافسة مستمرة عبر ترتيب عالمي ومحلي ودوريات أسبوعية تحفّز العودة يومياً.
- **Required Env Keys:** `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`
- **Owner Requirements:**
  - لا توجد مفاتيح جديدة مطلوبة (يعتمد على D1 وUpstash Redis وحسابات STEP-04).
- **Tasks:**
  - [ ] `S05-T1` تنفيذ نظام الترتيب السريع عبر Upstash Redis Sorted Sets + لقطات أسبوعية في قاعدة البيانات (يومي / أسبوعي / كل الأوقات، عالمي / حسب الدولة / حسب التصنيف).
  - [ ] `S05-T2` بناء نظام الدوريات الأسبوعية (برونزي ← فضي ← ذهبي ← ماسي ← أسطوري) مع ترقية أعلى اللاعبين وهبوط غير النشطين أسبوعياً.
  - [ ] `S05-T3` إضافة واجهة المتصدرين والدوري وبطاقة الملف الشخصي داخل التطبيق.
- **Definition of Done:**
  - الترتيب يتحدث لحظياً بعد الجولات الموثقة من السيرفر دون السماح بأي نتائج مزورة.

---

## المرحلة 3: محركات الانتشار الفيروسي الجماعي (Viral Multiplayer)

### STEP-06: تحديات 1 ضد 1 حقيقية + بطاقات مشاركة ديناميكية (OG Images)
- **Status:** `LOCKED`
- **Phase:** Phase 3 — Social Virality
- **Goal:** تحويل رابط التحدي من تجربة فردية إلى مواجهة حقيقية بين الأصدقاء مع صور مشاركة تجذب النقرات على واتساب وتيك توك.
- **Required Env Keys:** `NEXT_PUBLIC_SITE_URL`
- **Owner Requirements:**
  - ربط الدومين الرسمي للإنتاج في `NEXT_PUBLIC_SITE_URL` حتى تظهر صور معاينة الروابط (Open Graph) بشكل سليم في واتساب وإكس وتيليغرام.
- **Tasks:**
  - [ ] `S06-T1` حفظ تحديات 1v1 في قاعدة البيانات مع نتيجة المرسل وزمنه، وعرض مقارنة وجهاً لوجه للمستقبل بعد إكمال التحدي.
  - [ ] `S06-T2` إضافة زر **"أعد التحدي (Rematch)"** وإشعارات داخلية لنتائج التحديات المنتهية.
  - [ ] `S06-T3` بناء مولد صور معاينة ديناميكية (`next/og`) يعرض نتيجة المتحدي والتصنيف لجعل كل رابط مشارك إعلاناً مجانياً للمنصة.
- **Definition of Done:**
  - أي رابط تحدٍّ يعرض مقارنة حقيقية بين اللاعبين وصورة OG مخصصة عند مشاركته.

### STEP-07: غرف التحدي المباشر (Live Party Rooms — مثل Kahoot)
- **Status:** `LOCKED`
- **Phase:** Phase 3 — Real-Time Party Engine
- **Goal:** تمكين العائلات والمدارس وصُنّاع المحتوى (TikTok/YouTube/Discord) من إقامة مسابقات جماعية حية برمز دخول فوري.
- **Required Env Keys:** `NEXT_PUBLIC_REALTIME_KEY`, `REALTIME_API_SECRET`
- **Owner Requirements:**
  - اختيار وتوفير مفاتيح خدمة WebSockets / Durable Objects مُدارة (مثل **Cloudflare Durable Objects** أو **Ably** أو **Pusher**) لتحمل مئات اللاعبين في الغرفة الواحدة.
- **Tasks:**
  - [ ] `S07-T1` بناء خادم حالة الغرف المباشرة برمز 6 أرقام (`JOIN CODE`) وإدارة المضيف واللاعبين ومنع الغش الزمني.
  - [ ] `S07-T2` بناء شاشة المضيف (Host Lobby + تحكم بالسؤال التالي + لوحة الصدارة بين الأسئلة) وشاشة اللاعبين المتزامنة.
  - [ ] `S07-T3` إضافة منصة التتويج النهائية (Top 3 Podium) وبطاقة مشاركة نتيجة الغرفة.
- **Definition of Done:**
  - غرفة حية تضم 20+ لاعباً متزامناً تعمل بسلاسة مع عداد موحد ومنصة فائزين بدون انقطاع.

---

## المرحلة 4: التوسع العالمي، تعدد اللغات، وجلب زيارات جوجل (Global & SEO)

### STEP-08: البنية متعددة اللغات والاتجاهات (`i18n` RTL / LTR)
- **Status:** `LOCKED`
- **Phase:** Phase 4 — Internationalization
- **Goal:** كسر حاجز اللغة العربية لفتح الأسواق العالمية (الإنجليزية، الإسبانية، الفرنسية، وغيرها) مع الحفاظ على تجربة عربية مثالية.
- **Required Env Keys:** —
- **Owner Requirements:**
  - اعتماد قائمة اللغات المستهدفة للإطلاق العالمي (التوصية: `ar`, `en`, `es`, `fr` كدفعة أولى).
- **Tasks:**
  - [ ] `S08-T1` دمج `next-intl` وتمرير `lang` و`dir` (`rtl` / `ltr`) ديناميكياً في `src/app/[locale]/layout.tsx`.
  - [ ] `S08-T2` استخراج كافة النصوص الثابتة من الواجهات إلى ملفات ترجمة منظمة (`messages/ar.json`, `messages/en.json`, ...).
  - [ ] `S08-T3` فصل لغة واجهة التطبيق عن لغة الأسئلة المختارة مع مبدّل لغة واضح ومريح.
- **Definition of Done:**
  - التطبيق يعمل بسلاسة باللغتين العربية والإنجليزية (ولغات الدفعة الأولى) في الاتجاهين RTL وLTR دون تداخل في التصميم.

### STEP-09: توطين الأسئلة عالمياً + صفحات الـ SEO المولّدة آلياً (Programmatic SEO)
- **Status:** `LOCKED`
- **Phase:** Phase 4 — Global Content & Organic Growth
- **Goal:** جذب ملايين الزيارات المجانية من محركات البحث العالمية وتقديم محتوى محلي يشعر كل مستخدم في دولته أنه صُنع له.
- **Required Env Keys:** `NEXT_PUBLIC_SITE_URL`
- **Owner Requirements:**
  - تفعيل الدومين الرسمي مع **Cloudflare** (CDN + WAF + DDoS Protection).
  - التحقق من الملكية في **Google Search Console** و**Bing Webmaster Tools**.
- **Tasks:**
  - [ ] `S09-T1` إضافة 2,000+ سؤال إنجليزي متوطن ثقافياً (عالمي + أمريكا/بريطانيا) وحزم أولية للغات الإضافية مع سكريبت تحقق متعدد اللغات.
  - [ ] `S09-T2` بناء صفحات SSR/ISR عامة لكل تصنيف ومستوى واختبار يومي (`/[locale]/quiz/[category]`) مع بيانات منظمة `JSON-LD` (`Quiz` / `FAQPage`).
  - [ ] `S09-T3` تحديث `sitemap.ts` و`robots.ts` وأوصاف الـ Meta/Hreflang لكل لغة وتصنيف.
- **Definition of Done:**
  - مئات الصفحات المفهرسة بـ `hreflang` صحيح وبيانات `JSON-LD` صالحة وحزم أسئلة عالمية متوازنة.

---

## المرحلة 5: منظومة الربح الاحترافية والامتثال القانوني (Monetization)

### STEP-10: الامتثال القانوني (GDPR / COPPA) + AdSense + H5 Games Rewarded Ads
- **Status:** `LOCKED`
- **Phase:** Phase 5 — Ad Revenue Optimization
- **Goal:** تفعيل إعلانات ويب عالية العائد (بانر + فيديو بمكافأة وشاشة كاملة بين الجولات) بطريقة تحمي الحساب من الإغلاق وتلتزم بقوانين أوروبا وأمريكا.
- **Required Env Keys:** `NEXT_PUBLIC_ADS_ENABLED`, `NEXT_PUBLIC_ADSENSE_CLIENT_ID`, `NEXT_PUBLIC_ADSENSE_RESULT_SLOT_ID`, `NEXT_PUBLIC_ADSENSE_REWARDED_SLOT_ID`
- **Owner Requirements:**
  - دومين مدفوع نشط وقبول الموقع في **Google AdSense**.
  - تفعيل **Google Certified CMP (GDPR IAB TCF 2.2)** من داخل لوحة AdSense.
  - التقديم وتفعيل **Google AdSense H5 Games Ads** للحصول على وحدات `adBreak()` (Interstitial & Rewarded).
  - مراجعة قانونية نهائية لصفحات `/privacy` و`/terms` بجميع اللغات.
- **Tasks:**
  - [ ] `S10-T1` دمج نافذة موافقة GDPR CMP وبوابة فحص العمر / وضع حماية الأطفال لإرسال وسوم `TFCD` / `npa=1` للإعلانات غير المخصصة.
  - [ ] `S10-T2` ترقية مكافآت المتجر والفواصل بين الجولات لاستخدام **Ad Placement API (`adBreak()`)** عند التفعيل مع الإبقاء على عدم مقاطعة اللعب أبداً.
  - [ ] `S10-T3` إضافة قياس إيرادات الإعلانات ومعدل الإكمال في التحليلات وضبط حدود التكرار (Frequency Capping).
- **Definition of Done:**
  - الإعلانات والمكافآت تعمل فعلياً على الدومين الإنتاجي مع تمرير فحوصات GDPR CMP وAdSense بدون أي مخالفات CSP.

### STEP-11: الاشتراكات (Tahaddi Plus)، حزم العملات، وباقة صُنّاع المحتوى (B2B / Host Pro)
- **Status:** `LOCKED`
- **Phase:** Phase 5 — Recurring Revenue (Subscriptions & IAP)
- **Goal:** تحويل المنصة من الاعتماد على الإعلانات فقط إلى نموذج هجين يدر دخلاً شهرياً متكرراً (ARR) من الأفراد وصُنّاع المحتوى والمدارس.
- **Required Env Keys:** `STRIPE_SECRET_KEY`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`, `STRIPE_WEBHOOK_SECRET`, `LOCAL_PAYMENT_API_KEY`, `LOCAL_PAYMENT_WEBHOOK_SECRET`
- **Owner Requirements:**
  - إنشاء حساب **Stripe** وتفعيل المنتجات/الخطط (للدفع العالمي).
  - اختيار وتفعيل بوابة دفع محلية للمنطقة العربية مثل **Paymob** أو **Moyasar** أو **Tap Payments** (لزيادة التحويل بالعملات المحلية).
- **Tasks:**
  - [ ] `S11-T1` بناء جدول ومزايا اشتراك **Tahaddi Plus** (إزالة الإعلانات، قلوب ومساعدات مضاعفة، استعادة الستريك، شارات وإطارات حصرية) مع تسعير مرن حسب القوة الشرائية لكل دولة (PPP).
  - [ ] `S11-T2` بناء باقة **Host Pro (B2B / Creators)** لغرف البث المباشر الكبيرة (100–500 لاعب) ورفع حزم أسئلة خاصة وتقارير النتائج.
  - [ ] `S11-T3` ربط Stripe Checkout + Webhooks الموقعة (وإضافة بوابة الدفع المحلية) وتحديث الصلاحيات في قاعدة البيانات بأمان تام.
- **Definition of Done:**
  - دورة الدفع والاشتراك والإلغاء تعمل آلياً عبر Webhooks موثقة وتُفعّل المزايا وإخفاء الإعلانات لحظياً.

---

## المرحلة 6: تطبيقات الموبايل، AdMob Mediation، واختبار الضغط (Mobile & Scale)

### STEP-12: إطلاق Android & iOS + AdMob Mediation + اختبار الضغط العالمي k6
- **Status:** `LOCKED`
- **Phase:** Phase 6 — App Stores & Million-Scale Readiness
- **Goal:** التواجد على Google Play وApple App Store بوساطة إعلانية احترافية ومشتريات متاجر وإشعارات عودة واستعداد لملايين الزيارات.
- **Required Env Keys:** `ADMOB_ANDROID_APP_ID`, `ADMOB_IOS_APP_ID`, `REVENUECAT_PUBLIC_API_KEY`, `REVENUECAT_WEBHOOK_SECRET`, `FCM_SERVER_CREDENTIALS`
- **Owner Requirements:**
  - حساب **Google Play Developer** (\$25 مرة واحدة) وحساب **Apple Developer Program** (\$99 سنوياً).
  - حساب **Google AdMob** + ربط وساطة **AppLovin / Unity Ads** لرفع eCPM.
  - حساب **RevenueCat** لإدارة اشتراكات المتاجر ومزامنتها مع اشتراكات الويب.
  - إعداد **Firebase (FCM)** و**Apple APNs** للإشعارات.
- **Tasks:**
  - [ ] `S12-T1` تغليف التطبيق للموبايل عبر **Capacitor** (أو بناء واجهة React Native متصلة بنفس API) مع دعم الاهتزاز (Haptics) والشاشة الكاملة.
  - [ ] `S12-T2` دمج **AdMob + AppLovin Mediation** (Banner + Interstitial بين الجولات + Rewarded Video) وربط **RevenueCat** لتوحيد المشتريات بين الويب والموبايل.
  - [ ] `S12-T3` تفعيل إشعارات الموبايل الذكية (تذكير سؤال اليوم، تحدي جديد من صديق، تنبيه الدوري الأسبوعي).
  - [ ] `S12-T4` تنفيذ اختبار ضغط شامل عبر `load-tests/k6-load-test.js` على بيئة Staging والتحقق من `P95 < 400ms` ومعدل أخطاء `< 1%` قبل الحملات التسويقية.
- **Definition of Done:**
  - التطبيق منشور على Google Play وApp Store، الاشتراكات متزامنة عبر المنصات، واختبار الضغط k6 ناجح للأحمال العالية.
