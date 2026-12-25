# دليل التشغيل: PanierLocal x ZADNA OS Backend

## 0. المتطلبات
- Python 3.12 (للتحقق: `python --version`)
- Docker Desktop (للتحقق: `docker compose version`)
- اختياري: curl و jq لتجربة المسارات

## 1. تشغيل قاعدة البيانات
من مجلد المشروع (الذي فيه `docker-compose.yml`):
```bash
docker compose up -d
docker compose ps        # انتظر حتى تصبح حالة db "healthy"
```
إن كان المنفذ 5432 مشغولاً، أوقف PostgreSQL الآخر أو غيّر المنفذ في `docker-compose.yml` وفي `DATABASE_URL`.

## 2. بيئة Python
Linux و macOS:
```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```
Windows (PowerShell):
```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```
إن منع PowerShell التفعيل: `Set-ExecutionPolicy -Scope Process Bypass` ثم أعد المحاولة.

## 3. الإعدادات
```bash
cp .env.example .env         # macOS و Linux
Copy-Item .env.example .env  # Windows PowerShell
```
الملف `.env.example` يبدأ بنقطة فبعض المتصفحات وبرامج فك الضغط تخفيه. يوجد نسخة مطابقة ظاهرة باسم `env.example`: `Copy-Item env.example .env`.
لا تنشئ `.env` بالأمر `echo >` في PowerShell 5 لأنه يكتبه بترميز UTF-16. ويمكن كتابة `DATABASE_URL` بصيغة `postgresql+psycopg://` أو `postgresql://` العادية (تُحوَّل تلقائياً).
افتح `.env` وضع قيمة حقيقية لـ `JWT_SECRET` (32 حرفاً عشوائياً على الأقل):
```bash
python -c "import secrets; print(secrets.token_urlsafe(48))"
```
وأضف رابط الفرونت اند إلى `CORS_ORIGINS` (القيمة الافتراضية تسمح بـ `http://localhost:5173`).

## 4. إنشاء الجداول والبيانات التجريبية
```bash
alembic upgrade head        # ينشئ 23 جدولاً ويفعّل trigger منع تعديل inventory_movements
python scripts/seed.py      # 58 ولاية، مراكز التوزيع، مستخدمون، منتجات، ملف المواسم
```
آخر سطر متوقع: `seed.py completed successfully.`

## 5. تشغيل الخادم
```bash
uvicorn app.main:app --reload --port 8000
```
- فحص الحياة: http://localhost:8000/health  يعطي `{"status":"ok"}`
- التوثيق التفاعلي: http://localhost:8000/docs
- عنوان الـ API للفرونت: `http://localhost:8000/api/v1`

## 6. تجربة سريعة (كلمة السر لكل الحسابات: `DemoPass123!`)
| الدور | البريد |
|---|---|
| زبون | customer@demo.dz |
| منتج (موثّق) | supplier1@demo.dz و supplier2@demo.dz |
| منتج (غير موثّق) | supplier3@demo.dz |
| مدير مستودع محلي | local.alger@demo.dz |
| مدير مركز جهوي | regional.north@demo.dz |
| سائق | agent@demo.dz |
| أدمن | admin@demo.dz |

في صفحة `/docs`: نفّذ `POST /api/v1/auth/login`، انسخ `access_token`، اضغط **Authorize**، والصقه.

## 7. الاختبارات
اختبارات الوحدة لا تحتاج قاعدة بيانات:
```bash
pytest tests/unit
```
اختبارات التكامل تحتاج قاعدة اختبار منفصلة (اسمها يحتوي `test`، وتُفرَّغ جداولها عند كل اختبار):
```bash
docker compose exec db createdb -U panierlocal panierlocal_test
export TEST_DATABASE_URL=postgresql+psycopg://panierlocal:panierlocal@localhost:5432/panierlocal_test
pytest -q --cov=app
ruff check .
black --check .
```
في Windows PowerShell: `$env:TEST_DATABASE_URL="postgresql+psycopg://panierlocal:panierlocal@localhost:5432/panierlocal_test"`.
بدون `TEST_DATABASE_URL` يتم تخطي اختبارات التكامل (لا تفشل).

## 8. الربط مع الفرونت اند
1. في `.env` الخاص بالفرونت: `VITE_API_URL=http://localhost:8000` (بدون `/` في النهاية وبدون `/api/v1`).
2. في `.env` الخاص بالباك اند: تأكد أن `CORS_ORIGINS` يحتوي رابط الفرونت بالضبط، ثم أعد تشغيل uvicorn.
3. اتبع الملف `FRONTEND_INTEGRATION.md` والعقد `docs/API_CONTRACT.md`.

## 9. إعادة كل شيء من الصفر
```bash
docker compose down -v
docker compose up -d
alembic upgrade head && python scripts/seed.py
```

## 10. النشر (Render و Neon)
راجع `docs/DEPLOYMENT.md`. باختصار: ضع رابط Neon في `DATABASE_URL` (بصيغة `postgresql+psycopg://`)، و`JWT_SECRET` قوي، و`CORS_ORIGINS` برابط الفرونت المنشور. أمر البناء `pip install -r requirements.txt` وأمر التشغيل `uvicorn app.main:app --host 0.0.0.0 --port $PORT`، ثم نفّذ `alembic upgrade head` و`python scripts/seed.py` على قاعدة Neon. مسار فحص الصحة في Render: `/health`.

## 11. حل المشاكل
| العرض | الحل |
|---|---|
| `No module named 'app'` | نفّذ الأوامر من جذر المشروع والبيئة الافتراضية مفعّلة |
| `connection refused` | تأكد من `docker compose ps` ومن `DATABASE_URL` |
| `relation "users" does not exist` | لم تنفّذ `alembic upgrade head` |
| خطأ CORS في المتصفح | أضف عنوان الفرونت بالضبط (البروتوكول والمنفذ) إلى `CORS_ORIGINS` ثم أعد التشغيل |
| 401 بعد مدة | التوكن صالح 120 دقيقة، سجّل الدخول من جديد |
| أول طلب بطيء على Render | الخدمة المجانية تنام بعد حوالي 15 دقيقة، استدعِ `/health` أولاً |
