import { api } from 'sdk';
import { touchUser, getUser, provisionalUser } from '../lib/users.js';
import { isAdmin, getStats, statsText } from '../lib/admin.js';
import { mainMenu, adminMenu } from '../lib/keyboards.js';
import * as T from '../lib/texts.js';

async function safeAnswer(id, text) {
  try {
    await api.answerCallbackQuery(text ? { callback_query_id: id, text } : { callback_query_id: id });
  } catch (e) {
    console.error('answerCallbackQuery failed', e?.description ?? e?.message);
  }
}

export default async function (query) {
  const chat = query?.message?.chat;
  const from = query?.from;
  const data = query?.data ?? '';
  if (!chat || chat.type !== 'private' || !from) return;

  const admin = isAdmin(from.id);
  if (!admin) await touchUser(from);

  if (data === 'help') {
    await safeAnswer(query.id);
    await api.sendMessage({ chat_id: chat.id, text: T.help(admin), parse_mode: 'HTML', reply_markup: mainMenu(admin) });
    return;
  }

  if (data === 'profile') {
    await safeAnswer(query.id);
    const user = (await getUser(from.id)) ?? (admin ? provisionalUser(from) : null);
    await api.sendMessage({ chat_id: chat.id, text: T.profile(user), parse_mode: 'HTML', reply_markup: mainMenu(admin) });
    return;
  }

  if (data === 'admin:stats') {
    if (!admin) return safeAnswer(query.id, T.adminOnly);
    await safeAnswer(query.id);
    await api.sendMessage({ chat_id: chat.id, text: statsText(await getStats()), parse_mode: 'HTML', reply_markup: adminMenu() });
    return;
  }

  await safeAnswer(query.id);
}
