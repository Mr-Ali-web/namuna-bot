import { BOT_NAME } from './config.js';
import { esc, displayDate, fullName } from './format.js';

export function welcome(name) {
  return `Assalomu alaykum, <b>${esc(name)}</b>! 👋\n\nMen <b>${esc(BOT_NAME)}</b>man — Telegram Serverless'da ishlaydigan namuna bot.\n\nMenga savolingiz yoki taklifingizni yozib yuboring — xabaringiz adminga yetib boradi.`;
}

export function help(isAdmin) {
  const lines = [
    '<b>Buyruqlar</b>',
    '',
    '/start — botni qayta ishga tushirish',
    '/help — yordam',
    '/profil — profilingiz',
    '',
    "Savol yoki taklifni shunchaki matn qilib yozing — admin panelidagi xabarlar bo'limiga tushadi.",
  ];
  if (isAdmin) {
    lines.push(
      '',
      '<b>Admin buyruqlari</b>',
      '/admin — admin panel haqida',
      '/stat — statistika',
      '/xabar &lt;matn&gt; — barcha foydalanuvchilarga xabar yuborish',
    );
  }
  return lines.join('\n');
}

export function profile(user) {
  if (!user) return "Profil topilmadi. /start buyrug'ini yuboring.";
  const username = user.username ? `@${esc(user.username)}` : '—';
  return [
    '<b>👤 Profilingiz</b>',
    '',
    `Ism: <b>${esc(fullName(user.firstName, user.lastName))}</b>`,
    `Username: ${username}`,
    `ID: <code>${user.tgId}</code>`,
    `Ro'yxatdan o'tgan: ${displayDate(user.joinedAt) || '—'}`,
    `Yuborilgan xabarlar: ${user.msgCount ?? 0}`,
  ].join('\n');
}

export const feedbackSaved =
  "✅ Xabaringiz qabul qilindi va adminga yuborildi. Tez orada ko'rib chiqamiz.";

export const notTextOnly =
  'Men hozircha faqat matnli xabarlarni qabul qilaman. Iltimos, savolingizni yozib yuboring.';

export const adminOnly = '⛔ Bu buyruq faqat admin uchun.';

export const unknownCommand = "❓ Buyruq tanilmadi. /help orqali buyruqlar ro'yxatini ko'ring.";

export function adminPanelMissing() {
  return [
    '🛠 <b>Admin panel</b>',
    '',
    "Panel manzili hali sozlanmagan. <code>npx tgcloud push</code> chiqargan Mini App URL ini <code>tgcloud/lib/config.js</code> faylidagi <code>ADMIN_APP_URL</code> ga qo'ying va qayta push qiling.",
    '',
    "Hozircha statistikani /stat buyrug'i orqali ko'rasiz.",
  ].join('\n');
}

export function adminIntro() {
  return [
    '🛠 <b>Admin panel</b>',
    '',
    'Quyidagi tugma orqali admin panelni ochasiz: foydalanuvchilar, kelgan xabarlar va ommaviy xabar yuborish.',
    '',
    'Buyruqlar: /stat — statistika, /xabar &lt;matn&gt; — xabar yuborish.',
  ].join('\n');
}

export function adminPlain() {
  return "Admin buyruqlari: /admin, /stat, /xabar. Batafsil — /help.";
}

export function broadcastQueued(total) {
  return `📣 Xabar navbatga qo'yildi. ${total} ta foydalanuvchiga yuboriladi.\n\nJarayonni admin panelda kuzatib borishingiz mumkin.`;
}

export function broadcastUsage() {
  return "Foydalanish: <code>/xabar Xabar matni</code>\n\nMasalan: <code>/xabar Assalomu alaykum!</code>";
}

export function broadcastTooLong(max) {
  return `⛔ Xabar juda uzun: ${max} belgidan oshmasligi kerak.`;
}

export const broadcastEmpty = "⛔ Xabar matni bo'sh bo'lmasligi kerak.";
