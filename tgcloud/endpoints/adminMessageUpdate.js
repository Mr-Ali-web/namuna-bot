import { db, EndpointError } from 'sdk';
import { eq } from 'sdk/db';
import { assertAdmin } from '../lib/admin.js';
import { messages } from '../schema.js';

export default async function (input, ctx) {
  assertAdmin(ctx);

  const id = Number(input?.id);
  if (!Number.isInteger(id) || id <= 0) {
    throw new EndpointError("Xabar ID si noto'g'ri.", { code: 'BAD_ID' });
  }
  const isRead = input?.isRead !== false;

  const result = await db.update(messages).set({ isRead }).where(eq(messages.id, id)).run();
  if (!result?.rowsAffected) {
    throw new EndpointError('Xabar topilmadi.', { code: 'NOT_FOUND' });
  }

  return { ok: true, id, isRead, unreadTotal: await db.$count(messages, eq(messages.isRead, false)) };
}
