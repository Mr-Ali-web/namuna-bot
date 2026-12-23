import { db } from 'sdk';
import { and, desc, like, lt, or, sql } from 'sdk/db';
import { assertAdmin } from '../lib/admin.js';
import { toIso } from '../lib/format.js';
import { users } from '../schema.js';

const DEFAULT_LIMIT = 30;
const MAX_LIMIT = 50;

export default async function (input, ctx) {
  assertAdmin(ctx);

  const limit = Math.min(Math.max(Number(input?.limit) || DEFAULT_LIMIT, 1), MAX_LIMIT);
  const beforeId = Number(input?.beforeId) || 0;
  const search = String(input?.search ?? '').trim().replace(/[%_]/g, '').slice(0, 64);
  const numericSearch = /^\d{2,15}$/.test(search);

  const filters = [];
  if (beforeId > 0) filters.push(lt(users.id, beforeId));
  if (search) {
    const pattern = `%${search}%`;
    const matches = [
      like(users.firstName, pattern),
      like(users.lastName, pattern),
      like(users.username, pattern),
    ];
    if (numericSearch) matches.push(like(sql`CAST(${users.tgId} AS TEXT)`, pattern));
    filters.push(or(...matches));
  }

  const query = db.select({
    id: users.id,
    tgId: users.tgId,
    firstName: users.firstName,
    lastName: users.lastName,
    username: users.username,
    msgCount: users.msgCount,
    isBlocked: users.isBlocked,
    joinedAt: users.joinedAt,
    lastSeenAt: users.lastSeenAt,
  }).from(users);

  if (filters.length === 1) query.where(filters[0]);
  else if (filters.length > 1) query.where(and(...filters));

  const rows = await query.orderBy(desc(users.id)).limit(limit + 1).all();
  const hasMore = rows.length > limit;
  const page = rows.slice(0, limit);

  return {
    users: page.map((u) => ({
      id: u.id,
      tgId: u.tgId,
      firstName: u.firstName,
      lastName: u.lastName,
      username: u.username,
      msgCount: u.msgCount ?? 0,
      isBlocked: !!u.isBlocked,
      joinedAt: toIso(u.joinedAt),
      lastSeenAt: toIso(u.lastSeenAt),
    })),
    hasMore,
  };
}
