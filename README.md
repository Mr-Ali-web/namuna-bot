# Namuna bot

Oddiy Node serverda (Render + PostgreSQL) ishlaydigan bot va admin Mini App paneli.
Bot foydalanuvchilarni bazada saqlaydi, ularning savol va takliflarini qabul qiladi,
admin esa Telegram ichida ochiladigan panel orqali ro'yxat, xabarlar, statistika va
ommaviy xabar yuborishni boshqaradi.

## Tuzilma

| Yo'l | Vazifasi |
|------|----------|
| `server/index.js` | Node HTTP server: statik Mini App, `/api/<nom>` endpointlar, `/webhook`, vazifalar navbati |
| `server/db.js`, `server/sdk.js`, `server/init-data.js` | `sdk` / `sdk/db` o'rnini bosuvchi PostgreSQL va Bot API qatlami, initData tekshiruvi |
| `tgcloud/schema.js` | Baza jadvallari: `users`, `messages`, `broadcasts` |
| `tgcloud/handlers/message.js` | Kiruvchi xabarlar: `/start`, `/help`, `/profil`, `/stat`, `/xabar`, `/admin` va foydalanuvchi fikrlari |
| `tgcloud/handlers/callback_query.js` | Inline tugmalar (`help`, `profile`, `admin:stats`) |
| `tgcloud/endpoints/` | Admin panel API: `adminStats`, `adminUsers`, `adminMessages`, `adminMessageUpdate`, `adminBroadcast` |
| `tgcloud/tasks/broadcast.js` | Ommaviy xabarni 25 talik partiyalab yuborish (429/403 holatlarini hisobga oladi) |
| `tgcloud/lib/` | Umumiy modullar: admin tekshiruvi, formatlash, klaviaturalar, matnlar |
| `web/` | Admin Mini App (statik HTML/CSS/JS, build talab qilmaydi) |
| `tests/` | Testlar (`tests/run.mjs`), dizayn uchun mahalliy preview serveri va SDK stub |

## Sozlash

Server quyidagi muhit o'zgaruvchilaridan foydalanadi (Render dashboardida beriladi):

- `NAMUNA_BOT_UCHUN` (yoki `TELEGRAM_BOT_TOKEN`) — BotFather bot tokeni
- `DATABASE_URL` — PostgreSQL ulanish manzili (jadvallar ishga tushganda o'zi yaratiladi)
- `TELEGRAM_WEBHOOK_SECRET` — webhook uchun maxfiy so'z
- `PORT` — Render beradi (default 3000)

`tgcloud/lib/config.js` dagi `ADMIN_ID` — admin Telegram ID si (hozir `8061628336`).
`ADMIN_APP_URL` — serverning https manzili (`https://<servis>.onrender.com/`).
Webhook: `https://api.telegram.org/bot<TOKEN>/setWebhook?url=<SERVER>/webhook&secret_token=<SECRET>`.

## Tekshirish

```bash
npm test                  # handler, endpoint va task testlari
npm run preview:admin     # dizayn uchun mahalliy preview (namunaviy ma'lumot bilan), 4173-port
```

## Deploy

Render Web Service (free, Frankfurt) GitHub'dagi `main` tarmog'idan avtomatik quriladi:

```bash
npm install && npm start  # build: npm install, start: npm start (server/index.js)
```
