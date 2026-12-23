import { db } from 'sdk';
import { eq } from 'sdk/db';
import { users, messages } from '../schema.js';

export async function touchUser(from) {
  const now = new Date();
  const firstName = from.first_name ?? null;
  const lastName = from.last_name ?? null;
  const username = from.username ?? null;

  await db.insert(users).values({
    tgId: from.id,
    firstName,
    lastName,
    username,
    msgCount: 0,
    isBlocked: false,
    joinedAt: now,
    lastSeenAt: now,
  }).onConflictDoUpdate({
    target: users.tgId,
    set: { firstName, lastName, username, lastSeenAt: now, isBlocked: false },
  }).run();
}

export async function getUser(tgId) {
  return db.select().from(users).where(eq(users.tgId, tgId)).get();
}

// Admin bazadagi foydalanuvchilar ro'yxatiga kirmaydi (statistika va broadcastga ham).
export function provisionalUser(from) {
  return {
    tgId: from.id,
    firstName: from.first_name ?? null,
    lastName: from.last_name ?? null,
    username: from.username ?? null,
    joinedAt: null,
    msgCount: 0,
  };
}

export async function recordFeedback(tgId, text) {
  const user = await getUser(tgId);
  await db.insert(messages).values({
    userId: tgId,
    text: String(text).slice(0, 4000),
    isRead: false,
    createdAt: new Date(),
  }).run();
  if (user) {
    await db.update(users).set({ msgCount: (user.msgCount ?? 0) + 1 }).where(eq(users.id, user.id)).run();
  }
}
