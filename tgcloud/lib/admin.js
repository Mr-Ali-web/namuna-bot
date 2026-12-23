import { db, EndpointError } from 'sdk';
import { and, eq, gte, desc } from 'sdk/db';
import { ADMIN_ID } from './config.js';
import { startOfTashkentDay, toIso } from './format.js';
import { users, messages, broadcasts, orders } from '../schema.js';

export function isAdmin(userId) {
  return Number(userId) === ADMIN_ID;
}

export function assertAdmin(ctx) {
  const id = Number(ctx?.initData?.user?.id);
  if (!isAdmin(id)) {
    throw new EndpointError("Ruxsat yo'q: bu bo'lim faqat admin uchun.", { code: 'FORBIDDEN' });
  }
  return id;
}

const STATUS_LABELS = {
  queued: 'navbatda',
  sending: 'yuborilmoqda',
  done: 'yakunlandi',
  failed: 'xato bilan to‘xtadi',
};

export function broadcastStatusText(b) {
  const label = STATUS_LABELS[b.status] ?? b.status;
  const failed = b.failed ? `, xato: ${b.failed}` : '';
  return `📣 So'nggi xabar: ${b.sent}/${b.total} yuborildi (${label}${failed})`;
}

export async function getStats() {
  const now = new Date();
  const dayStart = startOfTashkentDay(now.getTime());
  const weekAgo = new Date(now.getTime() - 7 * 86400 * 1000);

  const [total, today, active7d, blocked, msgTotal, unread, orderTotal, orderNew] = await Promise.all([
    db.$count(users),
    db.$count(users, gte(users.joinedAt, dayStart)),
    db.$count(users, and(gte(users.lastSeenAt, weekAgo), eq(users.isBlocked, false))),
    db.$count(users, eq(users.isBlocked, true)),
    db.$count(messages),
    db.$count(messages, eq(messages.isRead, false)),
    db.$count(orders),
    db.$count(orders, eq(orders.status, 'new')),
  ]);

  const last = await db.select().from(broadcasts).orderBy(desc(broadcasts.id)).limit(1).get();

  return {
    users: { total, today, active7d, blocked },
    messages: { total: msgTotal, unread },
    orders: { total: orderTotal, new: orderNew },
    broadcast: last ? {
      id: last.id,
      text: last.text,
      status: last.status,
      total: last.total,
      sent: last.sent,
      failed: last.failed,
      createdAt: toIso(last.createdAt),
      finishedAt: toIso(last.finishedAt),
    } : null,
    generatedAt: now.toISOString(),
  };
}

export function statsText(stats) {
  const lines = [
    '📊 <b>Statistika</b>',
    '',
    `👥 Foydalanuvchilar: <b>${stats.users.total}</b>`,
    `🆕 Bugun qo'shilgan: <b>${stats.users.today}</b>`,
    `🔥 Faollar (7 kun): <b>${stats.users.active7d}</b>`,
    `🚫 Bloklaganlar: <b>${stats.users.blocked}</b>`,
    `✉️ Xabarlar: <b>${stats.messages.total}</b> (yangi: ${stats.messages.unread})`,
    `🛒 Buyurtmalar: <b>${stats.orders.total}</b> (yangi: ${stats.orders.new})`,
  ];
  if (stats.broadcast) lines.push('', broadcastStatusText(stats.broadcast));
  return lines.join('\n');
}
