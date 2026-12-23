// Plain Node HTTP server: serves the Mini App, admin endpoints, Telegram webhook and tasks.
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { ensureSchema, rawQuery } from './db.js';
import { EndpointError } from './sdk.js';
import { extractInitData, verifyInitData } from './init-data.js';
import { users, messages, broadcasts, orders } from '../tgcloud/schema.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WEB_DIR = path.join(ROOT, 'web');
const ENDPOINTS_DIR = path.join(ROOT, 'tgcloud', 'endpoints');
const TASKS_DIR = path.join(ROOT, 'tgcloud', 'tasks');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
};

function botToken() {
  const token = process.env.NAMUNA_BOT_UCHUN || process.env.TELEGRAM_BOT_TOKEN;
  if (!token) throw new Error('TELEGRAM_BOT_TOKEN is not set');
  return token;
}

async function loadModules(dir, extension = '.js') {
  const map = {};
  for (const name of await fs.readdir(dir)) {
    if (!name.endsWith(extension)) continue;
    const mod = await import(pathToFileURL(path.join(dir, name)).href);
    map[name.slice(0, -extension.length)] = mod.default;
  }
  return map;
}

const endpoints = await loadModules(ENDPOINTS_DIR);
const taskHandlers = await loadModules(TASKS_DIR);
const messageHandler = (await import('../tgcloud/handlers/message.js')).default;
const callbackHandler = (await import('../tgcloud/handlers/callback_query.js')).default;

function sendJson(res, status, body) {
  const text = JSON.stringify(body);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  });
  res.end(text);
}

function envelopeError(res, status, errorType, description, parameters) {
  sendJson(res, status, {
    ok: false,
    error_code: status,
    error_type: errorType,
    description,
    ...(parameters !== undefined ? { parameters } : {}),
  });
}

async function readBody(req, limit = 1024 * 1024) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new Error('PAYLOAD_TOO_LARGE');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

async function readJson(req) {
  const text = await readBody(req);
  if (!text.trim()) return {};
  return JSON.parse(text);
}

async function handleEndpoint(req, res, name) {
  const fn = endpoints[name];
  if (!fn) return envelopeError(res, 404, 'NOT_FOUND', `Endpoint ${name} topilmadi`);
  const initData = verifyInitData(extractInitData(req.headers), botToken());
  if (!initData) return envelopeError(res, 401, 'UNAUTHORIZED', 'Invalid Telegram init data');

  let input;
  try {
    input = await readJson(req);
  } catch {
    return envelopeError(res, 400, 'BAD_REQUEST', "So'rov matni JSON bo'lishi kerak");
  }

  try {
    const result = await fn(input, { initData });
    sendJson(res, 200, { ok: true, result });
  } catch (err) {
    if (err instanceof EndpointError) {
      envelopeError(res, 400, 'ENDPOINT_ERROR', err.description, err.parameters);
    } else {
      console.error('endpoint failed', name, err?.stack ?? err);
      envelopeError(res, 500, 'INTERNAL', 'Server xatosi');
    }
  }
}

async function handleWebhook(req, res) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (secret && req.headers['x-telegram-bot-api-secret-token'] !== secret) {
    return sendJson(res, 403, { ok: false });
  }
  let update;
  try {
    update = await readJson(req);
  } catch {
    return sendJson(res, 400, { ok: false });
  }
  sendJson(res, 200, { ok: true });
  setImmediate(async () => {
    try {
      if (update.message) await messageHandler(update.message, { update });
      else if (update.callback_query) await callbackHandler(update.callback_query, { update });
    } catch (err) {
      console.error('update handler failed', err?.stack ?? err);
    }
  });
}

async function serveStatic(req, res, pathname) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { 'content-type': 'text/plain; charset=utf-8' });
    return res.end('Method Not Allowed');
  }
  let rel;
  try { rel = decodeURIComponent(pathname); } catch { return notFound(res); }
  if (rel === '/' || rel === '') rel = '/index.html';
  const filePath = path.normalize(path.join(WEB_DIR, rel));
  if (!filePath.startsWith(WEB_DIR + path.sep)) return notFound(res);
  try {
    const stat = await fs.stat(filePath);
    if (!stat.isFile()) return notFound(res);
    const data = await fs.readFile(filePath);
    res.writeHead(200, {
      'content-type': MIME[path.extname(filePath)] ?? 'application/octet-stream',
      'cache-control': 'no-store',
    });
    res.end(req.method === 'HEAD' ? undefined : data);
  } catch {
    notFound(res);
  }
}

function notFound(res) {
  res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
  res.end('Not Found');
}

let jobsBusy = false;

async function runDueJobs() {
  if (jobsBusy) return;
  jobsBusy = true;
  try {
    const now = Math.floor(Date.now() / 1000);
    const { rows } = await rawQuery(
      `DELETE FROM "jobs" WHERE "id" IN (
        SELECT "id" FROM "jobs" WHERE "run_at" <= $1 ORDER BY "id" LIMIT 5
      ) RETURNING "id", "name", "input", "run_at", "created_at"`,
      [now],
    );
    for (const job of rows) {
      const fn = taskHandlers[job.name];
      if (!fn) {
        console.error('task not found', job.name);
        continue;
      }
      let input = {};
      try { input = JSON.parse(job.input); } catch { /* keep {} */ }
      try {
        await fn(input, {
          task: {
            name: job.name,
            enqueued_at: Number(job.created_at),
            run_at: Number(job.run_at),
          },
        });
      } catch (err) {
        console.error('task failed', job.name, err?.stack ?? err);
      }
    }
  } catch (err) {
    console.error('job worker error', err?.stack ?? err);
  } finally {
    jobsBusy = false;
  }
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const pathname = url.pathname;

    if (pathname === '/health') {
      res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
      return res.end('ok');
    }
    if (pathname === '/webhook') {
      if (req.method !== 'POST') return notFound(res);
      return await handleWebhook(req, res);
    }
    if (pathname.startsWith('/api/')) {
      if (req.method !== 'POST') return envelopeError(res, 405, 'METHOD_NOT_ALLOWED', 'POST only');
      const name = pathname.slice('/api/'.length);
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) {
        return envelopeError(res, 404, 'NOT_FOUND', 'Endpoint topilmadi');
      }
      return await handleEndpoint(req, res, name);
    }
    return await serveStatic(req, res, pathname);
  } catch (err) {
    console.error('request failed', err?.stack ?? err);
    if (!res.headersSent) {
      try { envelopeError(res, 500, 'INTERNAL', 'Server xatosi'); } catch { /* ignore */ }
    } else {
      res.end();
    }
  }
});

await ensureSchema([users, messages, broadcasts, orders]);
for (const [column, type] of [
  ['ai_status', "TEXT NOT NULL DEFAULT 'idle'"],
  ['ai_analysis', 'TEXT'],
  ['ai_estimate', 'INTEGER'],
  ['ai_error', 'TEXT'],
  ['ai_model', 'TEXT'],
  ['ai_at', 'TIMESTAMP'],
]) {
  await rawQuery(`ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "${column}" ${type}`);
}

const port = Number(process.env.PORT) || 3000;
server.listen(port, '0.0.0.0', () => {
  console.log(`namuna-bot server listening on ${port}`);
});
setInterval(runDueJobs, 1000);

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 3000).unref();
  });
}
