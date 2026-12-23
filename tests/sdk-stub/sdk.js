// `sdk` modulining test uchun taqlidi: api, tasks va xatolar.
import { db } from './db.js';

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

export const __control = {
  apiHandlers: {},
  enqueued: [],
  enqueueError: null,
  reset() {
    this.apiHandlers = {};
    this.enqueued = [];
    this.enqueueError = null;
    this.fetchHandler = null;
  },
};

export const api = new Proxy({}, {
  get(_target, method) {
    return async (...args) => {
      const fn = __control.apiHandlers[method];
      if (!fn) return { ok: true, message_id: 1 };
      return fn(...args);
    };
  },
});

export const fetch = async (...args) => {
  if (!__control.fetchHandler) throw new Error('fetch stub: fetchHandler o\'rnatilmagan');
  return __control.fetchHandler(...args);
};

export const tasks = {
  async enqueue(name, input = {}, options = {}) {
    if (__control.enqueueError) {
      const err = __control.enqueueError;
      __control.enqueueError = null;
      throw err;
    }
    __control.enqueued.push({ name, input, options });
  },
};
