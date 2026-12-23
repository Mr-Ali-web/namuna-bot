const TASHKENT_OFFSET_MS = 5 * 60 * 60 * 1000;

export function esc(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

// O'zbekiston (UTC+5) vaqti bo'yicha kun boshi.
export function startOfTashkentDay(now = Date.now()) {
  const shifted = now + TASHKENT_OFFSET_MS;
  const dayStart = Math.floor(shifted / 86400000) * 86400000;
  return new Date(dayStart - TASHKENT_OFFSET_MS);
}

export function toDate(value) {
  if (value instanceof Date) return value;
  if (typeof value === 'number') return new Date(value * 1000);
  if (typeof value === 'string') return new Date(value);
  return null;
}

export function toIso(value) {
  const d = toDate(value);
  return d && !Number.isNaN(d.getTime()) ? d.toISOString() : null;
}

export function fullName(firstName, lastName) {
  const name = [firstName, lastName].filter(Boolean).join(' ').trim();
  return name || 'Ismsiz';
}

const MONTHS_UZ = ['yan', 'fev', 'mar', 'apr', 'may', 'iyun', 'iyul', 'avg', 'sen', 'okt', 'noy', 'dek'];
const DATE_FMT = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Tashkent', day: '2-digit', month: '2-digit', year: 'numeric',
});

export function displayDate(value) {
  const d = toDate(value);
  if (!d || Number.isNaN(d.getTime())) return '';
  const parts = {};
  for (const part of DATE_FMT.formatToParts(d)) parts[part.type] = part.value;
  return `${Number(parts.day)} ${MONTHS_UZ[Number(parts.month) - 1]} ${parts.year}`;
}
