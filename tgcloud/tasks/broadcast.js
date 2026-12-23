import { api, db, tasks, BotApiError } from 'sdk';
import { and, asc, eq, gt } from 'sdk/db';
import { users, broadcasts } from '../schema.js';
import { BROADCAST_TASK } from '../lib/broadcast.js';

const BATCH_SIZE = 25;
const MAX_RETRY_DELAY = 3600;

export default async function (input, ctx) {
  const id = Number(input?.id);
  if (!Number.isInteger(id)) return;

  const cursor = Number(input?.cursor) || 0;
  const job = await db.select().from(broadcasts).where(eq(broadcasts.id, id)).get();
  if (!job || job.status === 'done' || job.status === 'failed') return;

  if (job.status === 'queued') {
    await db.update(broadcasts).set({ status: 'sending' }).where(eq(broadcasts.id, id)).run();
  }

  const batch = await db.select({ id: users.id, tgId: users.tgId }).from(users)
    .where(and(gt(users.id, cursor), eq(users.isBlocked, false)))
    .orderBy(asc(users.id))
    .limit(BATCH_SIZE)
    .all();

  let sent = 0;
  let failed = 0;

  for (const user of batch) {
    try {
      await api.sendMessage({ chat_id: user.tgId, text: job.text });
      sent += 1;
    } catch (e) {
      if (e instanceof BotApiError && e.code === 429) {
        await db.update(broadcasts)
          .set({ sent: (job.sent ?? 0) + sent, failed: (job.failed ?? 0) + failed })
          .where(eq(broadcasts.id, id))
          .run();
        const wait = Number(e.parameters?.retry_after ?? 5);
        const delay = Math.min(Math.max(wait, 1) + 1, MAX_RETRY_DELAY);
        await tasks.enqueue(ctx?.task?.name ?? BROADCAST_TASK, { id, cursor: user.id - 1 }, { delay });
        return;
      }
      if (e instanceof BotApiError && e.code === 403) {
        await db.update(users).set({ isBlocked: true }).where(eq(users.id, user.id)).run();
      } else {
        failed += 1;
        console.error('broadcast delivery failed', user.tgId, e?.description ?? e?.code ?? e?.message);
      }
    }
  }

  await db.update(broadcasts)
    .set({ sent: (job.sent ?? 0) + sent, failed: (job.failed ?? 0) + failed })
    .where(eq(broadcasts.id, id))
    .run();

  if (batch.length === BATCH_SIZE) {
    const lastId = batch[batch.length - 1].id;
    const next = await db.select({ id: users.id }).from(users)
      .where(and(gt(users.id, lastId), eq(users.isBlocked, false)))
      .limit(1)
      .get();
    if (next) {
      await tasks.enqueue(ctx?.task?.name ?? BROADCAST_TASK, { id, cursor: lastId }, { delay: 1 });
      return;
    }
  }

  await db.update(broadcasts)
    .set({ status: 'done', finishedAt: new Date() })
    .where(eq(broadcasts.id, id))
    .run();
}
