# مين قدّها؟

لعبة مسابقات عربية لفريقين. موقع ثابت (Static Site) بدون سيرفر ولا قاعدة بيانات.

- `index.html`: اللعبة
- `questions.json`: بنك الأسئلة، كل سطر سؤال: `[الرقم، الفئة، المستوى 1-3، السؤال، الجواب، مجموعة الخيارات، الصورة]`
- `flags.json` و`shapes.json`: الأعلام والخرائط
- `render.yaml`: إعدادات Render

## النشر على Render

من Render: New ثم Static Site، اختر هذا المستودع، واترك Build Command فارغاً، واكتب `.` في Publish Directory.

## التجربة محلياً

    python3 -m http.server 8000
