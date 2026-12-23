import { db } from 'sdk';
import { and, desc, eq, inArray, lt } from 'sdk/db';
import { assertAdmin } from '../lib/admin.js';
import { ORDER_STATUSES, parseOrderAi } from '../lib/orders.js';
import { toIso } from '../lib/format.js';
import { users, orders } from '../schema.js';

const DEFAULT_LIMIT = 30;
const MAX_LIMIT = 50;

export default async function (input, ctx) {
  assertAdmin(ctx);

  const limit = Math.min(Math.max(Number(input?.limit) || DEFAULT_LIMIT, 1), MAX_LIMIT);
  const beforeId = Number(input?.beforeId) || 0;
  const status = ORDER_STATUSES.includes(input?.status) ? input.status : null;

  const filters = [];
  if (beforeId > 0) filters.push(lt(orders.id, beforeId));
  if (status) filters.push(eq(orders.status, status));

  const query = db.select().from(orders);
  if (filters.length === 1) query.where(filters[0]);
  else if (filters.length > 1) query.where(and(...filters));

  const [rows, newTotal] = await Promise.all([
    query.orderBy(desc(orders.id)).limit(limit + 1).all(),
    db.$count(orders, eq(orders.status, 'new')),
  ]);

  const hasMore = rows.length > limit;
  const page = rows.slice(0, limit);

  const tgIds = [...new Set(page.map((o) => o.userId))];
  const owners = tgIds.length
    ? await db.select({
        tgId: users.tgId,
        firstName: users.firstName,
        lastName: users.lastName,
        username: users.username,
      }).from(users).where(inArray(users.tgId, tgIds)).all()
    : [];
  const ownerByTgId = new Map(owners.map((u) => [u.tgId, u]));

  return {
    orders: page.map((o) => {
      const owner = ownerByTgId.get(o.userId);
      return {
        id: o.id,
        tgId: o.userId,
        firstName: owner?.firstName ?? null,
        lastName: owner?.lastName ?? null,
        username: owner?.username ?? null,
        text: o.text,
        status: o.status,
        price: o.price ?? 0,
        isPaid: !!o.isPaid,
        resultText: o.resultText ?? null,
        ai: parseOrderAi(o),
        createdAt: toIso(o.createdAt),
        updatedAt: toIso(o.updatedAt),
      };
    }),
    newTotal,
    hasMore,
  };
}
