// Plain-Node implementation of the `sdk` module used by tgcloud modules.
import { db, rawQuery } from './db.js';

export { db };

export class EndpointError extends Error {
  constructor(description, parameters = {}) {
    super(description);
    this.name = 'EndpointError';
    this.description = description;
    this.parameters = parameters;
  }
}

export class BotApiError extends Error {
  constructor(code, description, parameters = {}) {
    super(description);
    this.name = 'BotApiError';
    this.code = code;
    this.description = description;
    this.parameters = parameters;
  }
}

export class TaskError extends Error {
  constructor(type, description) {
    super(description ?? type);
    this.name = 'TaskError';
    this.type = type;
    this.description = description;
  }
}

const MAX_DELAY = 24 * 3600;

function botToken() {
  const token = process.env.NAMUNA_BOT_UCHUN || process.env.TELEGRAM_BOT_TOKEN;
  if (!token) throw new Error('TELEGRAM_BOT_TOKEN is not set');
  return token;
}

export const api = new Proxy({}, {
  get(_target, method) {
    const name = String(method);
    return async (params = {}) => {
      if (!/^[A-Za-z][A-Za-z0-9]*$/.test(name)) {
        throw new BotApiError(400, `Invalid Bot API method: ${name}`);
      }
      const res = await fetch(`https://api.telegram.org/bot${botToken()}/${name}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(params),
      });
      let data = null;
      try { data = await res.json(); } catch { /* not JSON */ }
      if (!data || !data.ok) {
        throw new BotApiError(
          data?.error_code ?? res.status,
          data?.description ?? `Telegram API request failed (HTTP ${res.status})`,
          data?.parameters ?? {},
        );
      }
      return data.result;
    };
  },
});

export const tasks = {
  async enqueue(name, input = {}, options = {}) {
    if (typeof name !== 'string' || !/^[A-Za-z0-9_/]+$/.test(name)) {
      throw new TaskError('BAD_NAME', `Invalid task name: ${String(name)}`);
    }
    const now = Math.floor(Date.now() / 1000);
    let runAt = now;
    if (options.at !== undefined && options.at !== null) {
      if (options.at instanceof Date) runAt = Math.floor(options.at.getTime() / 1000);
      else if (typeof options.at === 'number') runAt = options.at;
      else throw new TaskError('BAD_AT', 'Task at must be a Date or unix seconds');
    } else if (options.delay !== undefined && options.delay !== null) {
      const delay = Number(options.delay);
      if (!Number.isFinite(delay) || delay < 0) throw new TaskError('BAD_DELAY', 'Task delay must be non-negative seconds');
      runAt = now + Math.round(delay);
    }
    if (runAt > now + MAX_DELAY) {
      throw new TaskError('TOO_FAR', 'Task cannot be scheduled more than 24 hours ahead');
    }
    const res = await rawQuery(
      `INSERT INTO "jobs" ("name", "input", "run_at", "created_at") VALUES ($1, $2, $3, $4) RETURNING "id"`,
      [name, JSON.stringify(input ?? {}), runAt, now],
    );
    return { id: Number(res.rows[0].id), name, run_at: runAt };
  },
};

export const fetch = globalThis.fetch;
