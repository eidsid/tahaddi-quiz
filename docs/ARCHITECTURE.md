# المعمارية وتحمّل الزيارات العالية (Architecture & Scaling)

## الحقيقة الهندسية بخصوص «الزيارات الضخمة جداً»
لا يوجد سيرفر واحد يتحمل ملايين المستخدمين المتزامنين بدون طبقات كاش وتوزيع. لهذا صُممت **«تحدي»** لتكبر تدريجياً من تكلفة قريبة من الصفر إلى ملايين الزيارات دون إعادة بناء:

```text
المستخدمون (موبايل/ويب)
        │
        ▼
Cloudflare Edge (CDN + WAF + DDoS + Bot Control)
        │
        ├── 85%+ قراءات تُخدم مباشرة من الكاش (لا تصل للسيرفر أصلاً):
        │     • /               (Static / Cached HTML)
        │     • /api/packs/*    (ETag + must-revalidate so edits show immediately)
        │     • /api/daily      (ETag + must-revalidate daily question)
        │     • /icons/*        (Immutable 1 year)
        │
        └── <15% عمليات كتابة/تحقق تصل لتطبيق Next.js (Standalone Containers):
              • /api/sessions/start   (HMAC-signed + Rate Limited)
              • /api/sessions/verify  (Server-side scoring + anti-cheat)
              • /api/reports          (Validated + Rate Limited)
              │
              ▼
         Upstash Redis (Distributed Rate Limit & Hot Leaderboard Cache)
              │
              ▼
         PostgreSQL (db/schema.sql + Read Replicas + Backups)
```

## مراحل التوسع

| المرحلة | حجم الزيارات التقريبي | البنية المطلوبة |
|---|---|---|
| **1. الإطلاق الأول** | حتى آلاف يومياً | Vercel أو Cloudflare + Netlify + حزم الأسئلة المخبأة + `localStorage` |
| **2. النمو والمتصدرين** | عشرات إلى مئات الآلاف | إضافة PostgreSQL (Supabase/Neon) + Upstash Redis + Google OAuth |
| **3. الحملات والذروة** | ملايين الزيارات | Cloudflare Pro/Business + Read Replicas + طابور كتابة غير متزامن للنتائج + اختبار `k6` مسبق |

## قرار مهم بشأن الإجابات في الكاش
- في **اللعب العادي**، تُحمَّل حزمة الأسئلة مرة واحدة من الـ CDN ويعمل اللعب بسرعة فائقة على جهاز اللاعب (طلب واحد بدل 10 طلبات).
- في **التحديات التنافسية ولوحة المتصدرين**، مرّر `?mode=public` لحجب `correctIndex` و`explanation` من حزمة الأسئلة، وتُحتسب النتيجة **حصرياً على السيرفر** عبر `/api/sessions/verify` باستخدام توكن موقع بـ `HMAC-SHA256`.

## اختبار الضغط قبل أي إطلاق كبير
```bash
k6 run -e BASE_URL=https://staging.yourdomain.com load-tests/k6-load-test.js
```
راقب معدل الأخطاء (< 1%) وزمن الاستجابة P95 (< 400ms على الـ API، وأقل من 80ms من الـ CDN).
