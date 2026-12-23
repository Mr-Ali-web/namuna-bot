// Telegram Mini App initData extraction and HMAC verification.
import crypto from 'node:crypto';

export function extractInitData(headers) {
  const auth = String(headers['authorization'] ?? '');
  const match = auth.match(/^TMA\s+(.+)$/i);
  if (match) {
    const token = match[1].trim();
    const decoded = Buffer.from(token, 'base64').toString('utf8');
    return decoded.includes('hash=') ? decoded : token;
  }
  const header = headers['x-telegram-init-data'];
  return header ? String(header) : null;
}

export function verifyInitData(raw, botToken) {
  if (!raw || !botToken) return null;
  let params;
  try { params = new URLSearchParams(raw); } catch { return null; }
  const hash = params.get('hash');
  if (!hash) return null;
  const pairs = [];
  for (const [key, value] of params) {
    if (key !== 'hash') pairs.push(`${key}=${value}`);
  }
  pairs.sort();
  const secret = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  const computed = crypto.createHmac('sha256', secret).update(pairs.join('\n')).digest();
  const expected = Buffer.from(hash, 'hex');
  if (computed.length !== expected.length || !crypto.timingSafeEqual(computed, expected)) return null;

  const initData = {};
  for (const [key, value] of params) {
    if (key === 'user' || key === 'receiver' || key === 'chat') {
      try { initData[key] = JSON.parse(value); } catch { initData[key] = value; }
    } else {
      initData[key] = value;
    }
  }
  return initData;
}
