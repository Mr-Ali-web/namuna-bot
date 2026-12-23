import { api } from 'sdk';
import { BOT_NAME } from '../lib/config.js';
import { touchUser, getUser, recordFeedback, provisionalUser } from '../lib/users.js';
import { createOrder } from '../lib/orders.js';
import { isAdmin, getStats, statsText } from '../lib/admin.js';
import { mainMenu, adminMenu } from '../lib/keyboards.js';
import { startBroadcast } from '../lib/broadcast.js';
import * as T from '../lib/texts.js';

function parseCommand(text) {
  const m = /^\/([A-Za-z0-9_]+)(?:@[A-Za-z0-9_]+)?(?:\s+([\s\S]*))?$/.exec(text);
  if (!m) return null;
  return { name: m[1].toLowerCase(), args: (m[2] ?? '').trim() };
}

async function reply(chatId, text, extra = {}) {
  await api.sendMessage({ chat_id: chatId, text, parse_mode: 'HTML', ...extra });
}

export default async function (message) {
  const chat = message?.chat;
  const from = message?.from;
  if (!chat || chat.type !== 'private' || !from || from.is_bot) return;

  const admin = isAdmin(from.id);
  if (!admin) await touchUser(from);
  const chatId = chat.id;
  const text = (message.text ?? '').trim();

  if (!text) {
    await reply(chatId, T.notTextOnly);
    return;
  }

  const cmd = parseCommand(text);
  if (cmd) {
    switch (cmd.name) {
      case 'start': {
        await reply(chatId, T.welcome(from.first_name || BOT_NAME), { reply_markup: mainMenu(admin) });
        return;
      }
      case 'help': {
        await reply(chatId, T.help(admin), { reply_markup: mainMenu(admin) });
        return;
      }
      case 'profil':
      case 'profile': {
        const user = (await getUser(from.id)) ?? (admin ? provisionalUser(from) : null);
        await reply(chatId, T.profile(user), { reply_markup: mainMenu(admin) });
        return;
      }
      case 'admin': {
        if (!admin) return reply(chatId, T.adminOnly);
        await reply(chatId, T.adminIntro(), { reply_markup: adminMenu() });
        return;
      }
      case 'stat': {
        if (!admin) return reply(chatId, T.adminOnly);
        await reply(chatId, statsText(await getStats()), { reply_markup: adminMenu() });
        return;
      }
      case 'xabar': {
        if (!admin) return reply(chatId, T.adminOnly);
        if (!cmd.args) return reply(chatId, T.broadcastUsage());
        try {
          const { total } = await startBroadcast(from.id, cmd.args);
          await reply(chatId, T.broadcastQueued(total));
        } catch (e) {
          console.error('xabar command failed', e?.code, e?.description ?? e?.message);
          await reply(chatId, `⛔ ${e?.description ?? "Xabar yuborilmadi. Keyinroq qayta urinib ko'ring."}`);
        }
        return;
      }
      default:
        return reply(chatId, T.unknownCommand);
    }
  }

  if (admin) {
    await reply(chatId, T.adminPlain());
    return;
  }

  await recordFeedback(from.id, text);
  const order = await createOrder(from, text);
  await reply(chatId, T.orderAccepted(order.id), { reply_markup: mainMenu(false) });
}
