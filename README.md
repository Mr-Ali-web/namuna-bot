# Namuna bot

Oddiy Node serverda (Render + PostgreSQL) ishlaydigan bot va admin Mini App paneli.
Foydalanuvchi botga yozgan har bir matni **buyurtma** sifatida qabul qilinadi (masalan:
«menga do'kon uchun bot kerak»). Buyurtma adminga Telegram xabari bilan boradi, admin
Telegram ichida ochiladigan panelning **Buyurtmalar** bo'limida holatini, narxini,
to'lovini va natijasini belgilaydi — holat o'zgarganda foydalanuvchiga bot orqali xabar
ketadi. Panelda yana foydalanuvchilar ro'yxati, xabarlar, statistika va ommaviy xabar bor.

## Tuzilma

| Yo'l | Vazifasi |
|------|----------|
| `server/index.js` | Node HTTP server: statik Mini App, `/api/<nom>` endpointlar, `/webhook`, vazifalar navbati |
| `server/db.js`, `server/sdk.js`, `server/init-data.js` | `sdk` / `sdk/db` o'rnini bosuvchi PostgreSQL va Bot API qatlami, initData tekshiruvi |
| `server/sdk-package/` | Mahalliy `sdk` paketi: `"."` → `server/sdk.js`, `"./db"` → `server/db.js` (default `db` va nomli eksportlar saqlanadi) |
| `tgcloud/schema.js` | Baza jadvallari: `users`, `messages`, `orders`, `broadcasts` |
| `tgcloud/handlers/message.js` | Kiruvchi xabarlar: `/start`, `/help`, `/profil`, `/stat`, `/xabar`, `/admin`; oddiy matn buyurtma bo'lib saqlanadi va adminga yuboriladi |
| `tgcloud/handlers/callback_query.js` | Inline tugmalar (`help`, `profile`, `admin:stats`) |
| `tgcloud/endpoints/` | Admin panel API: `adminStats`, `adminUsers`, `adminMessages`, `adminMessageUpdate`, `adminBroadcast`, `adminOrders`, `adminOrderUpdate` |
| `tgcloud/tasks/broadcast.js` | Ommaviy xabarni 25 talik partiyalab yuborish (429/403 holatlarini hisobga oladi) |
| `tgcloud/tasks/analyzeOrder.js` | Yangi buyurtmani OpenAI orqali tahlil qilib, reja va taxminiy narxni saqlaydi (`OPENAI_API_KEY`, ixtiyoriy `OPENAI_MODEL`) |
| `tgcloud/lib/` | Umumiy modullar: admin tekshiruvi, buyurtmalar (`orders.js`), formatlash, klaviaturalar, matnlar |
| `web/` | Admin Mini App (statik HTML/CSS/JS, build talab qilmaydi) |
| `tests/` | Testlar (`tests/run.mjs`), dizayn uchun mahalliy preview serveri va SDK stub |

## O'rnatish va ishga tushirish

```bash
npm install               # bog'liqliklar (pg, mahalliy sdk paketi)
npm test                  # muhit o'zgaruvchilarisiz ishlaydi
```

Serverni ishga tushirishdan oldin quyidagi o'zgaruvchilarni bering:

```bash
export NAMUNA_BOT_UCHUN='<BotFather tokeni>'
export DATABASE_URL='postgres://<foydalanuvchi>:<parol>@<host>/<baza>'
export TELEGRAM_WEBHOOK_SECRET='<maxfiy so`z>'
npm start                 # server/index.js, default PORT=3000
```

Ishga tushgandan keyin `http://localhost:3000/health` `ok` qaytaradi. Admin panel
(`/`) Telegram Mini App ichida ochiladi.

## Sozlash

Server quyidagi muhit o'zgaruvchilaridan foydalanadi (Render dashboardida beriladi):

- `NAMUNA_BOT_UCHUN` (yoki `TELEGRAM_BOT_TOKEN`) — BotFather bot tokeni
- `DATABASE_URL` — PostgreSQL ulanish manzili (jadvallar ishga tushganda o'zi yaratiladi)
- `TELEGRAM_WEBHOOK_SECRET` — webhook uchun maxfiy so'z
- `PORT` — Render beradi (default 3000)

`tgcloud/lib/config.js` dagi `ADMIN_ID` — admin Telegram ID si (hozir `8061628336`).
`ADMIN_APP_URL` — serverning https manzili (`https://<servis>.onrender.com/`).
Webhook: `https://api.telegram.org/bot<TOKEN>/setWebhook?url=<SERVER>/webhook&secret_token=<SECRET>`.

## Mahalliy `sdk` paketi

`package.json` dagi `"sdk": "file:server/sdk-package"` Node serverga `sdk` va
`sdk/db` importlarini beradi:

- `server/sdk-package/package.json` — `"."` → `server/sdk-package/index.js`
  (`db`, `api`, `fetch`, `tasks`, `EndpointError`, `BotApiError`, `TaskError`),
  `"./db"` → `server/sdk-package/db.js`
- `server/sdk-package/db.js` — `server/db.js` dan nomli eksportlarni
  (`export *`) va default `db` ni (`export { default }`) qayta eksport qiladi

Shuning uchun hujjatlardagi ikkala import usuli ham ishlaydi:

```js
import db, { sql } from 'sdk/db'
import { table, integer, text, eq, sql } from 'sdk/db'
```

Tekshirish:

```bash
node --input-type=module -e "import db, { sql } from 'sdk/db'; console.log(typeof db.select, typeof sql)"
# function function
```

## Tekshirish

```bash
npm test                  # handler, endpoint va task testlari
npm run preview:admin     # dizayn uchun mahalliy preview (namunaviy ma'lumot bilan), 4173-port
```

## Muammolarni hal qilish

- `DATABASE_URL is not set` — `DATABASE_URL` ni bering; jadvallar startda o'zi yaratiladi.
- `TELEGRAM_BOT_TOKEN is not set` — `NAMUNA_BOT_UCHUN` yoki `TELEGRAM_BOT_TOKEN` ni bering.
- Admin panel "Telegram ichida oching" deb ko'rsatsa — panel `initData` talab qiladi;
  uni Telegram Mini App sifatida oching yoki dizayn uchun `npm run preview:admin` dan foydalaning.
- Render'dagi bepul PostgreSQL manzili faqat Render tarmog'idan ochiladi; lokal
  kompyuterdan ulanmaydi.
- `import db from 'sdk/db'` da `SyntaxError` — `server/sdk-package/db.js` da
  `export { default } from '../db.js';` qatori borligini va `node_modules/sdk`
  simlink ekanini tekshiring (`ls -la node_modules/sdk`).

## Deploy

Render Web Service (free, Frankfurt) GitHub'dagi `main` tarmog'idan avtomatik quriladi:

```bash
npm install && npm start  # build: npm install, start: npm start (server/index.js)
```
