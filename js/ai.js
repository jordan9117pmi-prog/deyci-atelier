// Client for the optional AI helper (a small Cloudflare Worker that keeps the API keys).
import { db } from './db.js';
import { SPEC_FIELDS } from './garments.js';

async function cfg() { return db.getKV('ai', { url: '', pass: '', limit: 20 }); }

export async function aiReady() { const c = await cfg(); return !!c.url; }

async function call(path, body, method = 'POST') {
  const c = await cfg();
  if (!c.url) throw new Error('AI helper not set up (Settings)');
  const r = await fetch(c.url.replace(/\/$/, '') + path, {
    method, headers: { 'content-type': 'application/json', 'x-atelier-pass': c.pass || '' },
    body: method === 'POST' ? JSON.stringify(body) : undefined
  });
  const j = await r.json().catch(() => ({ error: 'Bad response' }));
  if (!r.ok || j.error) throw new Error(j.error || ('HTTP ' + r.status));
  return j;
}

export const ai = {
  // text (+ optional inspiration image) -> garment spec JSON
  spec: (text, current, fabric, image) => call('/spec', { text, current, fabric, image, schema: SPEC_FIELDS }),
  // photo of a fabric label/bolt -> fabric fields
  label: (image) => call('/label', { image }),
  // product link -> {name, image, price, width, composition, available}
  product: (url) => call('/product', { url }),
  // realistic try-on (counts against the monthly image budget)
  async tryon(person, garment, category = 'auto') {
    const c = await cfg(), month = new Date().toISOString().slice(0, 7);
    const used = await db.getKV('imgcount', { month, n: 0 });
    const n = used.month === month ? used.n : 0;
    if (n >= (c.limit || 20)) throw new Error(`Monthly limit reached (${n}/${c.limit || 20}). Change it in Settings.`);
    const r = await call('/tryon', { person, garment, category });
    await db.setKV('imgcount', { month, n: n + 1 });
    return r;
  },
  async usage() { const c = await cfg(), month = new Date().toISOString().slice(0, 7), u = await db.getKV('imgcount', { month, n: 0 }); return { n: u.month === month ? u.n : 0, limit: c.limit || 20 }; },
  cfg, save: (c) => db.setKV('ai', c)
};
