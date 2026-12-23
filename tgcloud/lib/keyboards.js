import { ADMIN_APP_URL } from './config.js';

export function mainMenu(isAdmin) {
  const rows = [
    [
      { text: 'ℹ️ Yordam', callback_data: 'help' },
      { text: '👤 Profil', callback_data: 'profile' },
    ],
  ];
  if (isAdmin) {
    if (ADMIN_APP_URL) {
      rows.push([{ text: '🛠 Admin panelni ochish', web_app: { url: ADMIN_APP_URL } }]);
    }
    rows.push([{ text: '📊 Statistika', callback_data: 'admin:stats' }]);
  }
  return { inline_keyboard: rows };
}

export function adminMenu() {
  const rows = [];
  if (ADMIN_APP_URL) {
    rows.push([{ text: '🛠 Admin panelni ochish', web_app: { url: ADMIN_APP_URL } }]);
  }
  rows.push([{ text: '📊 Statistika', callback_data: 'admin:stats' }]);
  return { inline_keyboard: rows };
}
