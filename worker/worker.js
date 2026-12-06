// Atelier AI helper: a Cloudflare Worker that keeps the API keys out of the app.
// Secrets (set with `wrangler secret put NAME`): ANTHROPIC_API_KEY, FAL_KEY, PASSCODE
// Optional vars: ALLOWED_ORIGIN (e.g. https://jordan9117pmi-prog.github.io), TEXT_MODEL, VISION_MODEL

const TEXT_MODEL = 'claude-haiku-5-5';
const VISION_MODEL = 'claude-sonnet-5-5';

export default {
  async fetch(req, env) {
    const origin = env.ALLOWED_ORIGIN || '*';
    const cors = { 'access-control-allow-origin': origin, 'access-control-allow-headers': 'content-type,x-atelier-pass', 'access-control-allow-methods': 'GET,POST,OPTIONS' };
    const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json', ...cors } });
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    if (!env.PASSCODE || req.headers.get('x-atelier-pass') !== env.PASSCODE) return json({ error: 'Wrong passcode' }, 401);
    const path = new URL(req.url).pathname;
    try {
      if (path === '/ping') return json({ ok: true });
      const body = req.method === 'POST' ? await req.json() : {};
      if (path === '/spec') return json({ spec: await spec(env, body) });
      if (path === '/label') return json(await label(env, body));
      if (path === '/product') return json(await product(body.url));
      if (path === '/tryon') return json(await tryon(env, body));
      return json({ error: 'Not found' }, 404);
    } catch (e) { return json({ error: e.message || String(e) }, 500); }
  }
};

function imageBlock(dataUrl) {
  const m = /^data:(image\/[a-z]+);base64,(.+)$/.exec(dataUrl || '');
  return m ? { type: 'image', source: { type: 'base64', media_type: m[1], data: m[2] } } : null;
}

async function claude(env, model, system, content, maxTokens = 800) {
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model, max_tokens: maxTokens, system, messages: [{ role: 'user', content }] })
  });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error?.message || 'Claude error');
  const text = j.content.map(c => c.text || '').join('');
  const s = text.indexOf('{'), e = text.lastIndexOf('}');
  if (s < 0) throw new Error('No JSON in answer');
  return JSON.parse(text.slice(s, e + 1));
}

async function spec(env, { text, current, fabric, image, schema }) {
  const img = imageBlock(image);
  const system = `You design sewing projects for a beginner who sews skirts and dresses on a Brother LX27NT.
Turn the request into ONE garment spec. Only "skirt" or "dress" are possible; map anything else to the closest skirt or dress.
Lengths are cm from the natural waist to the hem (mini ~40, knee ~58, midi ~75, maxi ~96).
Prefer beginner-friendly choices when the request is vague. If a current design is given, change only what the request asks.
Answer with JSON only, exactly this shape: ${schema}`;
  const content = [];
  if (img) content.push(img);
  content.push({ type: 'text', text: `Request: ${text || '(copy the garment in the picture)'}\nCurrent design: ${current ? JSON.stringify(current) : 'none'}\nFabric: ${fabric ? JSON.stringify(fabric) : 'not chosen'}` });
  return claude(env, img ? (env.VISION_MODEL || VISION_MODEL) : (env.TEXT_MODEL || TEXT_MODEL), system, content);
}

async function label(env, { image }) {
  const img = imageBlock(image); if (!img) throw new Error('No image');
  return claude(env, env.VISION_MODEL || VISION_MODEL,
    'Read this fabric bolt label or shop tag. Answer JSON only: {"name":"","price":"number per metre, no $","width":"cm number","composition":"","kind":"woven|knit","weight":"light|medium|heavy|sheer"}. Use empty strings for anything you cannot read.',
    [img, { type: 'text', text: 'Read the label.' }], 300);
}

// Reads ONE product page on request (no crawling). Returns public product info.
async function product(url) {
  const u = new URL(url);
  if (u.protocol !== 'https:') throw new Error('Use an https link');
  const r = await fetch(u.toString(), { headers: { 'user-agent': 'Mozilla/5.0 (compatible; AtelierHelper/1.0)', 'accept': 'text/html' } });
  if (r.status === 404) return { available: false };
  const html = await r.text();
  const meta = (p) => (html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${p}["'][^>]+content=["']([^"']+)`, 'i')) || [])[1];
  const out = { name: decode(meta('og:title') || (html.match(/<title>([^<]+)/i) || [])[1] || '') };
  out.price = meta('product:price:amount') || (html.match(/"price"\s*:\s*"?([\d.]+)/) || [])[1] || '';
  const avail = (html.match(/"availability"\s*:\s*"([^"]+)"/) || [])[1] || meta('product:availability') || '';
  out.available = /OutOfStock|SoldOut|Discontinued/i.test(avail) ? false : /InStock|LimitedAvailability|in stock/i.test(avail) ? true : null;
  const w = out.name.match(/(\d{2,3})\s*cm/i); if (w) out.width = +w[1];
  const comp = html.match(/(\d{1,3}%\s*[A-Za-z]+(?:[\s,/]+\d{1,3}%\s*[A-Za-z]+)*)/); if (comp) out.composition = comp[1];
  const img = meta('og:image');
  if (img) { try { out.image = await toDataUrl(new URL(img, u).toString()); } catch (e) { } }
  return out;
}

async function tryon(env, { person, garment, category }) {
  const r = await fetch('https://fal.run/fal-ai/fashn/tryon/v1.6', {
    method: 'POST',
    headers: { authorization: `Key ${env.FAL_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({ model_image: person, garment_image: garment, category: category || 'auto', mode: 'balanced', output_format: 'jpeg' })
  });
  const j = await r.json();
  if (!r.ok) throw new Error(j.detail?.[0]?.msg || j.detail || 'Try-on error');
  const url = j.images?.[0]?.url; if (!url) throw new Error('No image returned');
  return { image: await toDataUrl(url) };
}

async function toDataUrl(url) {
  const r = await fetch(url); if (!r.ok) throw new Error('Image fetch failed');
  const buf = new Uint8Array(await r.arrayBuffer());
  let s = ''; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return `data:${r.headers.get('content-type') || 'image/jpeg'};base64,${btoa(s)}`;
}

function decode(s) { return s.replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/\s+\|.*$/, '').trim(); }
