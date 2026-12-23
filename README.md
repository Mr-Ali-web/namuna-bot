# Namuna bot

Telegram Serverless platformasida (tgcloud) ishlaydigan bot va admin Mini App paneli.
Bot foydalanuvchilarni bazada saqlaydi, ularning savol va takliflarini qabul qiladi,
admin esa Telegram ichida ochiladigan panel orqali ro'yxat, xabarlar, statistika va
ommaviy xabar yuborishni boshqaradi.

## Tuzilma

| Yo'l | Vazifasi |
|------|----------|
| `tgcloud/schema.js` | Baza jadvallari: `users`, `messages`, `broadcasts` |
| `tgcloud/handlers/message.js` | Kiruvchi xabarlar: `/start`, `/help`, `/profil`, `/stat`, `/xabar`, `/admin` va foydalanuvchi fikrlari |
| `tgcloud/handlers/callback_query.js` | Inline tugmalar (`help`, `profile`, `admin:stats`) |
| `tgcloud/endpoints/` | Admin panel API: `adminStats`, `adminUsers`, `adminMessages`, `adminMessageUpdate`, `adminBroadcast` |
| `tgcloud/tasks/broadcast.js` | Ommaviy xabarni 25 talik partiyalab yuborish (429/403 holatlarini hisobga oladi) |
| `tgcloud/lib/` | Umumiy modullar: admin tekshiruvi, formatlash, klaviaturalar, matnlar |
| `web/` | Admin Mini App (statik HTML/CSS/JS, build talab qilmaydi) |
| `tests/` | Testlar (`tests/run.mjs`), dizayn uchun mahalliy preview serveri va SDK stub |

## Sozlash

1. Bot tokenini `@BotFather` orqali oling va loyihaga ulang:
   `npx tgcloud login` yoki `TGCLOUD_TOKEN` muhit o'zgaruvchisi orqali.
2. `tgcloud/lib/config.js` dagi `ADMIN_ID` — admin Telegram ID si (hozir `8061628336`).
3. `npx tgcloud push` dan keyin chiqqan Mini App URL ini `ADMIN_APP_URL` ga yozing
   va yana `push` qiling — shundan keyin botda "Admin panel" tugmasi paydo bo'ladi.
4. `npx tgcloud migrate` — baza jadvallarini yaratadi (push bazaga tegmaydi).

## Tekshirish

```bash
npm test                  # handler, endpoint va task testlari
npm run preview:admin     # dizayn uchun mahalliy preview (namunaviy ma'lumot bilan), 4173-port
```

## Deploy

```bash
npm run deploy            # npx tgcloud push: kod, statik sayt va vazifalarni yuklaydi
```
