import { db, tasks, EndpointError } from 'sdk';
import { eq } from 'sdk/db';
import { users, broadcasts } from '../schema.js';

export const MAX_BROADCAST_LENGTH = 4096;
export const BROADCAST_TASK = 'broadcast';

export async function startBroadcast(adminId, rawText) {
  const text = String(rawText ?? '').trim();
  if (!text) {
    throw new EndpointError("Xabar matni bo'sh bo'lmasligi kerak.", { code: 'EMPTY_TEXT' });
  }
  if (text.length > MAX_BROADCAST_LENGTH) {
    throw new EndpointError(`Xabar ${MAX_BROADCAST_LENGTH} belgidan oshmasligi kerak.`, { code: 'TEXT_TOO_LONG' });
  }

  const total = await db.$count(users, eq(users.isBlocked, false));
  const [row] = await db.insert(broadcasts).values({
    adminId,
    text,
    status: 'queued',
    total,
    sent: 0,
    failed: 0,
    createdAt: new Date(),
  }).returning({ id: broadcasts.id });

  try {
    await tasks.enqueue(BROADCAST_TASK, { id: row.id });
  } catch (e) {
    await db.update(broadcasts).set({ status: 'failed' }).where(eq(broadcasts.id, row.id)).run();
    console.error('broadcast enqueue failed', e?.type, e?.description);
    throw new EndpointError("Xabar navbatga qo'yilmadi. Keyinroq qayta urinib ko'ring.", { code: 'ENQUEUE_FAILED' });
  }

  return { id: row.id, total };
}
