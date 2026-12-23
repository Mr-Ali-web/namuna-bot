// Faqat dizaynni tekshirish uchun lokal server: web/ sahifasini beradi va
// admin endpointlarni namunaviy ma'lumot bilan taqlid qiladi.
// Ishga tushirish: node tests/preview-server.mjs [port]
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const webDir = path.join(root, 'web');
const port = Number(process.argv[2] || process.env.PORT || 4173);
const host = '127.0.0.1';

const now = Date.now();
const DAY = 86400000;
const HOUR = 3600000;
const ADMIN_ID = 8061628336;

const firstNames = ['Ali', 'Dilnoza', 'Bekzod', 'Malika', 'Jasur', 'Nodira', 'Sardor', 'Zilola', 'Otabek', 'Shahnoza', 'Rustam', 'Kamola', 'Aziz', 'Feruza', 'Javlon', 'Madina'];
const lastNames = ['Valiyev', 'Karimova', 'Toshmatov', 'Rahimova', 'Umarov', 'Ismoilova', 'Qodirov', 'Yusupova', 'Ergashev', 'Saidova'];
const usernames = ['ali_v', 'dilnoza_k', 'bekzod', 'malika_r', 'jasur_uz', 'nodira', 'sardor_q', 'zilola'];

let nextUserRowId = 1;
let nextMessageRowId = 1;
let nextBroadcastId = 2;

const users = Array.from({ length: 38 }, (_, i) => {
  const joinedAt = i < 3 ? now - i * HOUR : now - i * DAY - i * 3 * HOUR;
  return {
    id: nextUserRowId++,
    tgId: 512000000 + i * 7919,
    firstName: firstNames[i % firstNames.length],
    lastName: lastNames[i % lastNames.length],
    username: i % 4 === 3 ? null : usernames[i % usernames.length],
    msgCount: i % 5,
    isBlocked: i % 11 === 5,
    joinedAt: new Date(joinedAt).toISOString(),
    lastSeenAt: new Date(now - (i % 9) * HOUR).toISOString(),
  };
});

const textSamples = [
  "Assalomu alaykum! Bot juda qulay ekan, rahmat. Yangi funksiyalar qachon qo'shiladi?",
  'Salom, profilimdagi ismni o\'zgartirmoqchi edim. Buni qanday qilaman?',
  'Taklif: admin panelga kunlik statistika grafigini qo\'shsangiz yaxshi bo\'lardi.',
  'Xabar yuborish tugmasi ishlayapti, lekin ba\'zida sekinlashadi.',
  'Rahmat, hammasi tushunarli bo\'ldi!',
  'Men ham ommaviy xabarlar haqida bilib olmoqchi edim. Qanday ishlaydi?',
  'Botga yangi til qo\'shsangiz bo\'ladimi? Ingliz tili kerak edi.',
];
let messages = Array.from({ length: 14 }, (_, i) => {
  const u = users[i % 7];
  return {
    id: nextMessageRowId++,
    tgId: u.tgId,
    text: textSamples[i % textSamples.length],
    isRead: i < 10,
    createdAt: new Date(now - (13 - i) * 47 * 60000).toISOString(),
  };
});

let broadcasts = [{
  id: 1,
  text: 'Assalomu alaykum! Ertaga soat 10:00 da botda yangi funksiya ishga tushadi. Kuzatib boring!',
  status: 'done',
  total: 35,
  sent: 34,
  failed: 1,
  createdAt: new Date(now - 3 * HOUR).toISOString(),
  finishedAt: new Date(now - 3 * HOUR + 90000).toISOString(),
}];

let nextOrderId = 1;
const orderSamples = [
  {
    text: "Menga do'kon uchun bot kerak: mahsulotlar katalogi, savatcha va Click orqali to'lov bo'lsin.",
    status: 'new', price: 0, isPaid: false, resultText: null,
    ai: { status: 'working', analysis: null, estimateSom: null, model: null, error: null },
  },
  {
    text: 'Kafe uchun menyu va buyurtma qabul qiladigan bot kerak.',
    status: 'in_review', price: 0, isPaid: false, resultText: null,
    ai: {
      status: 'done',
      model: 'gpt-4o-mini',
      estimateSom: 400000,
      error: null,
      analysis: {
        kind: 'bot',
        title: 'Kafe menyu boti',
        summary: "Kafe menyusini ko'rsatadigan va buyurtmalarni qabul qilib, adminga yuboradigan Telegram bot.",
        features: ['Menyu bo\'limlari', 'Buyurtmani adminga yuborish', 'Ish vaqti va manzil'],
        estimateSom: 400000,
        plan: '1) Menyu tuzilmasi 2) Buyurtma formasi 3) Admin xabarnomasi',
        reply: 'Tushundim: menyu va buyurtma qabul qiladigan bot. Buyurtmadan keyin yangi menyu qo\'shish kerakmi?',
      },
    },
  },
  {
    text: "Frilanserlar uchun portfoliosi va buyurtma formasi bo'lgan bir sahifali sayt kerak.",
    status: 'ready', price: 350000, isPaid: false, resultText: 'Namuna: https://demo.example/portfolio',
    ai: {
      status: 'done',
      model: 'gpt-4o-mini',
      estimateSom: 350000,
      error: null,
      analysis: {
        kind: 'sayt',
        title: 'Frilanser portfoliosi',
        summary: 'Bir sahifali portfolio: ishlar, narxlar va buyurtma formasi.',
        features: ['Ishlar galereyasi', 'Buyurtma formasi', 'Telegram orqali xabar'],
        estimateSom: 350000,
        plan: '1) Sahifa dizayni 2) Forma 3) Telegramga yuborish',
        reply: 'Tushundim: bir sahifali portfolio. Formaga telefon maydoni kerakmi?',
      },
    },
  },
  {
    text: "Kurs markazi uchun ro'yxatdan o'tish boti kerak.",
    status: 'published', price: 500000, isPaid: true, resultText: 'Ishga tushdi: @kurs_demo_bot',
    ai: {
      status: 'done',
      model: 'gpt-4o-mini',
      estimateSom: 500000,
      error: null,
      analysis: {
        kind: 'bot',
        title: "Kursga ro'yxatdan o'tish boti",
        summary: "Kurslar ro'yxati, ariza qoldirish va admin panel.",
        features: ["Kurslar ro'yxati", 'Ariza formasi', "To'lov eslatmasi"],
        estimateSom: 500000,
        plan: "1) Kurslar 2) Ariza 3) Admin panel",
        reply: "Tushundim: ro'yxatdan o'tish boti.",
      },
    },
  },
  {
    text: 'Oddiy sayt kerak edi.',
    status: 'rejected', price: 0, isPaid: false, resultText: "So'rov yetarli emas, aniqlashtirib qayta yozing.",
    ai: { status: 'failed', analysis: null, estimateSom: null, model: null, error: "OpenAI 429: Rate limit" },
  },
];
const orders = orderSamples.map((o, i) => {
  const u = users[(i * 3) % 9];
  return {
    id: nextOrderId++,
    tgId: u.tgId,
    firstName: u.firstName,
    lastName: u.lastName,
    username: u.username,
    ...o,
    createdAt: new Date(now - (i * 3 + 1) * HOUR).toISOString(),
    updatedAt: new Date(now - i * 3 * HOUR).toISOString(),
  };
});

const unreadTotal = () => messages.filter((m) => !m.isRead).length;
const activeUsers = () => users.filter((u) => !u.isBlocked).length;

function stats() {
  const dayStart = now - (now % DAY);
  const last = broadcasts[broadcasts.length - 1] ?? null;
  return {
    users: {
      total: users.length,
      today: users.filter((u) => Date.parse(u.joinedAt) >= dayStart).length,
      active7d: users.filter((u) => !u.isBlocked && Date.parse(u.lastSeenAt) >= now - 7 * DAY).length,
      blocked: users.filter((u) => u.isBlocked).length,
    },
    messages: { total: messages.length, unread: unreadTotal() },
    orders: { total: orders.length, new: orders.filter((o) => o.status === 'new').length },
    broadcast: last,
    generatedAt: new Date().toISOString(),
  };
}

function listUsers({ search = '', beforeId = 0, limit = 30 }) {
  const q = String(search).trim().toLowerCase().replace(/[%_]/g, '');
  let rows = [...users].sort((a, b) => b.id - a.id);
  if (beforeId) rows = rows.filter((u) => u.id < beforeId);
  if (q) {
    rows = rows.filter((u) => [u.firstName, u.lastName, u.username ?? '', String(u.tgId)].some((v) => v.toLowerCase().includes(q)));
  }
  const lim = Math.min(Math.max(limit, 1), 50);
  return { users: rows.slice(0, lim), hasMore: rows.length > lim };
}

function listMessages({ beforeId = 0, onlyUnread = false, limit = 30 }) {
  let rows = [...messages].sort((a, b) => b.id - a.id);
  if (beforeId) rows = rows.filter((m) => m.id < beforeId);
  if (onlyUnread) rows = rows.filter((m) => !m.isRead);
  const lim = Math.min(Math.max(limit, 1), 50);
  return {
    messages: rows.slice(0, lim).map((m) => {
      const u = users.find((x) => x.tgId === m.tgId);
      return { ...m, firstName: u?.firstName ?? null, lastName: u?.lastName ?? null, username: u?.username ?? null };
    }),
    unreadTotal: unreadTotal(),
    hasMore: rows.length > lim,
  };
}

function listOrders({ beforeId = 0, status = null, limit = 30 }) {
  let rows = [...orders].sort((a, b) => b.id - a.id);
  if (beforeId) rows = rows.filter((o) => o.id < beforeId);
  if (status) rows = rows.filter((o) => o.status === status);
  const lim = Math.min(Math.max(limit, 1), 50);
  return {
    orders: rows.slice(0, lim),
    newTotal: orders.filter((o) => o.status === 'new').length,
    hasMore: rows.length > lim,
  };
}

class MockError extends Error {
  constructor(description, code) { super(description); this.description = description; this.code = code; }
}

const endpoints = {
  adminStats: () => stats(),
  adminUsers: (input) => listUsers(input ?? {}),
  adminMessages: (input) => listMessages(input ?? {}),
  adminMessageUpdate: ({ id, isRead }) => {
    const msg = messages.find((m) => m.id === Number(id));
    if (!msg) throw new MockError('Xabar topilmadi.', 'NOT_FOUND');
    msg.isRead = isRead !== false;
    return { ok: true, id: msg.id, isRead: msg.isRead, unreadTotal: unreadTotal() };
  },
  adminOrders: (input) => listOrders(input ?? {}),
  adminOrderUpdate: (input) => {
    const o = orders.find((x) => x.id === Number(input?.id));
    if (!o) throw new MockError('Buyurtma topilmadi.', 'NOT_FOUND');
    const prev = o.status;
    if (input.status !== undefined) o.status = input.status;
    if (input.price !== undefined) o.price = Number(input.price);
    if (input.isPaid !== undefined) o.isPaid = !!input.isPaid;
    if (input.resultText !== undefined) o.resultText = String(input.resultText).trim() || null;
    o.updatedAt = new Date().toISOString();
    return { order: { ...o }, notified: o.status !== prev };
  },
  adminBroadcast: ({ text }) => {
    const clean = String(text ?? '').trim();
    if (!clean) throw new MockError("Xabar matni bo'sh bo'lmasligi kerak.", 'EMPTY_TEXT');
    if (clean.length > 4096) throw new MockError('Xabar 4096 belgidan oshmasligi kerak.', 'TEXT_TOO_LONG');
    const row = {
      id: nextBroadcastId++,
      text: clean,
      status: 'queued',
      total: activeUsers(),
      sent: 0,
      failed: 0,
      createdAt: new Date().toISOString(),
      finishedAt: null,
    };
    broadcasts.push(row);
    return { id: row.id, total: row.total };
  },
};

const tgMock = `
window.Telegram = { WebApp: {
  initData: '', version: '8.0', platform: 'ios', colorScheme: new URLSearchParams(location.search).get('theme') || 'light',
  themeParams: {}, isExpanded: true,
  ready() {}, expand() {}, close() {}, onEvent() {},
  HapticFeedback: { impactOccurred() {}, notificationOccurred() {} },
  Serverless: { call(name, input, cb) {
    const forbidden = new URLSearchParams(location.search).get('forbidden') === '1';
    fetch('/api/' + name, { method: 'POST', headers: { 'content-type': 'application/json', 'x-mock-forbidden': forbidden ? '1' : '0' }, body: JSON.stringify(input ?? {}) })
      .then(async (res) => { const data = await res.json(); if (!res.ok) cb(data.error, null); else cb(null, data); })
      .catch(() => cb({ type: 'NETWORK', message: 'Tarmoq xatosi' }, null));
  } },
} };
`;

const mime = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json' };

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${host}:${port}`);
    if (req.method === 'POST' && url.pathname.startsWith('/api/')) {
      const name = url.pathname.slice('/api/'.length);
      if (req.headers['x-mock-forbidden'] === '1') {
        res.writeHead(400, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ error: { type: 'ENDPOINT_ERROR', message: "Ruxsat yo'q: bu bo'lim faqat admin uchun.", parameters: { code: 'FORBIDDEN' } } }));
        return;
      }
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const input = chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}') : {};
      const fn = endpoints[name];
      if (!fn) {
        res.writeHead(404, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ error: { type: 'NOT_FOUND', message: 'Endpoint topilmadi' } }));
        return;
      }
      try {
        const result = fn(input);
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify(result));
      } catch (e) {
        res.writeHead(400, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ error: { type: 'ENDPOINT_ERROR', message: e.description ?? 'Xatolik', parameters: { code: e.code ?? 'ERROR' } } }));
      }
      return;
    }

    let file = url.pathname === '/' ? 'index.html' : url.pathname.replace(/^\/+/, '');
    if (file.includes('..')) { res.writeHead(400); res.end(); return; }
    if (file === '__tg-mock__.js') {
      res.writeHead(200, { 'content-type': mime['.js'] });
      res.end(tgMock);
      return;
    }
    const full = path.join(webDir, file);
    let body = await readFile(full);
    if (file === 'index.html') {
      body = Buffer.from(body.toString('utf8').replace('https://telegram.org/js/telegram-web-app.js', '/__tg-mock__.js'));
    }
    res.writeHead(200, { 'content-type': mime[path.extname(full)] ?? 'application/octet-stream' });
    res.end(body);
  } catch (e) {
    res.writeHead(404, { 'content-type': 'text/plain' });
    res.end('Not found');
  }
});

server.listen(port, host, () => {
  console.log(`Admin panel namunasi: http://${host}:${port}/`);
  console.log(`Ruxsat yo'q holati: http://${host}:${port}/?forbidden=1  |  Qorong'i mavzu: ?theme=dark`);
});
