# StarkGym — منصة التغذية الذكية 3D وإدارة أعضاء الجيم

تطبيق ويب عربي RTL مبني باستخدام **TanStack Start v1 + React 19 + Vite 8 + Tailwind CSS v4 + Three.js (WebGL 3D) + Framer Motion + Recharts + Zod + bcryptjs**.

## المزايا
- **واجهة الأعضاء (`/`)**:
  - مشهد دمبل أوليمبي ثلاثي الأبعاد تفاعلي (`Three.js` + `RoomEnvironment`).
  - بوابة دخول بكود الاشتراك مع حماية ضد تخمين الأكواد (5 محاولات كل 5 دقائق).
  - تحليل الوجبات بالذكاء الاصطناعي عبر `n8n` + ضغط الصور تلقائيًا + حلقة ماكروز 3D (`Macro3DChart`).
  - سجل يومي بتوقيت القاهرة (`Africa/Cairo`)، تتبع الوزن مع منحنى `LineChart`، وسجل آخر 100 تحليل ناجح.
- **لوحة الإدارة (`/admin`)**:
  - دخول مشفّر بـ `bcrypt` بصلاحيات `owner` / `full` / `readonly`.
  - التحليلات (6 بطاقات 3D + مخطط 7 أيام + تصدير CSV عربي)، إدارة الأعضاء، التنبيهات والنسخ الاحتياطية، سجل التغييرات، المشرفين، فحص اتصال `n8n`، والإعدادات.

## متغيرات البيئة (Environment Variables)
راجع ملف `.env.example`:
- `GOOGLE_SHEETS_SPREADSHEET_ID`: `11wD66leFFJXxKGpgoeVp2y3VUdrOu0aZm4OgVxlLowc`
- `GOOGLE_SHEETS_GATEWAY_URL` و `GOOGLE_SHEETS_GATEWAY_TOKEN` (اختياري — بدونهما يعمل التطبيق ببيانات تجريبية محلية).
- `N8N_WEBHOOK_URL`: `https://robotanexai3.app.n8n.cloud/webhook/calorie-estimate`
- `SESSION_SECRET`: مفتاح توقيع الجلسات (اختياري لكن يُنصح بتعيينه في الإنتاج).

## النشر على Google Cloud Run (الرابط الدائم من جوجل)
1. افتح [Google Cloud Run Console](https://console.cloud.google.com/run).
2. اضغط **Create Service** → اختر **Continuously deploy from a repository (Source or Function)**.
3. اربط هذا المستودع من GitHub واختر **Dockerfile** (مجهّز في جذر المشروع).
4. أضف متغيرات البيئة من `.env.example` في تبويب **Variables & Secrets**.
5. فعّل **Allow unauthenticated invocations** واضغط **Create** — ستحصل فورًا على رابط دائم من جوجل مثل `https://starkgym-xxxxx.run.app`.

## النشر السريع البديل (Render — Docker مجاني)
يمكنك ربط المستودع مباشرة على [Render](https://render.com) باستخدام ملف `render.yaml` الموجود في المشروع.

## التشغيل المحلي
```bash
npm install
npm run dev
```
أو بناء وتشغيل نسخة الإنتاج:
```bash
npm run build
npm start
```
