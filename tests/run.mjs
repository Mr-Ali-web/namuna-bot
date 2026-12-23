import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const stubDir = path.join(root, 'tests', 'sdk-stub');
const mod = (rel) => pathToFileURL(path.join(root, rel)).href;

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'sdk') return { url: pathToFileURL(path.join(stubDir, 'sdk.js')).href, shortCircuit: true };
    if (specifier === 'sdk/db') return { url: pathToFileURL(path.join(stubDir, 'db.js')).href, shortCircuit: true };
    return nextResolve(specifier, context);
  },
});

const dbStub = await import(mod('tests/sdk-stub/db.js'));
const sdk = await import(mod('tests/sdk-stub/sdk.js'));
const schema = await import(mod('tgcloud/schema.js'));
const { ADMIN_ID, ADMIN_APP_URL } = await import(mod('tgcloud/lib/config.js'));
const { esc, startOfTashkentDay, fullName } = await import(mod('tgcloud/lib/format.js'));
const messageHandler = (await import(mod('tgcloud/handlers/message.js'))).default;
const callbackHandler = (await import(mod('tgcloud/handlers/callback_query.js'))).default;
const broadcastTask = (await import(mod('tgcloud/tasks/broadcast.js'))).default;
const analyzeOrderTask = (await import(mod('tgcloud/tasks/analyzeOrder.js'))).default;
const adminStats = (await import(mod('tgcloud/endpoints/adminStats.js'))).default;
const adminUsers = (await import(mod('tgcloud/endpoints/adminUsers.js'))).default;
const adminMessages = (await import(mod('tgcloud/endpoints/adminMessages.js'))).default;
const adminMessageUpdate = (await import(mod('tgcloud/endpoints/adminMessageUpdate.js'))).default;
const adminBroadcast = (await import(mod('tgcloud/endpoints/adminBroadcast.js'))).default;
const adminOrders = (await import(mod('tgcloud/endpoints/adminOrders.js'))).default;
const adminOrderUpdate = (await import(mod('tgcloud/endpoints/adminOrderUpdate.js'))).default;

const adminCtx = { initData: { user: { id: ADMIN_ID } } };
const userCtx = (id) => ({ initData: { user: { id } } });

function fresh(apiHandlers = {}) {
  dbStub.__init(Object.values(schema));
  sdk.__control.reset();
  Object.assign(sdk.__control.apiHandlers, apiHandlers);
}

function collector(overrides = {}) {
  const calls = [];
  sdk.__control.apiHandlers = {
    sendMessage: async (params) => { calls.push({ method: 'sendMessage', params }); return { message_id: calls.length }; },
    answerCallbackQuery: async (params) => { calls.push({ method: 'answerCallbackQuery', params }); return true; },
    ...overrides,
  };
  return calls;
}

const replies = (calls) => calls.filter((c) => c.method === 'sendMessage').map((c) => c.params);
const userOf = (id, extra = {}) => ({ id, is_bot: false, first_name: extra.first_name ?? `User${id}`, last_name: extra.last_name, username: extra.username });
const msgOf = (from, text, extra = {}) => ({ chat: { id: from.id, type: 'private' }, from, text, ...extra });
const admin = { id: ADMIN_ID, is_bot: false, first_name: 'Admin', username: 'admin' };

async function register(id, extra = {}) {
  const from = userOf(id, extra);
  await messageHandler(msgOf(from, '/start'));
  return from;
}

let passed = 0;
const failures = [];
async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`  ok  ${name}`);
  } catch (e) {
    failures.push({ name, error: e });
    console.log(`FAIL  ${name}`);
    console.log(`      ${String(e?.stack ?? e).split('\n').slice(0, 4).join('\n      ')}`);
  }
}

// ---- Bot handlers ----

await test('/start foydalanuvchini saqlaydi va salomlashadi', async () => {
  fresh();
  const calls = collector();
  const from = userOf(101, { first_name: 'Ali', last_name: 'Valiyev', username: 'ali' });
  await messageHandler(msgOf(from, '/start'));
  const sent = replies(calls);
  assert.equal(sent.length, 1);
  assert.match(sent[0].text, /Assalomu alaykum, <b>Ali<\/b>/);
  assert.equal(sent[0].parse_mode, 'HTML');
  assert.equal(sent[0].chat_id, 101);
  const buttons = sent[0].reply_markup.inline_keyboard.flat().map((b) => b.callback_data);
  assert.deepEqual(buttons, ['help', 'profile']);

  const rows = await dbStub.select().from(schema.users).all();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].tgId, 101);
  assert.equal(rows[0].firstName, 'Ali');
  assert.equal(rows[0].username, 'ali');
  assert.equal(rows[0].msgCount, 0);
  assert.ok(rows[0].joinedAt instanceof Date);

  await messageHandler(msgOf({ ...from, first_name: 'Alisher' }, '/start'));
  const again = await dbStub.select().from(schema.users).all();
  assert.equal(again.length, 1, 'qayta /start yangi qator qo\'shmasligi kerak');
  assert.equal(again[0].firstName, 'Alisher');
});

await test('/start@bot va /start payload ham ishlaydi', async () => {
  fresh();
  const calls = collector();
  await messageHandler(msgOf(userOf(102, { first_name: 'Bek' }), '/start@menyaratdim_bot promo'));
  assert.equal(replies(calls).length, 1);
  assert.match(replies(calls)[0].text, /Bek/);
});

await test('ism HTML belgilaridan tozalanadi (XSS yo\'q)', async () => {
  fresh();
  const calls = collector();
  await messageHandler(msgOf(userOf(103, { first_name: '<b>Nom</b>' }), '/start'));
  const text = replies(calls)[0].text;
  assert.ok(text.includes('&lt;b&gt;Nom&lt;/b&gt;'));
  assert.ok(!text.includes('<b>Nom</b>'));
});

await test('/help oddiy foydalanuvchiga admin buyruqlarini ko\'rsatmaydi', async () => {
  fresh();
  const calls = collector();
  await messageHandler(msgOf(userOf(104), '/help'));
  const text = replies(calls)[0].text;
  assert.match(text, /\/profil/);
  assert.ok(!text.includes('/xabar'));
});

await test('/help admin uchun admin buyruqlarini ko\'rsatadi', async () => {
  fresh();
  const calls = collector();
  await messageHandler(msgOf(admin, '/help'));
  const text = replies(calls)[0].text;
  assert.match(text, /\/xabar/);
  assert.match(text, /\/stat/);
  const buttons = replies(calls)[0].reply_markup.inline_keyboard.flat().map((b) => b.callback_data ?? 'web_app');
  assert.ok(buttons.includes('admin:stats'));
});

await test('/profil foydalanuvchi ma\'lumotlarini qaytaradi', async () => {
  fresh();
  const calls = collector();
  const from = await register(105, { first_name: 'Dilnoza', username: 'dilnoza' });
  calls.length = 0;
  await messageHandler(msgOf(from, '/profil'));
  const text = replies(calls)[0].text;
  assert.match(text, /Dilnoza/);
  assert.match(text, /@dilnoza/);
  assert.match(text, /<code>105<\/code>/);
});

await test('oddiy matn buyurtma sifatida saqlanadi va adminga yuboriladi', async () => {
  fresh();
  const calls = collector();
  const from = await register(106);
  calls.length = 0;
  await messageHandler(msgOf(from, 'Menga do\'kon uchun bot kerak'));
  const sent = replies(calls);
  assert.equal(sent.length, 2);
  const toUser = sent.find((s) => s.chat_id === 106);
  const toAdmin = sent.find((s) => s.chat_id === ADMIN_ID);
  assert.ok(toUser, 'foydalanuvchiga javob yuborilishi kerak');
  assert.ok(toAdmin, 'adminga xabar yuborilishi kerak');
  assert.match(toUser.text, /qabul qilindi/);
  assert.match(toUser.text, /#1/);
  assert.match(toAdmin.text, /Yangi buyurtma #1/);
  assert.ok(toAdmin.text.includes('do\'kon uchun bot kerak'));

  const rows = await dbStub.select().from(schema.messages).all();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].userId, 106);
  assert.equal(rows[0].text, 'Menga do\'kon uchun bot kerak');
  assert.equal(rows[0].isRead, false);
  const user = await dbStub.select().from(schema.users).where(eq(schema.users.tgId, 106)).get();
  assert.equal(user.msgCount, 1);

  const orders = await dbStub.select().from(schema.orders).all();
  assert.equal(orders.length, 1);
  assert.equal(orders[0].userId, 106);
  assert.equal(orders[0].status, 'new');
  assert.equal(orders[0].text, 'Menga do\'kon uchun bot kerak');
  assert.equal(orders[0].price, 0);
  assert.equal(orders[0].isPaid, false);
});

// kichik yordamchi — test ichida operator import qilmaslik uchun
function eq(col, value) {
  const params = [];
  return { __expr: true, text: `"${col.sqlName}" = ?`, params: [value] };
}

await test('matnsiz xabar (stiker/rasm) xabar sifatida saqlanmaydi', async () => {
  fresh();
  const calls = collector();
  const from = await register(107);
  calls.length = 0;
  await messageHandler(msgOf(from, undefined, { sticker: { file_id: 'x' } }));
  assert.equal(replies(calls).length, 1);
  assert.match(replies(calls)[0].text, /faqat matnli/);
  assert.equal(await dbStub.db.$count(schema.messages), 0);
});

await test('guruh xabarlari e\'tiborsiz qoldiriladi', async () => {
  fresh();
  const calls = collector();
  await messageHandler({ chat: { id: -100, type: 'group' }, from: userOf(108), text: '/start' });
  assert.equal(calls.length, 0);
  assert.equal(await dbStub.db.$count(schema.users), 0);
});

await test('admin bo\'lmagan foydalanuvchi admin buyruqlarini ishlata olmaydi', async () => {
  fresh();
  const calls = collector();
  const from = await register(109);
  calls.length = 0;
  for (const cmd of ['/stat', '/admin', '/xabar Hammaga salom']) {
    await messageHandler(msgOf(from, cmd));
  }
  assert.equal(replies(calls).length, 3);
  for (const r of replies(calls)) assert.match(r.text, /faqat admin uchun/);
  assert.equal(await dbStub.db.$count(schema.broadcasts), 0);
  assert.equal(sdk.__control.enqueued.length, 0);
});

await test('admin /stat statistikani ko\'rsatadi', async () => {
  fresh();
  const calls = collector();
  await register(110);
  await messageHandler(msgOf(userOf(111), 'savol'));
  calls.length = 0;
  await messageHandler(msgOf(admin, '/stat'));
  const text = replies(calls)[0].text;
  assert.match(text, /Foydalanuvchilar: <b>2<\/b>/);
  assert.match(text, /Xabarlar: <b>1<\/b> \(yangi: 1\)/);
  assert.match(text, /Bugun qo'shilgan: <b>2<\/b>/);
});

await test('admin foydalanuvchilar ro\'yxatiga va broadcastga kirmaydi', async () => {
  fresh();
  const calls = collector();
  await register(116);
  await messageHandler(msgOf(admin, '/start'));
  await messageHandler(msgOf(admin, '/profil'));
  assert.match(replies(calls).at(-1).text, /Admin/);
  const rows = await dbStub.select().from(schema.users).all();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].tgId, 116);
  const stats = await adminStats({}, adminCtx);
  assert.equal(stats.users.total, 1);
});

await test('admin /admin buyrug\'i panel haqida gapiradi', async () => {
  fresh();
  const calls = collector();
  await messageHandler(msgOf(admin, '/admin'));
  const sent = replies(calls)[0];
  assert.match(sent.text, /Admin panel/);
  const buttons = sent.reply_markup.inline_keyboard.flat();
  assert.deepEqual(buttons.filter((b) => b.callback_data).map((b) => b.callback_data), ['admin:stats']);
  const appButtons = buttons.filter((b) => b.web_app);
  if (ADMIN_APP_URL) {
    assert.equal(appButtons.length, 1);
    assert.equal(appButtons[0].web_app.url, ADMIN_APP_URL);
  } else {
    assert.equal(appButtons.length, 0);
  }
});

await test('admin /xabar bo\'sh matn va 4096+ belgini rad etadi', async () => {
  fresh();
  const calls = collector();
  await messageHandler(msgOf(admin, '/xabar'));
  assert.match(replies(calls)[0].text, /Foydalanish/);
  await messageHandler(msgOf(admin, `/xabar ${'a'.repeat(4097)}`));
  assert.match(replies(calls)[1].text, /4096 belgidan oshmasligi/);
  assert.equal(await dbStub.db.$count(schema.broadcasts), 0);
  assert.equal(sdk.__control.enqueued.length, 0);
});

await test('admin /xabar ommaviy xabar yaratadi va vazifa navbatga qo\'yadi', async () => {
  fresh();
  const calls = collector();
  await register(112);
  await register(113);
  calls.length = 0;
  await messageHandler(msgOf(admin, '/xabar Yangiliklar bor!'));
  assert.match(replies(calls)[0].text, /2 ta foydalanuvchiga/);
  const rows = await dbStub.select().from(schema.broadcasts).all();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].text, 'Yangiliklar bor!');
  assert.equal(rows[0].status, 'queued');
  assert.equal(rows[0].total, 2);
  assert.equal(rows[0].adminId, ADMIN_ID);
  assert.equal(sdk.__control.enqueued.length, 1);
  assert.deepEqual(sdk.__control.enqueued[0], { name: 'broadcast', input: { id: rows[0].id }, options: {} });
});

await test('noma\'lum buyruq va admin matni javob oladi', async () => {
  fresh();
  const calls = collector();
  await register(114);
  await messageHandler(msgOf(userOf(114), '/nimadir'));
  assert.match(replies(calls)[replies(calls).length - 1].text, /tanilmadi/);
  await messageHandler(msgOf(admin, 'shunchaki matn'));
  assert.match(replies(calls)[replies(calls).length - 1].text, /Admin buyruqlari/);
});

await test('inline tugmalar: help, profile, admin:stats', async () => {
  fresh();
  const calls = collector();
  const from = await register(115, { first_name: 'Ezoza', username: 'ezoza' });
  calls.length = 0;
  const q = (f, data) => ({ id: 1, from: f, data, message: { chat: { id: f.id, type: 'private' } } });

  await callbackHandler(q(from, 'help'));
  assert.equal(calls[0].method, 'answerCallbackQuery');
  assert.match(replies(calls)[0].text, /Buyruqlar/);

  await callbackHandler(q(from, 'profile'));
  assert.match(replies(calls)[1].text, /Ezoza/);

  const before = calls.length;
  await callbackHandler(q(from, 'admin:stats'));
  assert.equal(replies(calls).length, 2, 'oddiy foydalanuvchi statistika olmaydi');
  assert.match(calls[calls.length - 1].params.text, /faqat admin uchun/);
  assert.equal(calls.length, before + 1);

  await callbackHandler(q(admin, 'admin:stats'));
  assert.match(replies(calls).at(-1).text, /Statistika/);
});

// ---- Endpoints ----

await test('endpointlar admin bo\'lmagan chaqiruvni FORBIDDEN bilan rad etadi', async () => {
  fresh();
  const calls = [
    [adminStats, {}],
    [adminUsers, {}],
    [adminMessages, {}],
    [adminMessageUpdate, { id: 1, isRead: true }],
    [adminBroadcast, { text: 'x' }],
    [adminOrders, {}],
    [adminOrderUpdate, { id: 1, status: 'ready' }],
  ];
  for (const [fn, input] of calls) {
    for (const ctx of [userCtx(101), {}, { initData: {} }]) {
      await assert.rejects(
        () => fn(input, ctx),
        (e) => e instanceof sdk.EndpointError && e.parameters?.code === 'FORBIDDEN',
      );
    }
  }
});

await test('adminStats to\'g\'ri hisoblaydi', async () => {
  fresh();
  await register(201, { first_name: 'A' });
  await register(202, { first_name: 'B' });
  await register(203, { first_name: 'C' });
  await messageHandler(msgOf(userOf(201), 'birinchi xabar'));
  await messageHandler(msgOf(userOf(202), 'ikkinchi xabar'));
  await dbStub.db.update(schema.users).set({ isBlocked: true }).where(eq(schema.users.tgId, 203)).run();

  const stats = await adminStats({}, adminCtx);
  assert.equal(stats.users.total, 3);
  assert.equal(stats.users.today, 3);
  assert.equal(stats.users.active7d, 2, 'bloklagan foydalanuvchi faollar soniga kirmaydi');
  assert.equal(stats.users.blocked, 1);
  assert.equal(stats.messages.total, 2);
  assert.equal(stats.messages.unread, 2);
  assert.equal(stats.orders.total, 2);
  assert.equal(stats.orders.new, 2);
  assert.equal(stats.broadcast, null);
  assert.ok(!Number.isNaN(Date.parse(stats.generatedAt)));
});

await test('adminUsers: sahifalash, qidiruv va ID bo\'yicha qidiruv', async () => {
  fresh();
  collector();
  for (let i = 0; i < 35; i += 1) await register(3000 + i, { first_name: i === 7 ? 'Ali' : `User${i}`, username: i === 9 ? 'alisher_uz' : undefined });
  await register(1234567890, { first_name: 'Raqamli' });

  const page1 = await adminUsers({ limit: 30 }, adminCtx);
  assert.equal(page1.users.length, 30);
  assert.equal(page1.hasMore, true);
  assert.ok(page1.users[0].id > page1.users[1].id, 'eng yangi birinchi keladi');
  assert.ok(!Number.isNaN(Date.parse(page1.users[0].joinedAt)));

  const page2 = await adminUsers({ limit: 30, beforeId: page1.users.at(-1).id }, adminCtx);
  assert.equal(page2.users.length, 6);
  assert.equal(page2.hasMore, false);
  const all = [...page1.users, ...page2.users];
  assert.equal(new Set(all.map((u) => u.id)).size, 36, 'sahifalar takrorlanmaydi');

  const byName = await adminUsers({ search: 'ali' }, adminCtx);
  assert.deepEqual(new Set(byName.users.map((u) => u.tgId)), new Set([3007, 3009]));

  const byUsername = await adminUsers({ search: 'ALISHER' }, adminCtx);
  assert.equal(byUsername.users.length, 1);
  assert.equal(byUsername.users[0].tgId, 3009);

  const byIdPart = await adminUsers({ search: '45678' }, adminCtx);
  assert.equal(byIdPart.users.length, 1);
  assert.equal(byIdPart.users[0].tgId, 1234567890);

  const byIdFull = await adminUsers({ search: '1234567890' }, adminCtx);
  assert.equal(byIdFull.users.length, 1);

  const wildcard = await adminUsers({ search: '%_%' }, adminCtx);
  assert.equal(wildcard.users.length, 30, '%, _ belgilari tozalanib, oddiy qidiruvga aylanadi');

  const none = await adminUsers({ search: 'zzzz-yo\'q' }, adminCtx);
  assert.equal(none.users.length, 0);
  assert.equal(none.hasMore, false);

  const clamp = await adminUsers({ limit: 1000 }, adminCtx);
  assert.equal(clamp.users.length, 36);
});

await test('adminMessages: ro\'yxat, filtr, userId va yuboruvchi ma\'lumotlari', async () => {
  fresh();
  collector();
  await register(401, { first_name: 'Firuz', username: 'firuz' });
  await register(402, { first_name: 'Gulnora' });
  for (let i = 0; i < 32; i += 1) await messageHandler(msgOf(userOf(401, { first_name: 'Firuz', username: 'firuz' }), `xabar ${i}`));
  await messageHandler(msgOf(userOf(402, { first_name: 'Gulnora' }), 'salom admin'));

  const page1 = await adminMessages({}, adminCtx);
  assert.equal(page1.messages.length, 30);
  assert.equal(page1.hasMore, true);
  assert.equal(page1.unreadTotal, 33);
  assert.equal(page1.messages[0].text, 'salom admin');
  assert.equal(page1.messages[0].firstName, 'Gulnora');
  assert.equal(page1.messages[0].tgId, 402);
  assert.equal(page1.messages[1].username, 'firuz');
  assert.ok(!Number.isNaN(Date.parse(page1.messages[0].createdAt)));

  const page2 = await adminMessages({ beforeId: page1.messages.at(-1).id }, adminCtx);
  assert.equal(page2.messages.length, 3);
  assert.equal(page2.hasMore, false);

  const last = page2.messages.at(-1);
  const upd = await adminMessageUpdate({ id: last.id, isRead: true }, adminCtx);
  assert.equal(upd.ok, true);
  assert.equal(upd.unreadTotal, 32);

  const onlyUnread = await adminMessages({ onlyUnread: true, limit: 50 }, adminCtx);
  assert.equal(onlyUnread.messages.length, 32);
  assert.ok(!onlyUnread.messages.some((m) => m.id === last.id));

  await assert.rejects(
    () => adminMessageUpdate({ id: 999999, isRead: true }, adminCtx),
    (e) => e instanceof sdk.EndpointError && e.parameters?.code === 'NOT_FOUND',
  );
  await assert.rejects(
    () => adminMessageUpdate({ id: 'abc' }, adminCtx),
    (e) => e instanceof sdk.EndpointError && e.parameters?.code === 'BAD_ID',
  );
});

await test('adminOrders: ro\'yxat, filtr, sahifalash va yangi buyurtmalar soni', async () => {
  fresh();
  collector();
  const a = await register(501, { first_name: 'Ali', username: 'ali' });
  const b = await register(502, { first_name: 'Bek' });
  await messageHandler(msgOf(a, 'sayt kerak'));
  await messageHandler(msgOf(b, 'bot kerak'));
  await messageHandler(msgOf(a, 'yana bitta bot'));

  const all = await adminOrders({}, adminCtx);
  assert.equal(all.orders.length, 3);
  assert.equal(all.hasMore, false);
  assert.equal(all.newTotal, 3);
  assert.equal(all.orders[0].text, 'yana bitta bot');
  assert.equal(all.orders[0].username, 'ali');
  assert.equal(all.orders[0].firstName, 'Ali');
  assert.ok(!Number.isNaN(Date.parse(all.orders[0].createdAt)));

  const updated = await adminOrderUpdate({ id: all.orders[0].id, status: 'in_review' }, adminCtx);
  assert.equal(updated.order.status, 'in_review');
  const afterUpdate = await adminOrders({}, adminCtx);
  assert.equal(afterUpdate.newTotal, 2);

  const onlyNew = await adminOrders({ status: 'new' }, adminCtx);
  assert.equal(onlyNew.orders.length, 2);
  assert.ok(onlyNew.orders.every((o) => o.status === 'new'));

  const page1 = await adminOrders({ limit: 2 }, adminCtx);
  assert.equal(page1.orders.length, 2);
  assert.equal(page1.hasMore, true);
  const page2 = await adminOrders({ limit: 2, beforeId: page1.orders[1].id }, adminCtx);
  assert.equal(page2.orders.length, 1);
  assert.equal(page2.hasMore, false);
  assert.equal(new Set([...page1.orders, ...page2.orders].map((o) => o.id)).size, 3);
});

await test('adminOrderUpdate: narx, to\'lov, natija va foydalanuvchiga xabar', async () => {
  fresh();
  const calls = collector();
  const from = await register(511, { first_name: 'Dilnoza' });
  await messageHandler(msgOf(from, 'menga onlayn do\'kon kerak'));
  const [order] = (await adminOrders({}, adminCtx)).orders;
  calls.length = 0;

  await assert.rejects(() => adminOrderUpdate({ id: 9999, status: 'ready' }, adminCtx), (e) => e instanceof sdk.EndpointError && e.parameters?.code === 'NOT_FOUND');
  await assert.rejects(() => adminOrderUpdate({ id: 'abc' }, adminCtx), (e) => e instanceof sdk.EndpointError && e.parameters?.code === 'INVALID_ID');
  await assert.rejects(() => adminOrderUpdate({ id: order.id, status: 'boshqa' }, adminCtx), (e) => e instanceof sdk.EndpointError && e.parameters?.code === 'INVALID_STATUS');
  await assert.rejects(() => adminOrderUpdate({ id: order.id, price: -1 }, adminCtx), (e) => e instanceof sdk.EndpointError && e.parameters?.code === 'INVALID_PRICE');
  await assert.rejects(() => adminOrderUpdate({ id: order.id, price: 10.5 }, adminCtx), (e) => e instanceof sdk.EndpointError && e.parameters?.code === 'INVALID_PRICE');
  await assert.rejects(() => adminOrderUpdate({ id: order.id, resultText: 'x'.repeat(2001) }, adminCtx), (e) => e instanceof sdk.EndpointError && e.parameters?.code === 'RESULT_TOO_LONG');
  assert.equal(calls.length, 0, 'noto\'g\'ri kiritishlarda xabar ketmaydi');

  const ready = await adminOrderUpdate({ id: order.id, status: 'ready', price: 250000, resultText: 'Tayyor: t.me/demo_bot' }, adminCtx);
  assert.equal(ready.notified, true);
  assert.equal(ready.order.status, 'ready');
  assert.equal(ready.order.price, 250000);
  assert.equal(ready.order.resultText, 'Tayyor: t.me/demo_bot');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].params.chat_id, 511);
  assert.match(calls[0].params.text, /250 000 so'm/);
  assert.match(calls[0].params.text, /t\.me\/demo_bot/);

  const same = await adminOrderUpdate({ id: order.id, status: 'ready', isPaid: true }, adminCtx);
  assert.equal(same.notified, false, 'holat o\'zgarmasa foydalanuvchiga xabar ketmaydi');
  assert.equal(same.order.isPaid, true);
  assert.equal(calls.length, 1);

  const published = await adminOrderUpdate({ id: order.id, status: 'published' }, adminCtx);
  assert.equal(published.notified, true);
  assert.equal(calls.length, 2);
  assert.match(calls[1].params.text, /ishga tushdi/);

  const rejected = await adminOrderUpdate({ id: order.id, status: 'rejected', resultText: 'Narx kelishilmadi' }, adminCtx);
  assert.equal(rejected.notified, true);
  assert.match(calls[2].params.text, /rad etildi/);
  assert.match(calls[2].params.text, /Narx kelishilmadi/);
});

await test('yangi buyurtma AI tahliliga yuboriladi va natija saqlanadi', async () => {
  fresh();
  const calls = collector();
  const from = await register(601, { first_name: 'Sardor' });
  await messageHandler(msgOf(from, 'Menga do\'kon uchun bot kerak'));
  assert.deepEqual(sdk.__control.enqueued, [{ name: 'analyzeOrder', input: { id: 1 }, options: {} }]);
  const callsBeforeAnalysis = calls.length;

  const prevKey = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = 'test-key';
  let seenUrl;
  let seenBody;
  sdk.__control.fetchHandler = async (url, init) => {
    seenUrl = url;
    seenBody = JSON.parse(init.body);
    return {
      ok: true,
      status: 200,
      json: async () => ({
        model: 'gpt-4o-mini-2024-07-18',
        choices: [{ message: { content: JSON.stringify({
          kind: 'bot',
          title: 'Do\'kon boti',
          summary: 'Katalog va savatcha',
          features: ['Katalog', 'Savat'],
          estimateSom: 450000,
          plan: '1) Katalog 2) Savat',
          reply: 'Tushundim.',
        }) } }],
      }),
    };
  };
  try {
    await analyzeOrderTask({ id: 1 });
    assert.equal(seenUrl, 'https://api.openai.com/v1/chat/completions');
    assert.equal(seenBody.model, 'gpt-4o-mini');
    assert.equal(seenBody.response_format.type, 'json_object');
    assert.ok(seenBody.messages[1].content.includes('do\'kon uchun bot kerak'));
  } finally {
    if (prevKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = prevKey;
    sdk.__control.fetchHandler = null;
  }

  const [o] = (await adminOrders({}, adminCtx)).orders;
  assert.equal(o.ai.status, 'done');
  assert.equal(o.ai.model, 'gpt-4o-mini-2024-07-18');
  assert.equal(o.ai.estimateSom, 450000);
  assert.equal(o.ai.analysis.kind, 'bot');
  assert.equal(o.ai.analysis.title, 'Do\'kon boti');
  assert.deepEqual(o.ai.analysis.features, ['Katalog', 'Savat']);
  assert.equal(calls.length, callsBeforeAnalysis, 'tahlil foydalanuvchiga xabar yubormaydi');
});

await test('analyzeOrder: kalitsiz, HTTP xato va takroriy ishlash holatlari', async () => {
  fresh();
  collector();
  const from = await register(611);
  await messageHandler(msgOf(from, 'bot kerak'));
  const prevKey = process.env.OPENAI_API_KEY;
  let fetchCalls = 0;
  sdk.__control.fetchHandler = async () => { fetchCalls++; throw new Error('network down'); };
  try {
    delete process.env.OPENAI_API_KEY;
    await analyzeOrderTask({ id: 1 });
    let [o] = (await adminOrders({}, adminCtx)).orders;
    assert.equal(o.ai.status, 'failed');
    assert.match(o.ai.error, /OPENAI_API_KEY/);
    assert.equal(fetchCalls, 0);

    process.env.OPENAI_API_KEY = 'test-key';
    await analyzeOrderTask({ id: 1 });
    [o] = (await adminOrders({}, adminCtx)).orders;
    assert.equal(o.ai.status, 'failed');
    assert.match(o.ai.error, /network down/);
    assert.equal(fetchCalls, 1);

    sdk.__control.fetchHandler = async () => ({
      ok: false, status: 429, json: async () => ({ error: { message: 'Rate limit reached' } }),
    });
    await analyzeOrderTask({ id: 1 });
    [o] = (await adminOrders({}, adminCtx)).orders;
    assert.match(o.ai.error, /OpenAI 429: Rate limit reached/);

    let okCalls = 0;
    sdk.__control.fetchHandler = async () => {
      okCalls++;
      return {
        ok: true,
        status: 200,
        json: async () => ({ choices: [{ message: { content: '{"kind":"sayt","title":"X","summary":"Y","features":[],"estimateSom":200000,"plan":"p","reply":"r"}' } }] }),
      };
    };
    await analyzeOrderTask({ id: 1 });
    [o] = (await adminOrders({}, adminCtx)).orders;
    assert.equal(o.ai.status, 'done');
    assert.equal(o.ai.estimateSom, 200000);

    await analyzeOrderTask({ id: 1 });
    assert.equal(okCalls, 1, 'tayyor tahlil qayta yuborilmaydi');
  } finally {
    if (prevKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = prevKey;
    sdk.__control.fetchHandler = null;
  }
});

await test('adminBroadcast: bo\'sh/uzun matn rad etiladi, navbat xatosi statusni failed qiladi', async () => {
  fresh();
  collector();
  await register(501);

  await assert.rejects(
    () => adminBroadcast({ text: '   ' }, adminCtx),
    (e) => e instanceof sdk.EndpointError && e.parameters?.code === 'EMPTY_TEXT',
  );
  await assert.rejects(
    () => adminBroadcast({ text: 'x'.repeat(4097) }, adminCtx),
    (e) => e instanceof sdk.EndpointError && e.parameters?.code === 'TEXT_TOO_LONG',
  );
  await assert.rejects(
    () => adminBroadcast({}, adminCtx),
    (e) => e instanceof sdk.EndpointError && e.parameters?.code === 'EMPTY_TEXT',
  );
  assert.equal(await dbStub.db.$count(schema.broadcasts), 0);

  sdk.__control.enqueueError = new sdk.TaskError('TASK_NOT_FOUND', 'task topilmadi');
  await assert.rejects(
    () => adminBroadcast({ text: 'Salom' }, adminCtx),
    (e) => e instanceof sdk.EndpointError && e.parameters?.code === 'ENQUEUE_FAILED',
  );
  const rows = await dbStub.select().from(schema.broadcasts).all();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].status, 'failed');

  const ok = await adminBroadcast({ text: 'x'.repeat(4096) }, adminCtx);
  assert.equal(ok.total, 1);
  assert.ok(Number.isInteger(ok.id));
});

// ---- Broadcast task ----

await test('broadcast vazifasi 25 talik partiyalarda yuboradi va yakunlaydi', async () => {
  fresh();
  const sent = [];
  collector({
    sendMessage: async (params) => {
      if (params.text === 'Barchaga xabar') sent.push(params);
      return { message_id: 1 };
    },
  });
  for (let i = 0; i < 30; i += 1) await register(600 + i);
  await dbStub.db.insert(schema.users).values({
    tgId: 999, firstName: 'Bloklangan', isBlocked: true, joinedAt: new Date(), lastSeenAt: new Date(),
  }).run();

  const { id, total } = await adminBroadcast({ text: 'Barchaga xabar' }, adminCtx);
  assert.equal(total, 30);
  const firstRun = sdk.__control.enqueued.shift();
  assert.equal(firstRun.name, 'broadcast');

  await broadcastTask(firstRun.input, { task: { name: 'broadcast' } });
  assert.equal(sent.length, 25);
  assert.ok(sent.every((p) => p.text === 'Barchaga xabar'));
  assert.equal(sent[0].chat_id, 600);
  let job = await dbStub.select().from(schema.broadcasts).where(eq(schema.broadcasts.id, id)).get();
  assert.equal(job.sent, 25);
  assert.equal(job.status, 'sending');
  assert.equal(sdk.__control.enqueued.length, 1);

  const secondRun = sdk.__control.enqueued.shift();
  assert.equal(secondRun.name, 'broadcast');
  assert.equal(secondRun.options.delay, 1);
  await broadcastTask(secondRun.input, { task: { name: 'broadcast' } });
  assert.equal(sent.length, 30);
  assert.equal(sent[29].chat_id, 629);
  job = await dbStub.select().from(schema.broadcasts).where(eq(schema.broadcasts.id, id)).get();
  assert.equal(job.status, 'done');
  assert.equal(job.sent, 30);
  assert.equal(job.failed, 0);
  assert.ok(job.finishedAt instanceof Date);
  assert.equal(sdk.__control.enqueued.length, 0);

  await broadcastTask({ id }, { task: { name: 'broadcast' } });
  assert.equal(sent.length, 30, 'yakunlangan vazifa qayta yubormaydi');
});

await test('broadcast 429 da to\'xtab, retry_after orqali davom etadi', async () => {
  fresh();
  const sent = [];
  let limited = true;
  collector({
    sendMessage: async (params) => {
      if (params.text === 'Retry test') {
        if (params.chat_id === 702 && limited) {
          limited = false;
          throw new sdk.BotApiError(429, 'Too Many Requests: retry after 7', { retry_after: 7 });
        }
        sent.push(params);
      }
      return { message_id: 1 };
    },
  });
  for (const id of [701, 702, 703, 704, 705]) await register(id);
  const { id } = await adminBroadcast({ text: 'Retry test' }, adminCtx);
  const run1 = sdk.__control.enqueued.shift();
  await broadcastTask(run1.input, { task: { name: 'broadcast' } });

  assert.deepEqual(sent.map((p) => p.chat_id), [701]);
  const retry = sdk.__control.enqueued.shift();
  assert.equal(retry.name, 'broadcast');
  assert.equal(retry.options.delay, 8);
  assert.equal(retry.input.id, id);
  const u702 = await dbStub.select().from(schema.users).where(eq(schema.users.tgId, 702)).get();
  assert.equal(retry.input.cursor, u702.id - 1);
  let job = await dbStub.select().from(schema.broadcasts).where(eq(schema.broadcasts.id, id)).get();
  assert.equal(job.sent, 1);

  await broadcastTask(retry.input, { task: { name: 'broadcast' } });
  assert.deepEqual(sent.map((p) => p.chat_id), [701, 702, 703, 704, 705]);
  job = await dbStub.select().from(schema.broadcasts).where(eq(schema.broadcasts.id, id)).get();
  assert.equal(job.status, 'done');
  assert.equal(job.sent, 5);
});

await test('broadcast 403 ni bloklangan deb belgilaydi, 500 ni xato deb sanaydi', async () => {
  fresh();
  const sent = [];
  collector({
    sendMessage: async (params) => {
      if (params.text === 'Xatolar testi') {
        if (params.chat_id === 802) throw new sdk.BotApiError(403, 'Forbidden: bot was blocked by the user');
        if (params.chat_id === 803) throw new sdk.BotApiError(500, 'Internal Server Error');
        sent.push(params);
      }
      return { message_id: 1 };
    },
  });
  for (const id of [801, 802, 803, 804]) await register(id);
  const { id } = await adminBroadcast({ text: 'Xatolar testi' }, adminCtx);
  await broadcastTask(sdk.__control.enqueued.shift().input, { task: { name: 'broadcast' } });

  assert.deepEqual(sent.map((p) => p.chat_id), [801, 804]);
  const job = await dbStub.select().from(schema.broadcasts).where(eq(schema.broadcasts.id, id)).get();
  assert.equal(job.status, 'done');
  assert.equal(job.sent, 2);
  assert.equal(job.failed, 1);
  const u802 = await dbStub.select().from(schema.users).where(eq(schema.users.tgId, 802)).get();
  assert.equal(u802.isBlocked, true);
  const u803 = await dbStub.select().from(schema.users).where(eq(schema.users.tgId, 803)).get();
  assert.equal(u803.isBlocked, false);
});

// ---- Yordamchi funksiyalar ----

await test('format: esc, fullName, Toshkent kuni boshi', async () => {
  assert.equal(esc('<a href="x">&'), '&lt;a href="x"&gt;&amp;');
  assert.equal(fullName('Ali', 'Valiyev'), 'Ali Valiyev');
  assert.equal(fullName('', ''), 'Ismsiz');
  assert.equal(startOfTashkentDay(Date.parse('2026-12-23T20:30:00Z')).toISOString(), '2026-12-23T19:00:00.000Z');
  assert.equal(startOfTashkentDay(Date.parse('2026-12-23T18:59:59Z')).toISOString(), '2026-12-22T19:00:00.000Z');
  assert.equal(startOfTashkentDay(Date.parse('2026-12-23T19:00:00Z')).toISOString(), '2026-12-23T19:00:00.000Z');
});

const initDataMod = await import(mod('server/init-data.js'));
await test('initData: imzo tekshiruvi va TMA sarlavhasi', async () => {
  const crypto = await import('node:crypto');
  const token = '123456:TEST-TOKEN';
  const params = {
    auth_date: '1766500000',
    query_id: 'AAA',
    user: JSON.stringify({ id: ADMIN_ID, first_name: 'Ali' }),
  };
  const dcs = Object.keys(params).sort().map((k) => `${k}=${params[k]}`).join('\n');
  const secret = crypto.createHmac('sha256', 'WebAppData').update(token).digest();
  const hash = crypto.createHmac('sha256', secret).update(dcs).digest('hex');
  const raw = new URLSearchParams({ ...params, hash }).toString();
  const verified = initDataMod.verifyInitData(raw, token);
  assert.equal(verified.user.id, ADMIN_ID);
  assert.equal(verified.user.first_name, 'Ali');
  assert.equal(initDataMod.verifyInitData(raw, '999:OTHER'), null);
  assert.equal(initDataMod.verifyInitData(raw.replace('Ali', 'Vali'), token), null);
  assert.equal(initDataMod.verifyInitData('user=%7B%7D', token), null);
  const b64 = Buffer.from(raw).toString('base64');
  assert.equal(initDataMod.extractInitData({ authorization: `TMA ${b64}` }), raw);
  assert.equal(initDataMod.extractInitData({ 'x-telegram-init-data': raw }), raw);
  assert.equal(initDataMod.extractInitData({}), null);
});

await test('sdk/db wrapper default eksportni saqlaydi', async () => {
  const wrapper = await import(mod('server/sdk-package/db.js'));
  assert.equal(typeof wrapper.default, 'object');
  assert.equal(wrapper.default, wrapper.db);
  assert.equal(typeof wrapper.default.select, 'function');
  assert.equal(typeof wrapper.sql, 'function');
});

await test('hujjatdagi import db, { sql } from sdk/db ishlaydi', async () => {
  const { execFileSync } = await import('node:child_process');
  const out = execFileSync(
    process.execPath,
    ['--input-type=module', '-e', "import db, { sql, table, eq } from 'sdk/db'; console.log(typeof db.select, typeof sql, typeof table, typeof eq)"],
    { cwd: root, encoding: 'utf8' },
  );
  assert.equal(out.trim(), 'function function function function');
});

console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) process.exitCode = 1;
