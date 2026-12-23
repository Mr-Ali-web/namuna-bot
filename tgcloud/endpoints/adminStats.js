import { assertAdmin, getStats } from '../lib/admin.js';

export default async function (input, ctx) {
  assertAdmin(ctx);
  return getStats();
}
