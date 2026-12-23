import { db, EndpointError } from 'sdk';
import { eq } from 'sdk/db';
import { assertAdmin } from '../lib/admin.js';
import {
  ORDER_STATUSES,
  MAX_PRICE,
  MAX_RESULT_TEXT,
  notifyOrderStatus,
  parseOrderAi,
} from '../lib/orders.js';
import { toIso } from '../lib/format.js';
import { orders } from '../schema.js';

function publicOrder(o) {
  return {
    id: o.id,
    tgId: o.userId,
    text: o.text,
    status: o.status,
    price: o.price ?? 0,
    isPaid: !!o.isPaid,
    resultText: o.resultText ?? null,
    ai: parseOrderAi(o),
    createdAt: toIso(o.createdAt),
    updatedAt: toIso(o.updatedAt),
  };
}

export default async function (input, ctx) {
  assertAdmin(ctx);

  const id = Number(input?.id);
  if (!Number.isInteger(id) || id <= 0) {
    throw new EndpointError("Buyurtma raqami noto'g'ri.", { code: 'INVALID_ID' });
  }
  const current = await db.select().from(orders).where(eq(orders.id, id)).get();
  if (!current) {
    throw new EndpointError('Buyurtma topilmadi.', { code: 'NOT_FOUND' });
  }

  const patch = {};
  if (input?.status !== undefined) {
    if (!ORDER_STATUSES.includes(input.status)) {
      throw new EndpointError("Buyurtma holati noto'g'ri.", { code: 'INVALID_STATUS' });
    }
    patch.status = input.status;
  }
  if (input?.price !== undefined) {
    const price = Number(input.price);
    if (!Number.isInteger(price) || price < 0 || price > MAX_PRICE) {
      throw new EndpointError("Narx noto'g'ri (0 dan " + MAX_PRICE + " gacha butun son).", { code: 'INVALID_PRICE' });
    }
    patch.price = price;
  }
  if (input?.isPaid !== undefined) {
    patch.isPaid = !!input.isPaid;
  }
  if (input?.resultText !== undefined) {
    const raw = input.resultText == null ? '' : String(input.resultText).trim();
    if (raw.length > MAX_RESULT_TEXT) {
      throw new EndpointError(`Natija matni ${MAX_RESULT_TEXT} belgidan oshmasligi kerak.`, { code: 'RESULT_TOO_LONG' });
    }
    patch.resultText = raw || null;
  }

  if (!Object.keys(patch).length) {
    return { order: publicOrder(current), notified: false };
  }

  const updated = await db.update(orders)
    .set({ ...patch, updatedAt: new Date() })
    .where(eq(orders.id, id))
    .returning()
    .get();

  const statusChanged = patch.status !== undefined && patch.status !== current.status;
  const notified = statusChanged ? await notifyOrderStatus(updated) : false;

  return { order: publicOrder(updated), notified };
}
