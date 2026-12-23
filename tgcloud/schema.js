import { table, integer, text, boolean, index, sql } from 'sdk/db';

export const users = table('users', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  tgId: integer('tg_id').notNull().unique(),
  firstName: text('first_name'),
  lastName: text('last_name'),
  username: text('username'),
  msgCount: integer('msg_count').notNull().default(0),
  isBlocked: boolean('is_blocked').notNull().default(false),
  joinedAt: integer('joined_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
  lastSeenAt: integer('last_seen_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
}, (t) => ({
  joinedIdx: index('idx_users_joined').on(t.joinedAt),
  lastSeenIdx: index('idx_users_last_seen').on(t.lastSeenAt),
}));

// Xabarlar: foydalanuvchi botga yozgan matnlar (admin panelidagi "Xabarlar" bo'limi).
// userId — users.tg_id ga mantiqiy havola (chet el kalitlari platformada o'chirilgan).
export const messages = table('messages', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull(),
  text: text('text').notNull(),
  isRead: boolean('is_read').notNull().default(false),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
}, (t) => ({
  userIdx: index('idx_messages_user').on(t.userId),
  createdIdx: index('idx_messages_created').on(t.createdAt),
}));

// Buyurtmalar: foydalanuvchi so'ragan bot yoki sayt.
// Holati: 'new' -> 'in_review' -> 'ready' -> 'published' | 'rejected'.
export const orders = table('orders', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull(),
  text: text('text').notNull(),
  status: text('status').notNull().default('new'),
  price: integer('price').notNull().default(0),
  isPaid: boolean('is_paid').notNull().default(false),
  resultText: text('result_text'),
  // AI tahlili: 'idle' -> 'working' -> 'done' | 'failed'.
  aiStatus: text('ai_status').notNull().default('idle'),
  aiAnalysis: text('ai_analysis'),
  aiEstimate: integer('ai_estimate'),
  aiError: text('ai_error'),
  aiModel: text('ai_model'),
  aiAt: integer('ai_at', { mode: 'timestamp' }),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
}, (t) => ({
  userIdx: index('idx_orders_user').on(t.userId),
  statusIdx: index('idx_orders_status').on(t.status),
  createdIdx: index('idx_orders_created').on(t.createdAt),
}));

// Ommaviy xabarlar: holati 'queued' -> 'sending' -> 'done' | 'failed'.
export const broadcasts = table('broadcasts', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  adminId: integer('admin_id').notNull(),
  text: text('text').notNull(),
  status: text('status').notNull().default('queued'),
  total: integer('total').notNull().default(0),
  sent: integer('sent').notNull().default(0),
  failed: integer('failed').notNull().default(0),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
  finishedAt: integer('finished_at', { mode: 'timestamp' }),
});
