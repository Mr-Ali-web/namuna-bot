import { db } from 'sdk';
import { and, desc, eq, inArray, lt } from 'sdk/db';
import { assertAdmin } from '../lib/admin.js';
import { toIso } from '../lib/format.js';
import { users, messages } from '../schema.js';

const DEFAULT_LIMIT = 30;
const MAX_LIMIT = 50;

export default async function (input, ctx) {
  assertAdmin(ctx);

  const limit = Math.min(Math.max(Number(input?.limit) || DEFAULT_LIMIT, 1), MAX_LIMIT);
  const beforeId = Number(input?.beforeId) || 0;
  const onlyUnread = !!input?.onlyUnread;

  const filters = [];
  if (beforeId > 0) filters.push(lt(messages.id, beforeId));
  if (onlyUnread) filters.push(eq(messages.isRead, false));

  const query = db.select().from(messages);
  if (filters.length === 1) query.where(filters[0]);
  else if (filters.length > 1) query.where(and(...filters));

  const [rows, unreadTotal] = await Promise.all([
    query.orderBy(desc(messages.id)).limit(limit + 1).all(),
    db.$count(messages, eq(messages.isRead, false)),
  ]);

  const hasMore = rows.length > limit;
  const page = rows.slice(0, limit);

  const tgIds = [...new Set(page.map((m) => m.userId))];
  const senders = tgIds.length
    ? await db.select({
        tgId: users.tgId,
        firstName: users.firstName,
        lastName: users.lastName,
        username: users.username,
      }).from(users).where(inArray(users.tgId, tgIds)).all()
    : [];
  const senderByTgId = new Map(senders.map((u) => [u.tgId, u]));

  return {
    messages: page.map((m) => {
      const sender = senderByTgId.get(m.userId);
      return {
        id: m.id,
        tgId: m.userId,
        firstName: sender?.firstName ?? null,
        lastName: sender?.lastName ?? null,
        username: sender?.username ?? null,
        text: m.text,
        isRead: !!m.isRead,
        createdAt: toIso(m.createdAt),
      };
    }),
    unreadTotal,
    hasMore,
  };
}
