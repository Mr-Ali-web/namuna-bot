# Changelog

## Unreleased

- Added AI order analysis: a new order enqueues the `analyzeOrder` task, which
  asks OpenAI (`OPENAI_API_KEY`, optional `OPENAI_MODEL`, default `gpt-4o-mini`)
  for a short project plan, feature list and price estimate in Uzbek, and stores
  it on the order (`ai_status`, `ai_analysis`, `ai_estimate`, `ai_error`,
  `ai_model`, `ai_at`). The admin panel order card shows the AI plan and estimate;
  `/stat` and the bot flow stay the same.
- Added an order flow: every plain message from a user is saved as an order
  (`orders` table), the admin gets a Telegram notification with an admin-panel
  button, and the panel has a new **Buyurtmalar** tab. The admin sets status
  (`Yangi` → `Ko'rib chiqilmoqda` → `Tayyor` → `Ishga tushdi` | `Rad etildi`),
  price, paid flag and result text; status changes notify the user in the bot.
  New endpoints: `adminOrders`, `adminOrderUpdate`; `/stat` now shows order counts.

- Fixed the plain Node server's local `sdk/db` package to re-export the default
  `db` alongside named exports, so the documented
  `import db, { sql } from 'sdk/db'` works without a `SyntaxError`.
