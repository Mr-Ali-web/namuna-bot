# Changelog

## Unreleased

- Added an order flow: every plain message from a user is saved as an order
  (`orders` table), the admin gets a Telegram notification with an admin-panel
  button, and the panel has a new **Buyurtmalar** tab. The admin sets status
  (`Yangi` → `Ko'rib chiqilmoqda` → `Tayyor` → `Ishga tushdi` | `Rad etildi`),
  price, paid flag and result text; status changes notify the user in the bot.
  New endpoints: `adminOrders`, `adminOrderUpdate`; `/stat` now shows order counts.

- Fixed the plain Node server's local `sdk/db` package to re-export the default
  `db` alongside named exports, so the documented
  `import db, { sql } from 'sdk/db'` works without a `SyntaxError`.
