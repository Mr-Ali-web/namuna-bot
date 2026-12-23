// Postgres-backed implementation of the `sdk/db` surface used by tgcloud modules.
import pg from 'pg';

const { Pool } = pg;

let pool = null;

function getPool() {
  if (!pool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) throw new Error('DATABASE_URL is not set');
    const useSsl = /render\.com/.test(connectionString) || /sslmode=require/.test(connectionString);
    pool = new Pool({
      connectionString,
      ssl: useSsl ? { rejectUnauthorized: false } : undefined,
      max: 5,
    });
  }
  return pool;
}

function toPg(text) {
  let i = 0;
  return text.replace(/\?/g, () => `$${++i}`);
}

export async function query(text, params = []) {
  return getPool().query(toPg(text), params);
}

export async function rawQuery(text, params = []) {
  return getPool().query(text, params);
}

export class Column {
  constructor(kind, name, opts = {}) {
    this.kind = kind;
    this.sqlName = name;
    this.mode = opts.mode ?? (kind === 'boolean' ? 'boolean' : null);
    this.flags = { notNull: false, unique: false, primaryKey: false, autoIncrement: false };
    this.defaultValue = undefined;
    this.jsKey = null;
  }
  primaryKey(opts = {}) {
    this.flags.primaryKey = true;
    this.flags.autoIncrement = !!opts.autoIncrement;
    return this;
  }
  notNull() { this.flags.notNull = true; return this; }
  unique() { this.flags.unique = true; return this; }
  default(value) { this.defaultValue = value; return this; }
  deprecated() { return this; }
}

export function integer(name, opts) { return new Column('integer', name, opts); }
export function text(name, opts) { return new Column('text', name, opts); }
export function boolean(name, opts) { return new Column('boolean', name, opts); }

export function index(name) {
  return {
    __index: true,
    name,
    on(col) { this.col = col; return this; },
  };
}

export function sql(strings, ...values) {
  return { __sqlTag: true, strings: [...strings], values };
}
sql.raw = (raw) => ({ __sqlTag: true, strings: [raw], values: [] });

export function table(name, columns = {}, extra) {
  const t = { __table: true, name, columns: {}, __extra: extra };
  for (const [key, col] of Object.entries(columns)) {
    col.jsKey = key;
    t.columns[key] = col;
    t[key] = col;
  }
  return t;
}

const isColumn = (v) => v instanceof Column;
const isExpr = (v) => v && v.__expr;
const isSqlTag = (v) => v && v.__sqlTag;

function emitTag(tag, params) {
  let out = '';
  tag.strings.forEach((part, i) => {
    out += part;
    if (i < tag.values.length) out += emitValue(tag.values[i], params);
  });
  return out;
}

function emitValue(value, params) {
  if (isColumn(value)) return `"${value.sqlName}"`;
  if (isSqlTag(value)) return emitTag(value, params);
  if (isExpr(value)) { params.push(...value.params); return `(${value.text})`; }
  if (value instanceof Date) { params.push(Math.floor(value.getTime() / 1000)); return '?'; }
  if (typeof value === 'boolean') { params.push(value); return '?'; }
  if (value === null || value === undefined) return 'NULL';
  params.push(value);
  return '?';
}

function cmp(op) {
  return (a, b) => {
    const params = [];
    const left = emitValue(a, params);
    const right = emitValue(b, params);
    return { __expr: true, text: `${left} ${op} ${right}`, params };
  };
}

export const eq = cmp('=');
export const ne = cmp('<>');
export const gt = cmp('>');
export const gte = cmp('>=');
export const lt = cmp('<');
export const lte = cmp('<=');

export function like(col, pattern) {
  const params = [];
  const text = `${emitValue(col, params)} LIKE ${emitValue(pattern, params)}`;
  return { __expr: true, text, params };
}

function junction(word) {
  return (...conds) => {
    const list = conds.flat(Infinity).filter(Boolean);
    if (!list.length) return null;
    const params = [];
    const parts = list.map((c) => {
      params.push(...c.params);
      return `(${c.text})`;
    });
    return { __expr: true, text: parts.join(` ${word} `), params };
  };
}

export const and = junction('AND');
export const or = junction('OR');

export function inArray(col, values) {
  const list = Array.isArray(values) ? values : [];
  if (!list.length) return { __expr: true, text: '0 = 1', params: [] };
  const params = [];
  const ref = emitValue(col, params);
  const marks = list.map((v) => emitValue(v, params));
  return { __expr: true, text: `${ref} IN (${marks.join(', ')})`, params };
}

export function asc(col) { return { __order: `"${col.sqlName}" ASC` }; }
export function desc(col) { return { __order: `"${col.sqlName}" DESC` }; }

function encode(col, value) {
  if (value === null || value === undefined) return value ?? null;
  if (col?.mode === 'timestamp') {
    if (value instanceof Date) return Math.floor(value.getTime() / 1000);
    if (typeof value === 'number') return value > 1e11 ? Math.floor(value / 1000) : value;
    return value;
  }
  if (col?.kind === 'boolean' || col?.mode === 'boolean') return !!value;
  if (col?.mode === 'json') return JSON.stringify(value);
  return value;
}

function decode(col, value) {
  if (value === null || value === undefined) return value ?? null;
  if (col?.mode === 'timestamp') return new Date(Number(value) * 1000);
  if (col?.kind === 'boolean' || col?.mode === 'boolean') return Boolean(value);
  if (col?.mode === 'json') {
    try { return JSON.parse(value); } catch { return value; }
  }
  if (col?.kind === 'integer') return Number(value);
  return value;
}

function renderDefault(value) {
  if (isSqlTag(value)) {
    return value.strings.join('').replace(/unixepoch\(\)/g, '(EXTRACT(EPOCH FROM now())::bigint)');
  }
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
  if (typeof value === 'number') return String(value);
  return `'${String(value).replaceAll("'", "''")}'`;
}

export async function ensureSchema(tables) {
  for (const t of tables) {
    const defs = Object.entries(t.columns).map(([, col]) => {
      if (col.flags.primaryKey) {
        const type = col.flags.autoIncrement ? 'BIGSERIAL' : 'BIGINT';
        return `"${col.sqlName}" ${type} PRIMARY KEY`;
      }
      let d = `"${col.sqlName}" ${col.kind === 'text' ? 'TEXT' : col.kind === 'boolean' ? 'BOOLEAN' : 'BIGINT'}`;
      if (col.flags.notNull) d += ' NOT NULL';
      if (col.flags.unique) d += ' UNIQUE';
      if (col.defaultValue !== undefined) d += ` DEFAULT ${renderDefault(col.defaultValue)}`;
      return d;
    });
    await rawQuery(`CREATE TABLE IF NOT EXISTS "${t.name}" (${defs.join(', ')})`);
    if (typeof t.__extra === 'function') {
      const idxs = t.__extra(t.columns) ?? {};
      for (const idx of Object.values(idxs)) {
        await rawQuery(`CREATE INDEX IF NOT EXISTS "${idx.name}" ON "${t.name}" ("${idx.col.sqlName}")`);
      }
    }
  }
  await rawQuery(`CREATE TABLE IF NOT EXISTS "jobs" (
    "id" BIGSERIAL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "input" TEXT NOT NULL DEFAULT '{}',
    "run_at" BIGINT NOT NULL,
    "created_at" BIGINT NOT NULL
  )`);
}

class SelectBuilder {
  constructor(proj) {
    this.proj = proj ?? null;
    this.table = null;
    this.whereCond = null;
    this.orderList = [];
    this.limitN = null;
    this.offsetN = null;
  }
  from(t) { this.table = t; return this; }
  where(...conds) { this.whereCond = and(...conds); return this; }
  orderBy(...list) { this.orderList = list.flat(Infinity).filter(Boolean); return this; }
  limit(n) { this.limitN = n; return this; }
  offset(n) { this.offsetN = n; return this; }
  _build() {
    const params = [];
    let text = 'SELECT ';
    if (this.proj) {
      text += Object.entries(this.proj).map(([alias, expr]) => {
        if (isColumn(expr)) return `"${expr.sqlName}" AS "${alias}"`;
        return `${emitValue(expr, params)} AS "${alias}"`;
      }).join(', ');
    } else {
      text += '"' + this.table.name + '".*';
    }
    text += ` FROM "${this.table.name}"`;
    if (this.whereCond) {
      text += ` WHERE ${this.whereCond.text}`;
      params.push(...this.whereCond.params);
    }
    if (this.orderList.length) {
      text += ' ORDER BY ' + this.orderList.map((o) => o.__order).join(', ');
    }
    if (this.limitN != null) text += ` LIMIT ${Number(this.limitN)}`;
    if (this.offsetN != null) text += ` OFFSET ${Number(this.offsetN)}`;
    return { text, params };
  }
  _map(raw) {
    const out = {};
    if (this.proj) {
      for (const [alias, expr] of Object.entries(this.proj)) {
        out[alias] = isColumn(expr) ? decode(expr, raw[alias]) : raw[alias];
      }
    } else {
      for (const [key, col] of Object.entries(this.table.columns)) {
        out[key] = decode(col, raw[col.sqlName]);
      }
    }
    return out;
  }
  async all() {
    const { text, params } = this._build();
    const res = await query(text, params);
    return res.rows.map((r) => this._map(r));
  }
  async get() { return (await this.all())[0] ?? null; }
  async values() {
    const { text, params } = this._build();
    const res = await query(text, params);
    return res.rows.map((r) => Object.values(r));
  }
  then(resolve, reject) { this.all().then(resolve, reject); }
}

function mapReturned(table, proj, rawRows) {
  return rawRows.map((raw) => {
    if (!proj || proj === '*') {
      const out = {};
      for (const [key, col] of Object.entries(table.columns)) out[key] = decode(col, raw[col.sqlName]);
      return out;
    }
    const out = {};
    for (const [alias, col] of Object.entries(proj)) out[alias] = decode(col, raw[col.sqlName]);
    return out;
  });
}

class InsertBuilder {
  constructor(table) {
    this.table = table;
    this.rowsData = null;
    this.conflict = null;
    this.ret = null;
  }
  values(v) { this.rowsData = Array.isArray(v) ? v : [v]; return this; }
  onConflictDoNothing(opts = {}) { this.conflict = { mode: 'nothing', target: opts.target ?? null }; return this; }
  onConflictDoUpdate({ target, set }) { this.conflict = { mode: 'update', target, set }; return this; }
  returning(proj) { this.ret = proj ?? '*'; return this; }
  async _exec() {
    let changes = 0;
    const lastId = 0;
    const returned = [];
    const t = this.table;
    for (const row of this.rowsData) {
      const keys = Object.keys(row).filter((k) => t.columns[k] !== undefined);
      const cols = keys.map((k) => `"${t.columns[k].sqlName}"`);
      const params = keys.map((k) => encode(t.columns[k], row[k]));
      let text = `INSERT INTO "${t.name}" (${cols.join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`;
      if (this.conflict) {
        const target = this.conflict.target ? `"${this.conflict.target.sqlName}"` : null;
        const targetSql = target ? ` (${target})` : '';
        if (this.conflict.mode === 'nothing') {
          text += ` ON CONFLICT${targetSql} DO NOTHING`;
        } else {
          const setKeys = Object.keys(this.conflict.set).filter((k) => t.columns[k] !== undefined);
          if (!setKeys.length) text += ` ON CONFLICT${targetSql} DO NOTHING`;
          else {
            text += ` ON CONFLICT${targetSql} DO UPDATE SET ${setKeys.map((k) => `"${t.columns[k].sqlName}" = excluded."${t.columns[k].sqlName}"`).join(', ')}`;
          }
        }
      }
      if (this.ret) text += ' RETURNING *';
      const res = await query(text, params);
      if (this.ret) {
        changes += res.rows.length;
        returned.push(...mapReturned(t, this.ret, res.rows));
      } else {
        changes += res.rowCount;
      }
    }
    if (this.ret) return returned;
    return { rowsAffected: changes, lastInsertRowid: lastId, rows: [] };
  }
  run() { return this._exec(); }
  async all() { const r = await this._exec(); return Array.isArray(r) ? r : r.rows; }
  async get() { return (await this.all())[0] ?? null; }
  then(resolve, reject) { this._exec().then(resolve, reject); }
}

class UpdateBuilder {
  constructor(table) { this.table = table; this.setObj = null; this.whereCond = null; this.ret = null; }
  set(o) { this.setObj = o; return this; }
  where(...conds) { this.whereCond = and(...conds); return this; }
  returning(proj) { this.ret = proj ?? '*'; return this; }
  async _exec() {
    const t = this.table;
    const params = [];
    const keys = Object.keys(this.setObj).filter((k) => t.columns[k] !== undefined);
    const sets = keys.map((k) => {
      params.push(encode(t.columns[k], this.setObj[k]));
      return `"${t.columns[k].sqlName}" = ?`;
    });
    let text = `UPDATE "${t.name}" SET ${sets.join(', ') || '"id" = "id"'}`;
    if (this.whereCond) { text += ` WHERE ${this.whereCond.text}`; params.push(...this.whereCond.params); }
    if (this.ret) text += ' RETURNING *';
    const res = await query(text, params);
    if (this.ret) {
      const mapped = mapReturned(t, this.ret, res.rows);
      return { rowsAffected: res.rowCount, lastInsertRowid: 0, rows: mapped };
    }
    return { rowsAffected: res.rowCount, lastInsertRowid: 0, rows: [] };
  }
  run() { return this._exec(); }
  async all() { return (await this._exec()).rows; }
  async get() { return (await this.all())[0] ?? null; }
  then(resolve, reject) { this._exec().then(resolve, reject); }
}

class DeleteBuilder {
  constructor(table) { this.table = table; this.whereCond = null; }
  where(...conds) { this.whereCond = and(...conds); return this; }
  async _exec() {
    const params = [];
    let text = `DELETE FROM "${this.table.name}"`;
    if (this.whereCond) { text += ` WHERE ${this.whereCond.text}`; params.push(...this.whereCond.params); }
    const res = await query(text, params);
    return { rowsAffected: res.rowCount, lastInsertRowid: 0, rows: [] };
  }
  run() { return this._exec(); }
  then(resolve, reject) { this._exec().then(resolve, reject); }
}

export const select = (proj) => new SelectBuilder(proj);

export const db = {
  select,
  insert: (t) => new InsertBuilder(t),
  update: (t) => new UpdateBuilder(t),
  delete: (t) => new DeleteBuilder(t),
  async $count(table, cond) {
    const params = [];
    let text = `SELECT COUNT(*) AS c FROM "${table.name}"`;
    if (cond) { text += ` WHERE ${cond.text}`; params.push(...cond.params); }
    const res = await query(text, params);
    return Number(res.rows[0]?.c ?? 0);
  },
};

export default db;
