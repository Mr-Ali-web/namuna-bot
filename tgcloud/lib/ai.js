import { fetch } from 'sdk';

export const DEFAULT_AI_MODEL = 'gpt-4o-mini';
const API_URL = 'https://api.openai.com/v1/chat/completions';
const MAX_PROMPT_TEXT = 4000;

const SYSTEM_PROMPT = [
  'Sen "Namuna bot" loyihasidagi tahlilchisan. Foydalanuvchi Telegram boti yoki veb-sayt kerakligini yozadi.',
  'Buyurtmani tahlil qilib, xomaki texnik taklif tayyorlaysan. Kod yozma, faqat taklif ber.',
  'Faqat JSON qaytar, sxema:',
  '{',
  '  "kind": "bot" | "sayt" | "boshqa",',
  '  "title": "qisqa nom, 3-8 so\'z",',
  '  "summary": "nima qilinadi, 2-4 gap",',
  '  "features": ["asosiy funksiya 1", "..."],',
  '  "estimateSom": butun son (so\'mdagi taxminiy narx; oddiy bot/sayt 150000-500000, murakkab loyiha 500000-3000000),',
  '  "plan": "qadamlar: 1) ... 2) ... 3) ...",',
  '  "reply": "foydalanuvchiga qisqa javob: nima tushunildi va nima aniqlashtirish kerak"',
  '}',
  'Agar buyurtma juda noaniq bo\'lsa, kind "boshqa", estimateSom 0 va reply da aniqlashtiruvchi savollar yoz.',
  'Barcha matnlar o\'zbek tilida (lotin yozuvida) bo\'lsin.',
].join('\n');

function env(name) {
  return typeof process !== 'undefined' ? process.env[name] : undefined;
}

export function apiKey() {
  return env('OPENAI_API_KEY') || '';
}

export function aiConfigured() {
  return apiKey().length > 0;
}

export function aiModel() {
  return env('OPENAI_MODEL') || DEFAULT_AI_MODEL;
}

function clip(value, max) {
  return String(value ?? '').trim().slice(0, max);
}

export function normalizeAnalysis(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const kind = ['bot', 'sayt', 'boshqa'].includes(src.kind) ? src.kind : 'boshqa';
  let estimateSom = Number(src.estimateSom ?? src.estimate_som ?? 0);
  if (!Number.isFinite(estimateSom) || estimateSom < 0) estimateSom = 0;
  estimateSom = Math.min(Math.round(estimateSom), 1_000_000_000);
  const features = Array.isArray(src.features)
    ? src.features.filter((f) => typeof f === 'string' && f.trim()).slice(0, 12).map((f) => clip(f, 200))
    : [];
  return {
    kind,
    title: clip(src.title, 160) || 'Loyiha',
    summary: clip(src.summary, 1200),
    features,
    estimateSom,
    plan: clip(src.plan, 2000),
    reply: clip(src.reply, 1200),
  };
}

export async function analyzeOrderText(text) {
  const key = apiKey();
  if (!key) throw new Error('OPENAI_API_KEY is not set');

  const res = await fetch(API_URL, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({
      model: aiModel(),
      temperature: 0.3,
      max_tokens: 1200,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: `Buyurtma:\n${String(text ?? '').slice(0, MAX_PROMPT_TEXT)}` },
      ],
    }),
    signal: AbortSignal.timeout(45000),
  });

  if (!res.ok) {
    let detail = '';
    try {
      const body = await res.json();
      detail = body?.error?.message ?? '';
    } catch { /* not JSON */ }
    const err = new Error(`OpenAI ${res.status}${detail ? `: ${clip(detail, 200)}` : ''}`);
    err.status = res.status;
    throw err;
  }

  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content;
  if (!content) throw new Error('OpenAI bo\'sh javob qaytardi');
  let raw;
  try {
    raw = JSON.parse(content);
  } catch {
    throw new Error('OpenAI javobi JSON emas');
  }
  return {
    analysis: normalizeAnalysis(raw),
    model: clip(data?.model, 80) || aiModel(),
  };
}
