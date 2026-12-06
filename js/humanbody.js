// Realistic human body for the Basic avatar and the measurement hologram.
// Base mesh, shape targets and weights: MakeHuman (makehumancommunity.org), released as CC0.
// We stretch it to her heights (knee, crotch, hip, waist, bust, neck, top of head) and then
// reshape each slice so the tape measurements match hers.
import * as THREE from 'three';

let base = null;
export async function loadBase() {
  if (base) return base;
  const buf = await (await fetch('avatar/body.bin')).arrayBuffer();
  const dv = new DataView(buf), hl = dv.getUint32(0, true);
  const hdr = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl)));
  let o = 4 + hl;
  const pos = new Float32Array(buf, o, hdr.n * 3); o += hdr.n * 12;
  const idx = new Uint16Array(buf, o, hdr.t * 3); o += hdr.t * 6;
  const part = new Uint8Array(buf, o, hdr.n); o += hdr.n;
  const aw = hdr.aw ? new Uint8Array(buf, o, hdr.n) : null;
  base = { ...hdr, pos, idx, part, aw };
  return base;
}

const smooth = t => t * t * (3 - 2 * t);
function interp(knots, y) { // knots sorted by y: [y, ...values]; smooth between knots
  if (y <= knots[0][0]) return knots[0].slice(1);
  const last = knots[knots.length - 1]; if (y >= last[0]) return last.slice(1);
  for (let i = 1; i < knots.length; i++) if (y <= knots[i][0]) {
    const a = knots[i - 1], b = knots[i], t = smooth((y - a[0]) / (b[0] - a[0] || 1));
    return a.slice(1).map((v, k) => v + (b[k + 1] - v) * t);
  }
}
function hull(pts) {
  if (pts.length < 3) return pts;
  pts = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const p of pts) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}
const perim = h => { let s = 0; for (let i = 0; i < h.length; i++) { const a = h[i], b = h[(i + 1) % h.length]; s += Math.hypot(a[0] - b[0], a[1] - b[1]); } return s; };
// cross-section of the mesh at height y, only triangles whose vertices pass ok(part)
function slice(P, idx, part, y, ok) {
  const out = [];
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2];
    if (!ok(part[a]) || !ok(part[b]) || !ok(part[c])) continue;
    const v = [a, b, c];
    for (let i = 0; i < 3; i++) {
      const p = v[i], q = v[(i + 1) % 3], py = P[p * 3 + 1], qy = P[q * 3 + 1];
      if ((py - y) * (qy - y) < 0) { const f = (y - py) / (qy - py); out.push([P[p * 3] + (P[q * 3] - P[p * 3]) * f, P[p * 3 + 2] + (P[q * 3 + 2] - P[p * 3 + 2]) * f]); }
    }
  }
  return out;
}
const TORSO = k => k === 0 || k === 3 || k === 4, LLEG = k => k === 3;

// Let the arms hang close to the body with a small gap at the hips and thighs, whatever her girths
function hangArms(P, bs, n, shY, shX, yMax, H) {
  for (const sgn of [1, -1]) {
    // natural arm length: fingertips hang at about 38.5 % of her height
    let minY = Infinity; for (let i = 0; i < n; i++) if (bs.aw[i] > 200 && P[i * 3] * sgn > 0 && P[i * 3 + 1] < minY) minY = P[i * 3 + 1];
    const hand = [0, 0, 0]; let hc = 0;
    for (let i = 0; i < n; i++) if (bs.aw[i] > 200 && P[i * 3] * sgn > 0 && P[i * 3 + 1] < minY + 8) { hand[0] += P[i * 3]; hand[1] += P[i * 3 + 1]; hand[2] += P[i * 3 + 2]; hc++; }
    if (hc) {
      const S = [sgn * shX, shY, hand[2] / hc - 4], u = [hand[0] / hc - S[0], hand[1] / hc - S[1], hand[2] / hc - S[2]], ul = Math.hypot(...u); u.forEach((v, k) => u[k] = v / ul);
      const k = Math.min(1.3, Math.max(1, (shY - 0.385 * H) / (shY - minY)));
      for (let i = 0; i < n; i++) {
        const w = bs.aw[i] / 255; if (!w || P[i * 3] * sgn <= 0) continue;
        const t = (P[i * 3] - S[0]) * u[0] + (P[i * 3 + 1] - S[1]) * u[1] + (P[i * 3 + 2] - S[2]) * u[2]; if (t <= 0) continue;
        for (let c = 0; c < 3; c++) P[i * 3 + c] += w * (k - 1) * t * u[c];
      }
    }
    const outer = new Map(), inner = new Map();
    for (let i = 0; i < n; i++) {
      const x = P[i * 3] * sgn, y = Math.round(P[i * 3 + 1]); if (x <= 0 || y > yMax) continue;
      const w = bs.aw[i];
      if (w === 0 && bs.part[i] !== 1 && bs.part[i] !== 2) { if (!(outer.get(y) >= x)) outer.set(y, x); }
      else if (w > 200) { if (!(inner.get(y) <= x)) inner.set(y, x); }
    }
    let phi = -0.15;
    for (const [y, xi] of inner) { const xo = outer.get(y); if (xo === undefined) continue; const d = shY - y; if (d < 10) continue; phi = Math.max(phi, (2.2 - (xi - xo)) / d); }
    phi = Math.min(phi, 0.14);
    const c = Math.cos(-sgn * phi), s = Math.sin(-sgn * phi), px = sgn * shX;
    for (let i = 0; i < n; i++) {
      const w = bs.aw[i] / 255; if (!w || P[i * 3] * sgn <= 0) continue;
      const x = P[i * 3] - px, y = P[i * 3 + 1] - shY;
      P[i * 3] += w * (x * c + y * s - x); P[i * 3 + 1] += w * (-x * s + y * c - y);
    }
  }
}

// Returns { geometry, rings, top }. B = bodyModel(m): landmarks in cm.
export function shapeBody(bs, B) {
  const { m, L } = B, H = m.height, n = bs.n, b = bs.L, P = new Float32Array(bs.pos.length);
  // 1. heights: map the base landmarks onto hers
  const underbustB = b.waist + (b.bust - b.waist) * 0.62;
  const vk = [[0, 0], [b.ankle, b.ankle * H], [b.knee, L.knee], [b.crotch, L.crotch], [b.hip, L.hip], [b.waist, L.W], [underbustB, L.underbust], [b.bust, L.bust], [b.neck, L.neck], [1, H]];
  for (let i = 1; i < vk.length; i++) if (vk[i][1] <= vk[i - 1][1] + 0.5) vk[i][1] = vk[i - 1][1] + 0.5;
  const mapY = y => { for (let i = 1; i < vk.length; i++) if (y <= vk[i][0]) { const a = vk[i - 1], c = vk[i]; return a[1] + (c[1] - a[1]) * (y - a[0]) / (c[0] - a[0]); } return H; };
  for (let i = 0; i < n; i++) { P[i * 3] = bs.pos[i * 3] * H; P[i * 3 + 1] = mapY(bs.pos[i * 3 + 1]); P[i * 3 + 2] = bs.pos[i * 3 + 2] * H; }
  // 2. girths: measure slices and scale them to her numbers
  const fitT = (y, C) => { const s = slice(P, bs.idx, bs.part, y, TORSO), h = hull(s); const c = perim(h); const cz = s.reduce((a, p) => a + p[1], 0) / (s.length || 1); return [y, c > 5 ? THREE.MathUtils.clamp(C / c, 0.6, 1.6) : 1, cz]; };
  const tk = [fitT(L.hip, m.hip), fitT(L.W, m.waist), fitT(L.underbust, m.underbust), fitT(L.bust, m.bust)];
  const torsoK = [[L.crotch - 2, tk[0][1], tk[0][2]], ...tk, [L.armpit, (tk[3][1] + 1) / 2, tk[3][2]], [L.shoulder, 1, tk[3][2]]];
  const legC = y => { const s = slice(P, bs.idx, bs.part, y, LLEG); const h = hull(s); return { c: perim(h), cx: s.reduce((a, p) => a + p[0], 0) / (s.length || 1), cz: s.reduce((a, p) => a + p[1], 0) / (s.length || 1) }; };
  const thighY = L.crotch - 4, calfY = L.knee - (L.knee - 12) * 0.3, ankleY = 12;
  const lf = (y, C) => { const r = legC(y); return [y, r.c > 5 ? THREE.MathUtils.clamp(C / r.c, 0.6, 1.6) : 1, r.cx, r.cz]; };
  const lt = lf(thighY, m.thigh), lc = lf(calfY, m.calf), la = lf(ankleY, m.ankle), lkn = legC(L.knee);
  const legK = [[4, 1, la[2], la[3]], la, lc, [L.knee, (lc[1] + lt[1]) / 2, lkn.cx, lkn.cz], lt, [L.crotch + 1, tk[0][1], lt[2], lt[3]]];
  // shoulders: match her cross-shoulder width (tip to tip), arms move with them
  const jx = Math.abs(bs.joints['l-shoulder'][0]) * H, fs = THREE.MathUtils.clamp(m.shoulder / (2 * jx + 6), 0.78, 1.18);
  const shK = [[L.bust, 1], [L.armpit, fs], [L.shoulder + 2, fs], [L.neck + 1, 1]];
  for (let i = 0; i < n; i++) {
    const k = bs.part[i], y = P[i * 3 + 1];
    if (k === 0 && y > L.bust) P[i * 3] *= interp(shK, y)[0];
    else if (k === 1 || k === 2) P[i * 3] -= Math.sign(P[i * 3]) * jx * (1 - fs);
  }
  for (let i = 0; i < n; i++) {
    const k = bs.part[i], y = P[i * 3 + 1];
    let x = P[i * 3], z = P[i * 3 + 2];
    if (k === 3 || k === 4 || (k === 0 && y < L.crotch + 1)) {
      if (y < L.crotch + 1) { const [f, cx, cz] = interp(legK, y), sx = x >= 0 ? cx : -cx; const blend = k === 0 ? 0.5 : 1; const ff = 1 + (f - 1) * blend; x = sx + (x - sx) * ff; z = cz + (z - cz) * ff; }
      else { const [f, cz] = interp(torsoK, y); x *= f; z = cz + (z - cz) * f; }
    } else if (k === 0) {
      const [f, cz] = interp(torsoK, y); x *= f; z = cz + (z - cz) * f;
    }
    P[i * 3] = x; P[i * 3 + 2] = z;
  }
  if (bs.aw) hangArms(P, bs, n, mapY(bs.joints["l-shoulder"][1]), jx * fs, L.W - 2, H);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(bs.idx), 1));
  g.computeVertexNormals();
  // 3. tape lines for the ribbons, taken from the final shape
  const ring = (key, label, y, ok, C, vKey, vLabel) => { const h = hull(slice(P, bs.idx, bs.part, y, ok)); return { key, label, y, pts: h, C, vKey, vLabel }; };
  const rings = [
    ring('bust', 'Bust', L.bust, TORSO, m.bust),
    ring('waist', 'Waist', L.W, TORSO, m.waist, 'backLength', 'Centre back length'),
    ring('hip', 'Hip', L.hip, TORSO, m.hip, 'hipDepth', 'Hip depth'),
    ring('thigh', 'Thigh', thighY, LLEG, m.thigh),
    ring('calf', 'Calf', calfY, LLEG, m.calf)
  ];
  return { geometry: g, rings, top: H };
}
