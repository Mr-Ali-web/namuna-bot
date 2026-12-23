const tg = window.Telegram?.WebApp ?? null;
const MAX_LEN = 4096;
const USERS_PAGE = 30;
const MESSAGES_PAGE = 30;

const ICONS = {
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
  megaphone: '<path d="m3 11 18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>',
  refresh: '<path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  alert: '<circle cx="12" cy="12" r="10"/><path d="M12 8v4"/><path d="M12 16h.01"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  send: '<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
  userplus: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6"/><path d="M22 11h-6"/>',
  activity: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
  block: '<circle cx="12" cy="12" r="10"/><path d="m4.9 4.9 14.2 14.2"/>',
  message: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  clipboard: '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M9 12h6"/><path d="M9 16h4"/>',
};

const ORDER_STATUS = {
  new: ['warn', 'Yangi'],
  in_review: ['', "Ko'rib chiqilmoqda"],
  ready: ['', 'Tayyor'],
  published: ['ok', 'Ishga tushdi'],
  rejected: ['danger', 'Rad etildi'],
};

function icon(name, extra = 'icon', strokeWidth = 2) {
  const span = document.createElement('span');
  span.style.display = 'contents';
  span.innerHTML = `<svg class="${extra}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] ?? ''}</svg>`;
  return span.firstElementChild;
}

function h(tag, props, ...children) {
  const node = document.createElement(tag);
  if (props) {
    for (const [key, value] of Object.entries(props)) {
      if (value == null || value === false) continue;
      if (key === 'class') node.className = value;
      else if (key === 'text') node.textContent = value;
      else if (key === 'on') for (const [ev, fn] of Object.entries(value)) node.addEventListener(ev, fn);
      else if (key === 'dataset') Object.assign(node.dataset, value);
      else if (key === 'style') Object.assign(node.style, value);
      else if (value === true) node.setAttribute(key, '');
      else node.setAttribute(key, value);
    }
  }
  append(node, children);
  return node;
}

function append(node, children) {
  for (const child of children.flat(Infinity)) {
    if (child == null || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
}

const MONTHS_UZ = ['yan', 'fev', 'mar', 'apr', 'may', 'iyun', 'iyul', 'avg', 'sen', 'okt', 'noy', 'dek'];
const dtFmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Tashkent', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
const dFmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Tashkent', day: '2-digit', month: '2-digit', year: 'numeric' });

function parseDate(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}
function partsOf(fmt, d) {
  const out = {};
  for (const part of fmt.formatToParts(d)) out[part.type] = part.value;
  return out;
}
function fmtDateTime(iso) {
  const d = parseDate(iso);
  if (!d) return '—';
  const p = partsOf(dtFmt, d);
  return `${Number(p.day)} ${MONTHS_UZ[Number(p.month) - 1]}, ${p.hour}:${p.minute}`;
}
function fmtDate(iso) {
  const d = parseDate(iso);
  if (!d) return '—';
  const p = partsOf(dFmt, d);
  return `${Number(p.day)} ${MONTHS_UZ[Number(p.month) - 1]} ${p.year}`;
}
function fmtTime(iso) {
  const d = parseDate(iso);
  if (!d) return '—';
  const p = partsOf(dtFmt, d);
  return `${p.hour}:${p.minute}`;
}

function fullName(firstName, lastName, username) {
  const name = [firstName, lastName].filter(Boolean).join(' ').trim();
  return name || (username ? `@${username}` : 'Ismsiz');
}
function initials(firstName, lastName, username) {
  const a = (firstName ?? '').trim();
  const b = (lastName ?? '').trim();
  const s = ((a[0] ?? '') + (b[0] ?? '')).toUpperCase();
  if (s) return s;
  return ((username ?? '?')[0] ?? '?').toUpperCase();
}
function avatarClass(seed) {
  const s = String(seed ?? '');
  let hash = 0;
  for (let i = 0; i < s.length; i++) hash = (hash * 31 + s.charCodeAt(i)) >>> 0;
  return `av-${hash % 6}`;
}

function avatar(firstName, lastName, username, tgId) {
  return h('span', { class: `avatar ${avatarClass(tgId)}`, 'aria-hidden': 'true' },
    initials(firstName, lastName, username));
}

/* ---------- Telegram / endpoint layer ---------- */
function encodeInitData(raw) {
  const bytes = new TextEncoder().encode(raw);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

async function fetchEndpoint(name, input) {
  const initData = tg?.initData ?? '';
  if (!initData) {
    throw { type: 'NO_TELEGRAM', description: "Admin panelni Telegram ichida, botdagi «Admin panelni ochish» tugmasi orqali oching." };
  }
  let res;
  try {
    res = await fetch(`/api/${encodeURIComponent(name)}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `TMA ${encodeInitData(initData)}`,
      },
      body: JSON.stringify(input ?? {}),
    });
  } catch (e) {
    throw { type: 'NETWORK', description: "Server bilan aloqa bo'lmadi. Internetni tekshirib, qayta urinib ko'ring." };
  }
  let data = null;
  try { data = await res.json(); } catch { /* not JSON */ }
  if (res.ok && data && data.ok !== false) return data && 'result' in data ? data.result : data;
  if (data && data.ok === false) {
    throw { type: data.error_type, description: data.description, parameters: data.parameters };
  }
  throw { type: 'NETWORK', description: "Server bilan aloqa bo'lmadi. Internetni tekshirib, qayta urinib ko'ring." };
}

function callEndpoint(name, input = {}) {
  const sl = tg && tg.Serverless;
  if (sl && typeof sl.call === 'function') {
    return new Promise((resolve, reject) => {
      try {
        sl.call(name, input, (err, result) => (err ? reject(err) : resolve(result)));
      } catch (e) {
        reject(e);
      }
    });
  }
  return fetchEndpoint(name, input);
}

function errorInfo(err) {
  const code = err?.parameters?.code ?? err?.code ?? null;
  const type = err?.type ?? null;
  const desc = err?.description ?? err?.message ?? null;
  return { code, type, desc, forbidden: type === 'ENDPOINT_ERROR' && code === 'FORBIDDEN' };
}

function humanError(err) {
  const info = errorInfo(err);
  if (info.type === 'NO_TELEGRAM') return info.desc;
  if (info.type === 'ENDPOINT_ERROR') return info.desc || "Amal bajarilmadi. Qayta urinib ko'ring.";
  return "Server bilan aloqa bo'lmadi. Internetni tekshirib, qayta urinib ko'ring.";
}

function haptic(kind) {
  try {
    if (kind === 'success') tg?.HapticFeedback?.notificationOccurred?.('success');
    else tg?.HapticFeedback?.impactOccurred?.('light');
  } catch { /* ixtiyoriy */ }
}

/* ---------- State ---------- */
const state = {
  tab: 'stats',
  stats: null,
  statsLoading: false,
  statsError: null,
  updatedAt: null,
  unread: 0,
  newOrders: 0,
  refreshing: false,
  forbidden: null,
  bootError: null,
  users: { items: [], hasMore: false, search: '', loading: false, loaded: false, error: null, loadingMore: false },
  messages: { items: [], hasMore: false, onlyUnread: false, loading: false, loaded: false, error: null, loadingMore: false, pending: new Set() },
  orders: { items: [], hasMore: false, loading: false, loaded: false, error: null, loadingMore: false, pending: new Set(), drafts: new Map() },
  send: { text: '', sending: false, error: null },
};

const els = { app: document.getElementById('app'), toast: document.getElementById('toast') };
const refs = {};

function showToast(message) {
  els.toast.textContent = message;
  els.toast.classList.add('show');
  clearTimeout(els.toastTimer);
  els.toastTimer = setTimeout(() => els.toast.classList.remove('show'), 3200);
}

/* ---------- Shell ---------- */
function setupTheme() {
  const apply = (dark) => document.documentElement.classList.toggle('dark', dark);
  if (tg) {
    if (tg.colorScheme) apply(tg.colorScheme === 'dark');
    try { tg.onEvent?.('themeChanged', () => apply(tg.colorScheme === 'dark')); } catch { /* ixtiyoriy */ }
    try { tg.ready?.(); tg.expand?.(); } catch { /* ixtiyoriy */ }
  } else {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    apply(mq.matches);
    mq.addEventListener?.('change', (e) => apply(e.matches));
  }
}

function buildShell() {
  els.app.replaceChildren();

  refs.refreshBtn = h('button', {
    class: 'icon-btn', type: 'button', 'aria-label': 'Ma\'lumotlarni yangilash', title: 'Yangilash',
    on: { click: () => refreshAll() },
  }, icon('refresh'));

  const topbar = h('header', { class: 'topbar' },
    h('div', { class: 'topbar-inner' },
      h('div', { class: 'brand' },
        h('img', { class: 'brand-mark', src: 'logo.svg', alt: '' }),
        h('div', { class: 'brand-text' },
          h('span', { class: 'brand-title', text: 'Namuna bot' }),
          h('span', { class: 'brand-sub', text: 'Admin panel' }),
        ),
      ),
      h('div', { class: 'topbar-spacer' }),
      h('span', { class: 'badge-admin', text: 'Admin' }),
      refs.refreshBtn,
    ),
  );

  refs.nav = h('nav', { class: 'nav', role: 'tablist', 'aria-label': 'Bo\'limlar' });
  refs.view = h('main', { class: 'view', id: 'view', role: 'tabpanel' });

  els.app.append(topbar, h('div', { class: 'layout' }, refs.nav, refs.view));

  refs.dialog = h('dialog', { class: 'confirm', 'aria-labelledby': 'confirm-title' });
  document.body.append(refs.dialog);
}

const TABS = [
  { id: 'stats', label: 'Umumiy', icon: 'grid' },
  { id: 'users', label: 'Foydalanuvchilar', icon: 'users' },
  { id: 'messages', label: 'Xabarlar', icon: 'inbox' },
  { id: 'orders', label: 'Buyurtmalar', icon: 'clipboard' },
  { id: 'send', label: 'Xabar yuborish', icon: 'megaphone' },
];

function renderNav() {
  if (!refs.nav) return;
  refs.nav.replaceChildren(...TABS.map((tab) => {
    const selected = state.tab === tab.id && !state.forbidden && !state.bootError;
    const children = [icon(tab.icon, 'icon'), h('span', { text: tab.label })];
    if (tab.id === 'messages' && state.unread > 0) {
      children.push(h('span', { class: 'nav-count', text: state.unread > 99 ? '99+' : String(state.unread), 'aria-label': `${state.unread} ta yangi xabar` }));
    }
    if (tab.id === 'orders' && state.newOrders > 0) {
      children.push(h('span', { class: 'nav-count', text: state.newOrders > 99 ? '99+' : String(state.newOrders), 'aria-label': `${state.newOrders} ta yangi buyurtma` }));
    }
    return h('button', {
      class: 'nav-item', type: 'button', role: 'tab', 'aria-selected': selected ? 'true' : 'false',
      on: { click: () => openTab(tab.id) },
    }, children);
  }));
  refs.nav.hidden = !!state.forbidden || !!state.bootError;
}

function openTab(tabId) {
  if (state.tab === tabId && refs.view?.dataset.tab === tabId) return;
  state.tab = tabId;
  renderNav();
  renderView();
  if (tabId === 'users' && !state.users.loaded && !state.users.loading) loadUsers({ reset: true });
  if (tabId === 'messages' && !state.messages.loaded && !state.messages.loading) loadMessages({ reset: true });
  if (tabId === 'orders' && !state.orders.loaded && !state.orders.loading) loadOrders({ reset: true });
  if (tabId === 'stats' && !state.stats && !state.statsLoading) loadStats();
}

function updateRefreshBtn() {
  if (!refs.refreshBtn) return;
  refs.refreshBtn.disabled = state.refreshing;
  refs.refreshBtn.classList.toggle('spinning', state.refreshing);
}

async function refreshAll() {
  if (state.refreshing) return;
  state.refreshing = true;
  updateRefreshBtn();
  haptic('light');
  const jobs = [loadStats()];
  if (state.users.loaded) jobs.push(loadUsers({ reset: true }));
  if (state.messages.loaded) jobs.push(loadMessages({ reset: true }));
  if (state.orders.loaded) jobs.push(loadOrders({ reset: true }));
  await Promise.all(jobs);
  state.refreshing = false;
  updateRefreshBtn();
  if (!state.statsError && !state.forbidden) showToast('Ma\'lumotlar yangilandi');
}

/* ---------- Data loaders ---------- */
async function loadStats() {
  const first = !state.stats;
  if (first) {
    state.statsLoading = true;
    if (state.tab === 'stats') renderView();
  }
  try {
    const data = await callEndpoint('adminStats');
    state.stats = data;
    state.statsError = null;
    state.updatedAt = data.generatedAt ?? null;
    state.unread = data.messages?.unread ?? 0;
    state.newOrders = data.orders?.new ?? 0;
  } catch (err) {
    const info = errorInfo(err);
    if (info.forbidden) {
      state.forbidden = info.desc || "Bu bo'lim faqat admin uchun.";
    } else if (!state.stats) {
      state.statsError = humanError(err);
    } else {
      showToast(humanError(err));
    }
  } finally {
    state.statsLoading = false;
    renderNav();
    if (state.tab === 'stats') renderView();
    updateSendHint();
  }
}

async function loadUsers({ reset = false } = {}) {
  const u = state.users;
  if (u.loading || u.loadingMore) return;
  const beforeId = reset || !u.items.length ? 0 : u.items[u.items.length - 1].id;
  if (reset) {
    u.loading = true;
    u.error = null;
  } else {
    u.loadingMore = true;
  }
  if (refs.usersList) renderUsersList();
  try {
    const data = await callEndpoint('adminUsers', { search: u.search, beforeId, limit: USERS_PAGE });
    const incoming = Array.isArray(data?.users) ? data.users : [];
    u.items = reset ? incoming : [...u.items, ...incoming];
    u.hasMore = !!data?.hasMore;
    u.loaded = true;
    u.error = null;
  } catch (err) {
    const info = errorInfo(err);
    if (info.forbidden) state.forbidden = info.desc || "Bu bo'lim faqat admin uchun.";
    else if (reset || !u.items.length) u.error = humanError(err);
    else showToast(humanError(err));
  } finally {
    u.loading = false;
    u.loadingMore = false;
    renderNav();
    if (state.forbidden) renderView();
    else if (refs.usersList) renderUsersList();
  }
}

async function loadMessages({ reset = false } = {}) {
  const m = state.messages;
  if (m.loading || m.loadingMore) return;
  const beforeId = reset || !m.items.length ? 0 : m.items[m.items.length - 1].id;
  if (reset) {
    m.loading = true;
    m.error = null;
  } else {
    m.loadingMore = true;
  }
  if (refs.messagesList) renderMessagesList();
  try {
    const data = await callEndpoint('adminMessages', { beforeId, onlyUnread: m.onlyUnread, limit: MESSAGES_PAGE });
    const incoming = Array.isArray(data?.messages) ? data.messages : [];
    m.items = reset ? incoming : [...m.items, ...incoming];
    m.hasMore = !!data?.hasMore;
    m.loaded = true;
    m.error = null;
    if (typeof data?.unreadTotal === 'number') {
      state.unread = data.unreadTotal;
      if (state.stats?.messages) state.stats.messages.unread = data.unreadTotal;
    }
  } catch (err) {
    const info = errorInfo(err);
    if (info.forbidden) state.forbidden = info.desc || "Bu bo'lim faqat admin uchun.";
    else if (reset || !m.items.length) m.error = humanError(err);
    else showToast(humanError(err));
  } finally {
    m.loading = false;
    m.loadingMore = false;
    renderNav();
    if (state.forbidden) renderView();
    else if (refs.messagesList) renderMessagesList();
  }
}

async function loadOrders({ reset = false } = {}) {
  const m = state.orders;
  if (m.loading || m.loadingMore) return;
  const beforeId = reset || !m.items.length ? 0 : m.items[m.items.length - 1].id;
  if (reset) {
    m.loading = true;
    m.error = null;
  } else {
    m.loadingMore = true;
  }
  if (refs.ordersList) renderOrdersList();
  try {
    const data = await callEndpoint('adminOrders', { beforeId, limit: MESSAGES_PAGE });
    const incoming = Array.isArray(data?.orders) ? data.orders : [];
    m.items = reset ? incoming : [...m.items, ...incoming];
    m.hasMore = !!data?.hasMore;
    m.loaded = true;
    m.error = null;
    if (typeof data?.newTotal === 'number') {
      state.newOrders = data.newTotal;
      if (state.stats?.orders) state.stats.orders.new = data.newTotal;
    }
  } catch (err) {
    const info = errorInfo(err);
    if (info.forbidden) state.forbidden = info.desc || "Bu bo'lim faqat admin uchun.";
    else if (reset || !m.items.length) m.error = humanError(err);
    else showToast(humanError(err));
  } finally {
    m.loading = false;
    m.loadingMore = false;
    renderNav();
    if (state.forbidden) renderView();
    else if (refs.ordersList) renderOrdersList();
  }
}

/* ---------- View router ---------- */
function renderView() {
  if (!refs.view) return;
  for (const key of Object.keys(refs)) {
    if (['usersList', 'usersInput', 'usersCount', 'messagesList', 'ordersList', 'chips', 'sendTextarea', 'sendCounter', 'sendBtn', 'sendError', 'sendHint'].includes(key)) {
      delete refs[key];
    }
  }
  refs.view.replaceChildren();

  if (state.forbidden) {
    refs.view.dataset.tab = 'forbidden';
    refs.view.append(forbiddenView());
    return;
  }
  if (state.bootError) {
    refs.view.dataset.tab = 'error';
    refs.view.append(errorBox(state.bootError, () => loadStats()));
    return;
  }

  refs.view.dataset.tab = state.tab;
  if (state.tab === 'stats') refs.view.append(statsView());
  else if (state.tab === 'users') refs.view.append(usersView());
  else if (state.tab === 'messages') refs.view.append(messagesView());
  else if (state.tab === 'orders') refs.view.append(ordersView());
  else if (state.tab === 'send') refs.view.append(sendView());
}

function forbiddenView() {
  return h('div', { class: 'panel forbidden' },
    icon('lock', 'icon'),
    h('h2', { text: "Ruxsat yo'q" }),
    h('p', { text: state.forbidden || "Bu sahifa faqat bot admini uchun." }),
    h('button', { class: 'btn btn-ghost', type: 'button', on: { click: () => loadStats() } }, icon('refresh', 'icon icon-sm'), 'Qayta tekshirish'),
  );
}

function errorBox(message, retry) {
  return h('div', { class: 'error-box', role: 'alert' },
    h('p', { class: 'error-title' }, icon('alert', 'icon'), 'Xatolik'),
    h('p', { text: message }),
    h('button', { class: 'btn btn-primary', type: 'button', on: { click: retry } }, icon('refresh', 'icon icon-sm'), 'Qayta urinish'),
  );
}

function emptyBox(iconName, title, text) {
  return h('div', { class: 'empty' }, icon(iconName, 'icon'), h('strong', { text: title }), h('span', { text }));
}

/* ---------- Stats view ---------- */
function statusPill(status) {
  const map = {
    queued: ['warn', 'Navbatda'],
    sending: ['warn', 'Yuborilmoqda'],
    done: ['ok', 'Yakunlandi'],
    failed: ['danger', "To'xtadi"],
  };
  const [tone, label] = map[status] ?? ['', status || '—'];
  return h('span', { class: `pill ${tone}`.trim(), text: label });
}

function statsView() {
  const head = h('div', { class: 'view-head' },
    h('div', {},
      h('h1', { class: 'view-title', text: 'Umumiy' }),
      h('p', { class: 'view-sub', text: 'Bot holati bir qarashda' }),
    ),
    state.updatedAt ? h('span', { class: 'view-sub', text: `Yangilangan: ${fmtTime(state.updatedAt)}` }) : null,
  );

  if (state.statsLoading && !state.stats) {
    return h('div', { class: 'view', style: { display: 'grid', gap: '14px' } },
      head,
      h('div', { class: 'stats-grid' }, [0, 1, 2, 3].map(() => h('div', { class: 'skeleton sk-tile' }))),
      h('div', { class: 'skeleton sk-row', style: { height: '112px' } }),
      h('span', { class: 'sr-only', text: 'Yuklanmoqda…' }),
    );
  }
  if (state.statsError) {
    return h('div', { class: 'view', style: { display: 'grid', gap: '14px' } }, head, errorBox(state.statsError, () => loadStats()));
  }
  const s = state.stats;
  if (!s) {
    return h('div', { class: 'view', style: { display: 'grid', gap: '14px' } }, head,
      h('div', { class: 'skeleton sk-tile' }));
  }

  const tiles = [
    { icon: 'users', tone: 'accent', label: 'Jami foydalanuvchilar', value: s.users?.total ?? 0 },
    { icon: 'userplus', tone: 'ok', label: "Bugun qo'shildi", value: s.users?.today ?? 0 },
    { icon: 'activity', tone: 'warn', label: 'Faol (7 kun)', value: s.users?.active7d ?? 0 },
    { icon: 'block', tone: 'danger', label: 'Bloklagan', value: s.users?.blocked ?? 0 },
  ];

  const grid = h('div', { class: 'stats-grid' }, tiles.map((t) => h('div', { class: 'stat' },
    h('div', { class: 'stat-top' },
      h('span', { class: `stat-icon ${t.tone}` }, icon(t.icon, 'icon')),
      h('span', { class: 'stat-label', text: t.label }),
    ),
    h('div', { class: 'stat-value', text: String(t.value) }),
  )));

  const mini = h('div', { class: 'mini-grid' },
    h('div', { class: 'mini' },
      h('span', { class: 'mini-label', text: 'Jami xabarlar' }),
      h('span', { class: 'mini-value', text: String(s.messages?.total ?? 0) }),
    ),
    h('div', { class: 'mini' },
      h('span', { class: 'mini-label', text: "O'qilmagan xabarlar" }),
      h('span', { class: 'mini-value', text: String(s.messages?.unread ?? 0) }),
    ),
  );

  const b = s.broadcast;
  const broadcastPanel = h('section', { class: 'panel', 'aria-label': "So'nggi ommaviy xabar" },
    h('div', { class: 'panel-head' },
      h('h2', { class: 'panel-title' }, icon('megaphone', 'icon'), "So'nggi ommaviy xabar"),
      b ? statusPill(b.status) : null,
    ),
  );
  if (!b) {
    broadcastPanel.append(
      emptyBox('megaphone', "Hali ommaviy xabar yuborilmagan", "Birinchi ommaviy xabarni «Xabar yuborish» bo'limida yuborishingiz mumkin."),
      h('div', { class: 'list-foot', style: { paddingTop: '12px' } },
        h('button', { class: 'btn btn-ghost', type: 'button', on: { click: () => openTab('send') } }, icon('send', 'icon icon-sm'), 'Xabar yuborish'),
      ),
    );
  } else {
    const total = Math.max(b.total ?? 0, 0);
    const sent = Math.max(b.sent ?? 0, 0);
    const failed = Math.max(b.failed ?? 0, 0);
    const pct = total > 0 ? Math.min(100, Math.round((sent / total) * 100)) : 0;
    broadcastPanel.append(
      h('p', { class: 'broadcast-text', text: b.text }),
      h('div', {
        class: 'progress', role: 'progressbar', 'aria-label': 'Yuborilgan xabarlar',
        'aria-valuemin': '0', 'aria-valuemax': String(total), 'aria-valuenow': String(sent),
      }, h('div', { class: 'progress-bar', style: { width: `${pct}%` } })),
      h('div', { class: 'progress-meta' },
        h('span', {}, 'Yuborildi: ', h('b', { text: String(sent) })),
        failed > 0 ? h('span', {}, 'Xato: ', h('b', { text: String(failed) })) : null,
        h('span', {}, 'Jami: ', h('b', { text: String(total) })),
        h('span', { text: `Sana: ${fmtDateTime(b.createdAt)}` }),
      ),
    );
  }

  const quick = h('section', { class: 'panel', 'aria-label': 'Tezkor amallar' },
    h('div', { class: 'panel-head' },
      h('h2', { class: 'panel-title' }, icon('send', 'icon'), 'Tezkor amallar'),
    ),
    h('div', { class: 'toolbar' },
      h('button', { class: 'btn btn-primary', type: 'button', on: { click: () => openTab('send') } }, icon('send', 'icon icon-sm'), 'Xabar yuborish'),
      h('button', { class: 'btn btn-ghost', type: 'button', on: { click: () => openTab('messages') } },
        icon('inbox', 'icon icon-sm'), state.unread > 0 ? `Xabarlar (${state.unread} yangi)` : "Xabarlarni ko'rish"),
    ),
  );

  return h('div', { class: 'view' }, head, grid, mini, broadcastPanel, quick);
}

/* ---------- Users view ---------- */
function usersView() {
  refs.usersInput = h('input', {
    type: 'search', placeholder: "Ism, username yoki ID bo'yicha qidirish",
    'aria-label': "Foydalanuvchilarni qidirish", value: state.users.search, autocomplete: 'off', enterkeyhint: 'search',
    on: {
      input: (e) => {
        state.users.search = e.target.value;
        clearTimeout(refs.usersDebounce);
        refs.usersDebounce = setTimeout(() => loadUsers({ reset: true }), 350);
      },
      keydown: (e) => {
        if (e.key === 'Enter') {
          clearTimeout(refs.usersDebounce);
          loadUsers({ reset: true });
        }
      },
    },
  });
  refs.usersList = h('div', { class: 'stack', id: 'users-list' });
  const view = h('div', { class: 'view' },
    h('div', { class: 'view-head' },
      h('div', {},
        h('h1', { class: 'view-title', text: 'Foydalanuvchilar' }),
        h('p', { class: 'view-sub', text: "Botni ishga tushirgan foydalanuvchilar" }),
      ),
    ),
    h('div', { class: 'search' }, icon('search', 'icon'), refs.usersInput),
    refs.usersList,
  );
  renderUsersList();
  return view;
}

function skeletonList(cls, count = 5) {
  return h('div', { class: 'stack', 'aria-hidden': 'true' }, Array.from({ length: count }, () => h('div', { class: `skeleton ${cls}` })));
}

function renderUsersList() {
  const u = state.users;
  if (!refs.usersList) return;
  refs.usersList.replaceChildren();

  if (u.loading && !u.items.length) {
    refs.usersList.append(skeletonList('sk-row'));
    return;
  }
  if (u.error) {
    refs.usersList.append(errorBox(u.error, () => loadUsers({ reset: true })));
    return;
  }
  if (!u.items.length) {
    refs.usersList.append(u.loaded
      ? emptyBox('users', u.search ? 'Hech narsa topilmadi' : "Hali foydalanuvchi yo'q", u.search ? "Boshqa nom yoki ID bilan qidirib ko'ring." : "Foydalanuvchilar botni ishga tushirganda shu yerda paydo bo'ladi.")
      : skeletonList('sk-row'));
    return;
  }

  const list = h('ul', { class: 'list' }, u.items.map((user) => {
    const name = fullName(user.firstName, user.lastName, user.username);
    const metaParts = [];
    if (user.username) metaParts.push(`@${user.username}`);
    metaParts.push(`ID ${user.tgId}`);
    return h('li', { class: 'user-row' },
      avatar(user.firstName, user.lastName, user.username, user.tgId),
      h('div', { class: 'user-main' },
        h('span', { class: 'user-name' }, h('span', { text: name, style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }),
          user.isBlocked ? h('span', { class: 'tag-blocked', text: 'bloklagan' }) : null),
        h('span', { class: 'user-meta', text: metaParts.join(' · ') }),
      ),
      h('div', { class: 'user-side' },
        h('span', { class: 'user-date', text: fmtDate(user.joinedAt) }),
        user.msgCount > 0 ? h('span', { class: 'user-date', text: `${user.msgCount} xabar` }) : null,
      ),
    );
  }));
  refs.usersList.append(list);

  if (u.hasMore) {
    refs.usersList.append(h('div', { class: 'list-foot' },
      h('button', {
        class: 'btn btn-ghost', type: 'button', disabled: u.loadingMore,
        on: { click: () => loadUsers({ reset: false }) },
      }, u.loadingMore ? [h('span', { class: 'spinner', 'aria-hidden': 'true' }), 'Yuklanmoqda…'] : 'Ko\'proq yuklash'),
    ));
  }
}

/* ---------- Messages view ---------- */
function messagesView() {
  refs.chips = h('div', { class: 'chips', role: 'group', 'aria-label': "Xabarlarni filtrlash" });
  refs.messagesList = h('div', { class: 'stack', id: 'messages-list' });
  const view = h('div', { class: 'view' },
    h('div', { class: 'view-head' },
      h('div', {},
        h('h1', { class: 'view-title', text: 'Xabarlar' }),
        h('p', { class: 'view-sub', text: "Foydalanuvchilardan kelgan savol va takliflar" }),
      ),
    ),
    refs.chips,
    refs.messagesList,
  );
  renderChips();
  renderMessagesList();
  return view;
}

function renderChips() {
  if (!refs.chips) return;
  const m = state.messages;
  const make = (onlyUnread, label, count) => h('button', {
    class: 'chip', type: 'button', 'aria-pressed': m.onlyUnread === onlyUnread ? 'true' : 'false',
    on: {
      click: () => {
        if (m.onlyUnread === onlyUnread) return;
        m.onlyUnread = onlyUnread;
        renderChips();
        loadMessages({ reset: true });
      },
    },
  }, label, count > 0 ? h('span', { class: 'chip-count', text: String(count) }) : null);
  refs.chips.replaceChildren(
    make(false, 'Barchasi', 0),
    make(true, "O'qilmagan", state.unread),
  );
}

function renderMessagesList() {
  const m = state.messages;
  if (!refs.messagesList) return;
  refs.messagesList.replaceChildren();

  if (m.loading && !m.items.length) {
    refs.messagesList.append(skeletonList('sk-msg', 4));
    return;
  }
  if (m.error) {
    refs.messagesList.append(errorBox(m.error, () => loadMessages({ reset: true })));
    return;
  }
  if (!m.items.length) {
    refs.messagesList.append(m.loaded
      ? emptyBox('inbox', m.onlyUnread ? "O'qilmagan xabar yo'q" : 'Hali xabar kelmagan', m.onlyUnread ? "Hamma xabarlar ko'rib chiqilgan." : "Foydalanuvchilar botga yozganda xabarlar shu yerda paydo bo'ladi.")
      : skeletonList('sk-msg', 4));
    return;
  }

  const cards = m.items.map((msg) => {
    const pending = m.pending.has(msg.id);
    const who = fullName(msg.firstName, msg.lastName, msg.username);
    const meta = [msg.username ? `@${msg.username}` : null, `ID ${msg.tgId}`].filter(Boolean).join(' · ');
    return h('article', { class: `msg-card${msg.isRead ? '' : ' unread'}` },
      h('div', { class: 'msg-head' },
        avatar(msg.firstName, msg.lastName, msg.username, msg.tgId),
        h('div', { class: 'msg-who' },
          h('span', { class: 'msg-name', text: who }),
          h('span', { class: 'msg-meta', text: meta }),
        ),
        h('time', { class: 'msg-time', datetime: msg.createdAt ?? undefined, text: fmtDateTime(msg.createdAt) }),
      ),
      h('p', { class: 'msg-text', text: msg.text }),
      h('div', { class: 'msg-foot' },
        h('span', { class: `pill ${msg.isRead ? '' : 'warn'}`.trim(), text: msg.isRead ? "O'qilgan" : 'Yangi' }),
        h('button', {
          class: 'btn btn-soft', type: 'button', disabled: pending,
          on: { click: () => toggleMessageRead(msg) },
        }, pending
          ? [h('span', { class: 'spinner', 'aria-hidden': 'true' }), 'Saqlanmoqda…']
          : [icon(msg.isRead ? 'inbox' : 'check', 'icon icon-sm'), msg.isRead ? "O'qilmagan deb belgilash" : "O'qilgan deb belgilash"]),
      ),
    );
  });

  refs.messagesList.append(h('div', { class: 'stack' }, cards));

  if (m.hasMore) {
    refs.messagesList.append(h('div', { class: 'list-foot' },
      h('button', {
        class: 'btn btn-ghost', type: 'button', disabled: m.loadingMore,
        on: { click: () => loadMessages({ reset: false }) },
      }, m.loadingMore ? [h('span', { class: 'spinner', 'aria-hidden': 'true' }), 'Yuklanmoqda…'] : "Ko'proq yuklash"),
    ));
  }
}

async function toggleMessageRead(msg) {
  const m = state.messages;
  if (m.pending.has(msg.id)) return;
  const nextRead = !msg.isRead;
  m.pending.add(msg.id);
  renderMessagesList();
  try {
    const result = await callEndpoint('adminMessageUpdate', { id: msg.id, isRead: nextRead });
    msg.isRead = nextRead;
    if (typeof result?.unreadTotal === 'number') {
      state.unread = result.unreadTotal;
      if (state.stats?.messages) state.stats.messages.unread = result.unreadTotal;
    }
    if (nextRead && m.onlyUnread) m.items = m.items.filter((item) => item.id !== msg.id);
    haptic('success');
    showToast(nextRead ? "O'qilgan deb belgilandi" : "O'qilmagan deb belgilandi");
  } catch (err) {
    const info = errorInfo(err);
    if (info.forbidden) state.forbidden = info.desc || "Bu bo'lim faqat admin uchun.";
    showToast(info.forbidden ? state.forbidden : humanError(err));
  } finally {
    m.pending.delete(msg.id);
    renderNav();
    if (state.forbidden) renderView();
    else {
      renderChips();
      renderMessagesList();
    }
  }
}

/* ---------- Orders view ---------- */
function ordersView() {
  refs.ordersList = h('div', { class: 'stack', id: 'orders-list' });
  const view = h('div', { class: 'view' },
    h('div', { class: 'view-head' },
      h('div', {},
        h('h1', { class: 'view-title', text: 'Buyurtmalar' }),
        h('p', { class: 'view-sub', text: "Foydalanuvchilar so'ragan bot va saytlar" }),
      ),
    ),
    refs.ordersList,
  );
  renderOrdersList();
  return view;
}

function aiBox(o) {
  const ai = o.ai ?? { status: 'idle', analysis: null, error: null };
  if (ai.status === 'working') {
    return h('div', { class: 'ai-box' },
      h('div', { class: 'ai-head' }, h('span', { class: 'spinner', 'aria-hidden': 'true' }), h('span', { class: 'ai-title', text: 'AI tahlil qilmoqda…' })),
    );
  }
  if (ai.status === 'failed') {
    return h('div', { class: 'ai-box ai-box-error' },
      h('div', { class: 'ai-head' }, icon('alert', 'icon icon-sm'), h('span', { class: 'ai-title', text: 'AI tahlil xatosi' })),
      h('p', { class: 'ai-text', text: ai.error || "Noma'lum xato" }),
    );
  }
  if (ai.status !== 'done' || !ai.analysis) {
    return h('div', { class: 'ai-box' },
      h('div', { class: 'ai-head' }, h('span', { class: 'ai-title', text: 'AI tahlili kutilmoqda' })),
    );
  }
  const a = ai.analysis;
  const kindLabel = a.kind === 'bot' ? 'Bot' : a.kind === 'sayt' ? 'Sayt' : 'Boshqa';
  const estimate = Number(a.estimateSom || ai.estimateSom || 0);
  return h('div', { class: 'ai-box' },
    h('div', { class: 'ai-head' },
      h('span', { class: 'ai-title', text: `AI tahlili · ${kindLabel} · ${a.title}` }),
      estimate > 0 ? h('span', { class: 'pill', text: `~${estimate.toLocaleString('en-US').replaceAll(',', ' ')} so'm` }) : null,
    ),
    a.summary ? h('p', { class: 'ai-text', text: a.summary }) : null,
    a.features?.length
      ? h('ul', { class: 'ai-list' }, a.features.map((f) => h('li', { text: f })))
      : null,
    a.plan ? h('p', { class: 'ai-text ai-plan', text: a.plan }) : null,
    a.reply ? h('p', { class: 'ai-text ai-reply', text: `Javob: ${a.reply}` }) : null,
  );
}

function orderDraft(o) {
  const drafts = state.orders.drafts;
  if (!drafts.has(o.id)) {
    drafts.set(o.id, {
      status: o.status,
      price: String(o.price ?? 0),
      isPaid: !!o.isPaid,
      resultText: o.resultText ?? '',
    });
  }
  return drafts.get(o.id);
}

function renderOrdersList() {
  const m = state.orders;
  if (!refs.ordersList) return;
  refs.ordersList.replaceChildren();

  if (m.loading && !m.items.length) {
    refs.ordersList.append(skeletonList('sk-msg', 4));
    return;
  }
  if (m.error) {
    refs.ordersList.append(errorBox(m.error, () => loadOrders({ reset: true })));
    return;
  }
  if (!m.items.length) {
    refs.ordersList.append(m.loaded
      ? emptyBox('clipboard', 'Hali buyurtma kelmagan', "Foydalanuvchi botga «menga bot yoki sayt kerak» deb yozganda, buyurtma shu yerda paydo bo'ladi.")
      : skeletonList('sk-msg', 4));
    return;
  }

  const cards = m.items.map((o) => {
    const pending = m.pending.has(o.id);
    const draft = orderDraft(o);
    const [tone, label] = ORDER_STATUS[o.status] ?? ['', o.status || '—'];
    const who = fullName(o.firstName, o.lastName, o.username);
    const meta = [o.username ? `@${o.username}` : null, `ID ${o.tgId}`].filter(Boolean).join(' · ');

    const statusSelect = h('select', {
      class: 'select', 'aria-label': `#${o.id} holati`,
      on: { change: (e) => { draft.status = e.target.value; } },
    }, Object.entries(ORDER_STATUS).map(([value, [, text]]) => h('option', { value, selected: draft.status === value }, text)));
    statusSelect.value = draft.status;

    return h('article', { class: `msg-card${o.status === 'new' ? ' unread' : ''}` },
      h('div', { class: 'msg-head' },
        avatar(o.firstName, o.lastName, o.username, o.tgId),
        h('div', { class: 'msg-who' },
          h('span', { class: 'msg-name', text: who }),
          h('span', { class: 'msg-meta', text: `${meta} · #${o.id}` }),
        ),
        h('time', { class: 'msg-time', datetime: o.createdAt ?? undefined, text: fmtDateTime(o.createdAt) }),
      ),
      h('p', { class: 'msg-text', text: o.text }),
      h('div', { class: 'msg-foot' },
        h('span', { class: `pill ${tone}`.trim(), text: label }),
        o.isPaid ? h('span', { class: 'pill ok', text: "To'langan" }) : null,
      ),
      aiBox(o),
      h('div', { class: 'order-form' },
        h('div', { class: 'order-row' },
          h('label', { class: 'order-field' },
            h('span', { class: 'field-label', text: 'Holat' }),
            statusSelect,
          ),
          h('label', { class: 'order-field' },
            h('span', { class: 'field-label', text: "Narx (so'm)" }),
            h('input', {
              class: 'input', type: 'number', min: '0', step: '1000', inputmode: 'numeric',
              value: draft.price,
              on: { input: (e) => { draft.price = e.target.value; } },
            }),
          ),
        ),
        h('label', { class: 'check-row' },
          h('input', {
            type: 'checkbox', checked: draft.isPaid,
            on: { change: (e) => { draft.isPaid = e.target.checked; } },
          }),
          "To'lov qabul qilindi",
        ),
        h('label', { class: 'order-field' },
          h('span', { class: 'field-label', text: 'Natija (foydalanuvchiga yuboriladi)' }),
          h('textarea', {
            class: 'textarea', rows: '2', maxlength: '2000',
            placeholder: 'Havola yoki izoh, masalan: tayyor bot manzili',
            on: { input: (e) => { draft.resultText = e.target.value; } },
          }, draft.resultText),
        ),
        h('div', { class: 'order-actions' },
          h('button', {
            class: 'btn btn-primary', type: 'button', disabled: pending,
            on: { click: () => saveOrder(o) },
          }, pending
            ? [h('span', { class: 'spinner', 'aria-hidden': 'true' }), 'Saqlanmoqda…']
            : [icon('check', 'icon icon-sm'), 'Saqlash']),
        ),
      ),
    );
  });

  refs.ordersList.append(h('div', { class: 'stack' }, cards));

  if (m.hasMore) {
    refs.ordersList.append(h('div', { class: 'list-foot' },
      h('button', {
        class: 'btn btn-ghost', type: 'button', disabled: m.loadingMore,
        on: { click: () => loadOrders({ reset: false }) },
      }, m.loadingMore ? [h('span', { class: 'spinner', 'aria-hidden': 'true' }), 'Yuklanmoqda…'] : "Ko'proq yuklash"),
    ));
  }
}

async function saveOrder(o) {
  const m = state.orders;
  if (m.pending.has(o.id)) return;
  const draft = orderDraft(o);
  const price = Number(draft.price);
  if (!Number.isInteger(price) || price < 0) {
    showToast("Narxni butun son qilib kiriting");
    return;
  }
  const prevStatus = o.status;
  m.pending.add(o.id);
  renderOrdersList();
  try {
    const result = await callEndpoint('adminOrderUpdate', {
      id: o.id,
      status: draft.status,
      price,
      isPaid: draft.isPaid,
      resultText: draft.resultText,
    });
    if (result?.order) Object.assign(o, result.order);
    m.drafts.delete(o.id);
    haptic('success');
    const statusChanged = draft.status !== prevStatus;
    if (statusChanged && result?.notified === false) {
      showToast("Saqlandi, lekin foydalanuvchiga xabar yuborilmadi");
    } else if (statusChanged) {
      showToast("Saqlandi va foydalanuvchiga xabar yuborildi");
    } else {
      showToast('Buyurtma saqlandi');
    }
    loadStats();
  } catch (err) {
    const info = errorInfo(err);
    if (info.forbidden) state.forbidden = info.desc || "Bu bo'lim faqat admin uchun.";
    showToast(info.forbidden ? state.forbidden : humanError(err));
  } finally {
    m.pending.delete(o.id);
    renderNav();
    if (state.forbidden) renderView();
    else if (refs.ordersList) renderOrdersList();
  }
}

/* ---------- Send view ---------- */
function sendHintText() {
  const total = state.stats?.users?.total;
  const blocked = state.stats?.users?.blocked ?? 0;
  const active = typeof total === 'number' ? Math.max(total - blocked, 0) : null;
  return active == null
    ? "Xabar bloklamagan barcha foydalanuvchilarga yuboriladi."
    : `Xabar bloklamagan barcha foydalanuvchilarga yuboriladi (${active} ta).`;
}

function updateSendState() {
  const s = state.send;
  const len = s.text.length;
  if (refs.sendCounter) {
    refs.sendCounter.textContent = `${len} / ${MAX_LEN}`;
    refs.sendCounter.classList.toggle('over', len > MAX_LEN);
  }
  if (refs.sendBtn) {
    const invalid = !s.text.trim() || len > MAX_LEN || s.sending;
    refs.sendBtn.disabled = invalid;
    refs.sendBtn.setAttribute('aria-busy', s.sending ? 'true' : 'false');
    refs.sendBtn.replaceChildren(...(s.sending
      ? [h('span', { class: 'spinner', 'aria-hidden': 'true' }), 'Yuborilmoqda…']
      : [icon('send', 'icon icon-sm'), 'Yuborish']));
  }
}

function updateSendHint() {
  if (refs.sendHint) refs.sendHint.textContent = sendHintText();
}

function sendView() {
  const s = state.send;
  refs.sendTextarea = h('textarea', {
    class: 'textarea', id: 'broadcast-text', rows: '5', maxlength: String(MAX_LEN + 200),
    placeholder: 'Masalan: Ertaga yangi funksiya ishga tushadi!', 'aria-describedby': 'broadcast-hint',
    on: {
      input: (e) => {
        s.text = e.target.value;
        if (s.error) {
          s.error = null;
          if (refs.sendError) refs.sendError.replaceChildren();
        }
        updateSendState();
      },
    },
  });
  refs.sendTextarea.value = s.text;
  refs.sendCounter = h('span', { class: 'counter', 'aria-live': 'polite' });
  refs.sendBtn = h('button', { class: 'btn btn-primary btn-block', type: 'button', on: { click: () => askConfirmSend() } });
  refs.sendError = h('div', { 'aria-live': 'assertive' });
  refs.sendHint = h('p', { class: 'hint', id: 'broadcast-hint', text: sendHintText() });

  if (s.error) {
    refs.sendError.append(h('div', { class: 'form-error', role: 'alert' }, icon('alert', 'icon icon-sm'), h('span', { text: s.error })));
  }

  const view = h('div', { class: 'view' },
    h('div', { class: 'view-head' },
      h('div', {},
        h('h1', { class: 'view-title', text: 'Xabar yuborish' }),
        h('p', { class: 'view-sub', text: 'Barcha faol foydalanuvchilarga ommaviy xabar' }),
      ),
    ),
    h('section', { class: 'panel composer' },
      h('label', { class: 'field-label', for: 'broadcast-text', text: 'Xabar matni' }),
      refs.sendTextarea,
      h('div', { class: 'composer-meta' }, refs.sendHint, refs.sendCounter),
      refs.sendError,
      refs.sendBtn,
    ),
  );
  updateSendState();
  return view;
}

function askConfirmSend() {
  const text = state.send.text.trim();
  if (!text || text.length > MAX_LEN || state.send.sending) return;
  const total = state.stats?.users?.total;
  const blocked = state.stats?.users?.blocked ?? 0;
  const active = typeof total === 'number' ? Math.max(total - blocked, 0) : null;
  const dialog = refs.dialog;
  const titleId = 'confirm-title';
  dialog.setAttribute('aria-labelledby', titleId);
  dialog.replaceChildren(
    h('div', { class: 'confirm-body' },
      h('h2', { id: titleId, text: 'Xabar yuborilsinmi?' }),
      h('p', {
        text: active == null
          ? 'Xabar bloklamagan barcha foydalanuvchilarga yuboriladi. Yuborilgan xabarni qaytarib bo\'lmaydi.'
          : `Xabar ${active} ta foydalanuvchiga yuboriladi. Yuborilgan xabarni qaytarib bo'lmaydi.`,
      }),
    ),
    h('div', { class: 'confirm-actions' },
      h('button', { class: 'btn btn-ghost', type: 'button', on: { click: () => dialog.close('cancel') }, text: 'Bekor qilish' }),
      h('button', { class: 'btn btn-primary', type: 'button', on: { click: () => dialog.close('confirm') } }, icon('send', 'icon icon-sm'), 'Ha, yuborish'),
    ),
  );
  dialog.addEventListener('close', () => {
    if (dialog.returnValue === 'confirm') submitBroadcast();
  }, { once: true });
  if (typeof dialog.showModal === 'function') dialog.showModal();
  else if (window.confirm('Xabar yuborilsinmi?')) submitBroadcast();
}

async function submitBroadcast() {
  const s = state.send;
  const text = s.text.trim();
  if (!text || text.length > MAX_LEN || s.sending) return;
  s.sending = true;
  s.error = null;
  if (refs.sendError) refs.sendError.replaceChildren();
  updateSendState();
  try {
    const result = await callEndpoint('adminBroadcast', { text });
    s.text = '';
    if (refs.sendTextarea) refs.sendTextarea.value = '';
    haptic('success');
    showToast(`Xabar navbatga qo'yildi (${result?.total ?? 0} ta foydalanuvchi)`);
    s.sending = false;
    updateSendState();
    loadStats();
  } catch (err) {
    const info = errorInfo(err);
    s.sending = false;
    if (info.forbidden) {
      state.forbidden = info.desc || "Bu bo'lim faqat admin uchun.";
      renderNav();
      renderView();
      return;
    }
    s.error = info.type === 'ENDPOINT_ERROR' ? (info.desc || 'Xabar yuborilmadi.') : humanError(err);
    if (refs.sendError) {
      refs.sendError.replaceChildren(h('div', { class: 'form-error', role: 'alert' }, icon('alert', 'icon icon-sm'), h('span', { text: s.error })));
    }
    updateSendState();
  }
}

/* ---------- Boot ---------- */
function boot() {
  setupTheme();
  buildShell();
  renderNav();
  renderView();
  updateRefreshBtn();
  loadStats();
}

boot();
