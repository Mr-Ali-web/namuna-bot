import { db } from 'sdk';
import { eq } from 'sdk/db';
import { orders } from '../schema.js';
import { aiConfigured, analyzeOrderText } from '../lib/ai.js';

export default async function (input) {
  const id = Number(input?.id);
  if (!Number.isInteger(id) || id <= 0) return;

  const order = await db.select().from(orders).where(eq(orders.id, id)).get();
  if (!order || order.aiStatus === 'done') return;

  const now = new Date();
  if (!aiConfigured()) {
    await db.update(orders)
      .set({ aiStatus: 'failed', aiError: 'OPENAI_API_KEY sozlanmagan', aiAt: now, updatedAt: now })
      .where(eq(orders.id, id))
      .run();
    return;
  }

  await db.update(orders)
    .set({ aiStatus: 'working', aiError: null, updatedAt: now })
    .where(eq(orders.id, id))
    .run();

  try {
    const { analysis, model } = await analyzeOrderText(order.text);
    const done = new Date();
    await db.update(orders)
      .set({
        aiStatus: 'done',
        aiAnalysis: JSON.stringify(analysis),
        aiEstimate: analysis.estimateSom,
        aiModel: model,
        aiError: null,
        aiAt: done,
        updatedAt: done,
      })
      .where(eq(orders.id, id))
      .run();
  } catch (e) {
    const failed = new Date();
    console.error('order analysis failed', id, e?.status ?? '', e?.message ?? e);
    await db.update(orders)
      .set({
        aiStatus: 'failed',
        aiError: String(e?.message ?? e).slice(0, 300),
        aiAt: failed,
        updatedAt: failed,
      })
      .where(eq(orders.id, id))
      .run();
  }
}
