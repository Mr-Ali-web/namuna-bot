import { api, db, tasks } from 'sdk';
import { ADMIN_ID, ADMIN_APP_URL } from './config.js';
import { esc, fullName } from './format.js';
import { orders } from '../schema.js';

export const ORDER_STATUSES = ['new', 'in_review', 'ready', 'published', 'rejected'];

export const ORDER_STATUS_LABELS = {
  new: 'Yangi',
  in_review: "Ko'rib chiqilmoqda",
  ready: 'Tayyor',
  published: 'Ishga tushdi',
  rejected: 'Rad etildi',
};

export const MAX_ORDER_TEXT = 4000;
export const MAX_RESULT_TEXT = 2000;
export const MAX_PRICE = 1_000_000_000;

export function formatPrice(price) {
  return `${Number(price ?? 0).toLocaleString('en-US').replaceAll(',', ' ')} so'm`;
}

function adminOrderText(order, from) {
  const who = from?.username ? `@${esc(from.username)}` : esc(fullName(from?.first_name, from?.last_name) || 'Foydalanuvchi');
  return [
    `🆕 <b>Yangi buyurtma #${order.id}</b>`,
    '',
    `👤 ${who} · ID <code>${order.userId}</code>`,
    '',
    esc(order.text.slice(0, 3000)),
    '',
    "Admin panelda ko'rib chiqing: holat, narx va natijani belgilang.",
  ].join('\n');
}

async function notifyAdmin(order, from) {
  const extra = ADMIN_APP_URL
    ? { reply_markup: { inline_keyboard: [[{ text: '🛠 Admin panelni ochish', web_app: { url: ADMIN_APP_URL } }]] } }
    : {};
  try {
    await api.sendMessage({
      chat_id: ADMIN_ID,
      text: adminOrderText(order, from),
      parse_mode: 'HTML',
      ...extra,
    });
  } catch (e) {
    console.error('admin order notify failed', e?.code, e?.description ?? e?.message);
  }
}

export const ANALYZE_ORDER_TASK = 'analyzeOrder';

export function parseOrderAi(o) {
  let analysis = null;
  if (o?.aiAnalysis) {
    try { analysis = JSON.parse(o.aiAnalysis); } catch { analysis = null; }
  }
  return {
    status: o?.aiStatus ?? 'idle',
    analysis,
    estimateSom: o?.aiEstimate ?? null,
    model: o?.aiModel ?? null,
    error: o?.aiError ?? null,
  };
}

export async function createOrder(from, text) {
  const now = new Date();
  const order = await db.insert(orders).values({
    userId: from.id,
    text: String(text).slice(0, MAX_ORDER_TEXT),
    status: 'new',
    price: 0,
    isPaid: false,
    resultText: null,
    createdAt: now,
    updatedAt: now,
  }).returning().get();
  await notifyAdmin(order, from);
  try {
    await tasks.enqueue(ANALYZE_ORDER_TASK, { id: order.id });
  } catch (e) {
    console.error('order analysis enqueue failed', order.id, e?.type ?? e?.message);
  }
  return order;
}

export function orderUserMessage(order) {
  const id = order.id;
  const result = order.resultText ? `\n\n${esc(order.resultText)}` : '';
  switch (order.status) {
    case 'in_review':
      return `🔍 Buyurtmangiz #${id} ko'rib chiqilmoqda. Tez orada javob beramiz.`;
    case 'ready':
      return [
        `✅ Buyurtmangiz #${id} tayyor!`,
        `Narxi: <b>${order.price > 0 ? formatPrice(order.price) : 'kelishiladi'}</b>.`,
        "To'lovni amalga oshirgach, admin uni ishga tushiradi.",
      ].join('\n') + result;
    case 'published':
      return `🚀 Buyurtmangiz #${id} tasdiqlandi va ishga tushdi!${result}`;
    case 'rejected':
      return `❌ Buyurtmangiz #${id} rad etildi.${result}`;
    default:
      return null;
  }
}

export async function notifyOrderStatus(order) {
  const text = orderUserMessage(order);
  if (!text) return false;
  try {
    await api.sendMessage({ chat_id: order.userId, text, parse_mode: 'HTML' });
    return true;
  } catch (e) {
    console.error('order notify failed', order.id, e?.code, e?.description ?? e?.message);
    return false;
  }
}
