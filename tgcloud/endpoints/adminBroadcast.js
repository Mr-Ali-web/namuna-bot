import { assertAdmin } from '../lib/admin.js';
import { startBroadcast } from '../lib/broadcast.js';

export default async function (input, ctx) {
  const adminId = assertAdmin(ctx);
  return startBroadcast(adminId, input?.text);
}
