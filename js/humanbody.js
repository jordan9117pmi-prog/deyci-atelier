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

const smooth = t => t * t * (3 - 2 * t), TAU = Math.PI * 2;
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

// Arms to her numbers: bicep and wrist girth, then length from the shoulder to the wrist bone.
// Then let them hang close to the body with a small gap at the hips and thighs.
function hangArms(P, bs, n, shY, shX, yMax, H, m) {
  const fit = {};
  for (const sgn of [1, -1]) {
    let minY = Infinity; for (let i = 0; i < n; i++) if (bs.aw[i] > 200 && P[i * 3] * sgn > 0 && P[i * 3 + 1] < minY) minY = P[i * 3 + 1];
    const hand = [0, 0, 0]; let hc = 0;
    for (let i = 0; i < n; i++) if (bs.aw[i] > 200 && P[i * 3] * sgn > 0 && P[i * 3 + 1] < minY + 8) { hand[0] += P[i * 3]; hand[1] += P[i * 3 + 1]; hand[2] += P[i * 3 + 2]; hc++; }
    if (hc) {
      const S = [sgn * shX, shY, hand[2] / hc - 4], u = [hand[0] / hc - S[0], hand[1] / hc - S[1], hand[2] / hc - S[2]], ul = Math.hypot(...u); u.forEach((v, k) => u[k] = v / ul);
      // two directions across the arm, for girths
      const e1 = [u[1], -u[0], 0], l1 = Math.hypot(...e1); e1.forEach((v, k) => e1[k] = v / l1);
      const e2 = [u[1] * e1[2] - u[2] * e1[1], u[2] * e1[0] - u[0] * e1[2], u[0] * e1[1] - u[1] * e1[0]];
      const T = new Float32Array(n); let tip = 0;
      for (let i = 0; i < n; i++) { if (!bs.aw[i] || P[i * 3] * sgn <= 0) continue; T[i] = (P[i * 3] - S[0]) * u[0] + (P[i * 3 + 1] - S[1]) * u[1] + (P[i * 3 + 2] - S[2]) * u[2]; if (bs.aw[i] > 200 && T[i] > tip) tip = T[i]; }
      const wristT = tip - 0.105 * H; // the hand is about a tenth of her height
      const girth = t0 => { const pts = []; for (let i = 0; i < n; i++) { if (bs.aw[i] < 230 || P[i * 3] * sgn <= 0 || Math.abs(T[i] - t0) > 1.2) continue; const r = [P[i * 3] - S[0] - T[i] * u[0], P[i * 3 + 1] - S[1] - T[i] * u[1], P[i * 3 + 2] - S[2] - T[i] * u[2]]; pts.push([r[0] * e1[0] + r[1] * e1[1] + r[2] * e1[2], r[0] * e2[0] + r[1] * e2[1] + r[2] * e2[2]]); } return perim(hull(pts)); };
      const cb = girth(wristT * 0.3), cw = girth(wristT - 1);
      const fb = cb > 5 ? THREE.MathUtils.clamp(m.upperArm / cb, 0.65, 1.5) : 1, fw = cw > 4 ? THREE.MathUtils.clamp(m.wrist / cw, 0.65, 1.5) : 1;
      const gk = [[0.05, 1], [0.2, fb], [0.42, fb], [0.6, (fb + fw) / 2], [0.92, fw], [1.0, fw], [1.1, 1]].map(([a, f]) => [a * wristT, f]);
      // arm length: shoulder tip to wrist bone = her arm length; the hand moves along without stretching
      // calibrated so a 58 cm bent-arm measurement puts the fingertips at about 38 % of her height, the usual proportion
      const k = THREE.MathUtils.clamp(0.715 * m.armLength / wristT, 0.95, 1.7);
      fit[sgn] = { bicep: cb * fb, wrist: cw * fw, len: wristT * k };
      for (let i = 0; i < n; i++) {
        const w = bs.aw[i] / 255; if (!w || P[i * 3] * sgn <= 0) continue;
        const t = T[i]; if (t <= 0) continue;
        const f = 1 + (interp(gk, t)[0] - 1) * w, ax = [S[0] + t * u[0], S[1] + t * u[1], S[2] + t * u[2]];
        for (let c = 0; c < 3; c++) P[i * 3 + c] = ax[c] + (P[i * 3 + c] - ax[c]) * f + w * (k - 1) * Math.min(t, wristT) * u[c];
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
  return fit;
}

// Plain white bra and briefs, cut from the body surface and lifted a few millimetres off the skin.
function underwear(P, bs, g, L, m) {
  const n = bs.n, idx = bs.idx, part = bs.part;
  let czB = 0, cnt = 0; for (let i = 0; i < n; i++) if (part[i] === 0 && Math.abs(P[i * 3 + 1] - L.bust) < 1.5) { czB += P[i * 3 + 2]; cnt++; } czB /= cnt || 1;
  let apx = 8, apz = -1e9; for (let i = 0; i < n; i++) if (part[i] === 0 && P[i * 3] > 2 && Math.abs(P[i * 3 + 1] - L.bust) < 3 && P[i * 3 + 2] > apz) { apz = P[i * 3 + 2]; apx = P[i * 3]; }
  const ub = L.underbust, cupTop = L.bust + Math.max(4, (L.bust - ub) * 0.85), strapX = Math.max(apx + 1.5, (m.shoulder / 2 + m.neck / 6 + 1) / 2);
  const cyc = (ub - 1 + cupTop) / 2, ry = (cupTop - ub + 1) / 2 + 0.3, rx = Math.max(6.5, apx + 0.5);
  // fields in cm: positive = covered
  const bra = (x, y, z) => {
    const ax = Math.abs(x);
    const band = Math.min(y - (ub - 2.4), (ub + 1.2) - y);
    const e = Math.hypot((ax - apx) / rx, (y - cyc) / ry), cup = Math.min((1 - e) * Math.min(rx, ry), z - czB + 2.5);
    const gore = Math.min(2.2 - ax, cyc + 1 - y, z - czB + 2.5, y - ub + 3); // centre front between the cups
    return Math.max(band, cup, gore);
  };
  const top = L.hip + (L.W - L.hip) * 0.4, hy = L.crotch;
  const panty = (x, y, z) => { // a classic brief: high on the outside of the hip, narrow at the crotch
    const ax = Math.abs(x), front = THREE.MathUtils.clamp((z - czB) / 8 + 0.5, 0, 1);
    const leg = hy - 1.5 + THREE.MathUtils.smoothstep(ax, 2.5, 12.5) * (top - 2.5 - hy) * (0.55 + 0.45 * front);
    return Math.min(top - y, y - leg);
  };
  // the fabric does not follow small bumps of the skin: smooth the surface under it (Taubin, keeps the volume)
  const nb = Array.from({ length: n }, () => new Set());
  for (let t = 0; t < idx.length; t += 3) for (let k = 0; k < 3; k++) { const a = idx[t + k], b = idx[t + (k + 1) % 3]; nb[a].add(b); nb[b].add(a); }
  const smoothOf = (fn, iters) => {
    const S = Float32Array.from(P), on = [];
    for (let i = 0; i < n; i++) if (part[i] !== 1 && part[i] !== 2 && fn(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]) > -3) on.push(i);
    const T = new Float32Array(S.length);
    for (let it = 0; it < iters * 2; it++) {
      const lam = it % 2 ? -0.53 : 0.5;
      for (const i of on) { const ns = nb[i]; let sx = 0, sy = 0, sz = 0; for (const j of ns) { sx += S[j * 3]; sy += S[j * 3 + 1]; sz += S[j * 3 + 2]; } const c = ns.size || 1; T[i * 3] = S[i * 3] + lam * (sx / c - S[i * 3]); T[i * 3 + 1] = S[i * 3 + 1] + lam * (sy / c - S[i * 3 + 1]); T[i * 3 + 2] = S[i * 3 + 2] + lam * (sz / c - S[i * 3 + 2]); }
      for (const i of on) { S[i * 3] = T[i * 3]; S[i * 3 + 1] = T[i * 3 + 1]; S[i * 3 + 2] = T[i * 3 + 2]; }
    }
    for (const i of on) for (let c = 0; c < 3; c++) P[i * 3 + c] = S[i * 3 + c]; // the skin under the fabric is smoothed too, so nothing pokes through
  };
  // flatten the nipples: a cup is a smooth dome
  for (const sgn of [1, -1]) {
    let ai = -1, az = -1e9; for (let i = 0; i < n; i++) if (part[i] === 0 && P[i * 3] * sgn > 2 && Math.abs(P[i * 3 + 1] - L.bust) < 3 && P[i * 3 + 2] > az) { az = P[i * 3 + 2]; ai = i; }
    if (ai < 0) continue;
    const loc = []; for (let i = 0; i < n; i++) { const d = Math.hypot(P[i * 3] - P[ai * 3], P[i * 3 + 1] - P[ai * 3 + 1], P[i * 3 + 2] - P[ai * 3 + 2]); if (d < 3.5) loc.push(i); }
    for (let it = 0; it < 12; it++) for (const i of loc) { const ns = nb[i]; let sx = 0, sy = 0, sz = 0; for (const j of ns) { sx += P[j * 3]; sy += P[j * 3 + 1]; sz += P[j * 3 + 2]; } const c = ns.size || 1; P[i * 3] += 0.5 * (sx / c - P[i * 3]); P[i * 3 + 1] += 0.5 * (sy / c - P[i * 3 + 1]); P[i * 3 + 2] += 0.5 * (sz / c - P[i * 3 + 2]); }
  }
  smoothOf(bra, 30); smoothOf(panty, 6);
  g.computeVertexNormals();
  const N = g.attributes.normal.array, S = P;
  // keep the part of the skin where the field is positive, cutting triangles cleanly along the edge
  const make = (fn, off, extra) => {
    const pos = [], nor = [], F = new Float32Array(n);
    for (let i = 0; i < n; i++) F[i] = fn(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
    const vert = (a, b, t) => {
      const p = [], q = [];
      for (let c = 0; c < 3; c++) { p.push(S[a * 3 + c] + (S[b * 3 + c] - S[a * 3 + c]) * t); q.push(N[a * 3 + c] + (N[b * 3 + c] - N[a * 3 + c]) * t); }
      const l = Math.hypot(...q) || 1; q.forEach((v, c) => q[c] = v / l);
      return [p[0] + q[0] * off, p[1] + q[1] * off, p[2] + q[2] * off, ...q];
    };
    for (let t = 0; t < idx.length; t += 3) {
      const v = [idx[t], idx[t + 1], idx[t + 2]];
      if (v.some(i => part[i] === 1 || part[i] === 2)) continue;
      const f = v.map(i => F[i]);
      if (f[0] <= 0 && f[1] <= 0 && f[2] <= 0) continue;
      const poly = [];
      for (let k = 0; k < 3; k++) {
        const a = v[k], b = v[(k + 1) % 3], fa = f[k], fb = f[(k + 1) % 3];
        if (fa > 0) poly.push(vert(a, a, 0));
        if ((fa > 0) !== (fb > 0)) poly.push(vert(a, b, fa / (fa - fb)));
      }
      for (let k = 1; k + 1 < poly.length; k++) for (const pt of [poly[0], poly[k], poly[k + 1]]) { pos.push(pt[0], pt[1], pt[2]); nor.push(pt[3], pt[4], pt[5]); }
    }
    if (extra) extra(pos, nor);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return g;
  };
  // straps: a smooth ribbon from the top of each cup, over the shoulder, down to the back band
  const straps = (pos, nor) => {
    for (const sgn of [1, -1]) {
      const x0 = sgn * strapX, pts = [];
      for (let i = 0; i < n; i++) if ((part[i] === 0 || P[i * 3 + 1] > L.armpit + 1) && Math.abs(P[i * 3] - x0) < 1.5 && P[i * 3 + 1] > ub - 2) pts.push([P[i * 3 + 1], P[i * 3 + 2]]);
      if (pts.length < 10) continue;
      const yc = L.armpit, zc = pts.reduce((a, p) => a + p[1], 0) / pts.length, bins = new Map(), STEP = 3;
      for (const [y, z] of pts) { const ph = Math.atan2(y - yc, z - zc) * 180 / Math.PI, b = Math.round((ph < -90 ? ph + 360 : ph) / STEP), r = Math.hypot(y - yc, z - zc); if (!(bins.get(b) >= r)) bins.set(b, r); }
      const keys = [...bins.keys()].sort((a, b) => a - b), rs = keys.map(k => bins.get(k));
      const sm = rs.map((_, i) => { let s = 0, c = 0, mx = 0; for (let j = i - 2; j <= i + 2; j++) if (rs[j] !== undefined) { s += rs[j]; c++; mx = Math.max(mx, rs[j]); } return Math.max(s / c, mx - 0.3); });
      const ex = (apx - strapX) / rx, yStart = cyc + ry * Math.sqrt(Math.max(0, 1 - ex * ex)) - 0.8;
      let path = [];
      keys.forEach((k, i) => { if (k * STEP < -45 || k * STEP > 225) return; const ph = k * STEP * Math.PI / 180, d = [Math.sin(ph), Math.cos(ph)], r = sm[i] + 0.45, y = yc + d[0] * r, z = zc + d[1] * r; const front = Math.cos(ph) > 0; if (y >= (front ? yStart : ub + 0.5)) path.push([y, z, d]); });
      for (let pass = 0; pass < 4; pass++) path = path.map((p, i) => { const a = path[i - 1] || p, b = path[i + 1] || p; if (Math.hypot(a[0] - p[0], a[1] - p[1]) > 6 || Math.hypot(b[0] - p[0], b[1] - p[1]) > 6) return p; const y = (a[0] + 2 * p[0] + b[0]) / 4, z = (a[1] + 2 * p[1] + b[1]) / 4, d = [a[2][0] + 2 * p[2][0] + b[2][0], a[2][1] + 2 * p[2][1] + b[2][1]], l = Math.hypot(...d); return [y, z, [d[0] / l, d[1] / l]]; });
      for (let i = 0; i + 1 < path.length; i++) {
        const [ya, za, da] = path[i], [yb, zb, db] = path[i + 1];
        if (Math.hypot(yb - ya, zb - za) > 6) continue;
        const q = [[x0 - 0.6, ya, za, da], [x0 + 0.6, ya, za, da], [x0 + 0.6, yb, zb, db], [x0 - 0.6, yb, zb, db]];
        for (const k of [0, 1, 2, 0, 2, 3]) { const [x, y, z, d] = q[k]; pos.push(x, y, z); nor.push(0, d[0], d[1]); }
      }
    }
  };
  return { bra: make(bra, 0.3, straps), panty: make(panty, 0.22) };
}

// The mannequin's real outline, row by row (1 cm), for garments that fit it:
// at each height, the convex outline of the torso (or of both legs together) seen from above,
// as a radius for each direction around its own centre. A garment is this outline plus ease.
function buildSurface(P, bs, L) {
  const K = 96, y0 = 1, y1 = Math.ceil(L.neck + 3), rows = [];
  const TORSO_LEGS = k => k === 0 || k === 3 || k === 4;
  for (let y = y0; y <= y1; y++) {
    const h = hull(slice(P, bs.idx, bs.part, y + 0.01, TORSO_LEGS));
    if (h.length < 3) { rows.push(rows[rows.length - 1] || { cz: 0, R: new Float32Array(K).fill(5), C: 31 }); continue; }
    let zmin = 1e9, zmax = -1e9; for (const p of h) { zmin = Math.min(zmin, p[1]); zmax = Math.max(zmax, p[1]); }
    const cz = (zmin + zmax) / 2, R = new Float32Array(K);
    for (let k = 0; k < K; k++) { // ray from the centre to the outline
      const t = k / K * TAU, dx = Math.sin(t), dz = Math.cos(t); let best = 0;
      for (let i = 0; i < h.length; i++) {
        const a = h[i], b = h[(i + 1) % h.length], ex = b[0] - a[0], ez = b[1] - a[1], den = dx * ez - dz * ex;
        if (Math.abs(den) < 1e-9) continue;
        const ax = a[0], az = a[1] - cz, s = (ax * ez - az * ex) / den, u = (ax * dz - az * dx) / den;
        if (s > 0 && u >= -1e-6 && u <= 1 + 1e-6) best = Math.max(best, s);
      }
      R[k] = best || 1;
    }
    rows.push({ cz, R, C: perim(h) });
  }
  { // fabric bridges small bumps: average each radius with its neighbours (2 cm up and down, 1 step around)
    const sm = rows.map((rw, i) => { const R = new Float32Array(K); for (let k = 0; k < K; k++) { let s = 0, c = 0; for (let j = Math.max(0, i - 2); j <= Math.min(rows.length - 1, i + 2); j++) for (const dk of [-1, 0, 1]) { s += rows[j].R[(k + dk + K) % K]; c++; } R[k] = Math.max(rw.R[k] - 0.3, s / c); } return R; });
    rows.forEach((rw, i) => { rw.R = sm[i]; });
  }
  const row = y => { const f = THREE.MathUtils.clamp(y - y0, 0, rows.length - 1), i = Math.min(rows.length - 2, Math.floor(f)), w = f - i; return [rows[i], rows[i + 1], w]; };
  const rAt = (Rr, t) => { const f = ((t / TAU) % 1 + 1) % 1 * K, i = Math.floor(f) % K, w = f - Math.floor(f); return Rr[i] * (1 - w) + Rr[(i + 1) % K] * w; };
  const S = {
    K, y0, rows,
    cz(y) { const [a, b, w] = row(y); return a.cz + (b.cz - a.cz) * w; },
    r(y, t) { const [a, b, w] = row(y); return rAt(a.R, t) * (1 - w) + rAt(b.R, t) * w; },
    C(y) { const [a, b, w] = row(y); return a.C + (b.C - a.C) * w; },
    // surface point at height y, direction t (0 = front, +x = her left), pushed out e cm along the outline's normal
    point(y, t, e, v, R = S.r) {
      const r = R(y, t), d = 0.04, r1 = R(y, t - d), r2 = R(y, t + d), cz = S.cz(y);
      const px = r * Math.sin(t), pz = r * Math.cos(t), tx = r2 * Math.sin(t + d) - r1 * Math.sin(t - d), tz = r2 * Math.cos(t + d) - r1 * Math.cos(t - d);
      let nx = tz, nz = -tx; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; if (nx * Math.sin(t) + nz * Math.cos(t) < 0) { nx = -nx; nz = -nz; }
      return v.set(px + nx * e, y, cz + pz + nz * e);
    },
    // the outline a skirt hangs from: never narrower than anything above it, from the waist down
    hang(topY) {
      // walk down from topY, keeping the outline of everything above (absolute x, z), then measure it around the top's centre
      const czT = S.cz(topY), out = new Map(); let acc = [];
      for (let y = Math.floor(topY); y >= y0; y--) {
        const rw = rows[Math.max(0, Math.min(rows.length - 1, y - y0))], pts = [];
        for (let k = 0; k < K; k += 2) { const t = k / K * TAU; pts.push([rw.R[k] * Math.sin(t), rw.cz + rw.R[k] * Math.cos(t)]); }
        acc = hull(acc.concat(pts));
        const R = new Float32Array(K);
        for (let k = 0; k < K; k++) {
          const t = k / K * TAU, dx = Math.sin(t), dz = Math.cos(t); let best = 0;
          for (let i = 0; i < acc.length; i++) { const p = acc[i], q = acc[(i + 1) % acc.length], ex = q[0] - p[0], ez = q[1] - p[1], den = dx * ez - dz * ex; if (Math.abs(den) < 1e-9) continue; const ax = p[0], az = p[1] - czT, sv = (ax * ez - az * ex) / den, u = (ax * dz - az * dx) / den; if (sv > 0 && u >= -1e-6 && u <= 1 + 1e-6) best = Math.max(best, sv); }
          R[k] = best || 1;
        }
        out.set(y, { R, C: perim(acc) });
      }
      const get = y => out.get(THREE.MathUtils.clamp(Math.round(y), y0, Math.floor(topY))) || out.get(Math.floor(topY));
      return { cz: czT, r: (y, t) => rAt(get(y).R, t), C: y => get(y).C };
    }
  };
  // arms, for sleeves: axis from the shoulder down and the arm's radius along it
  S.arm = {};
  for (const [sgn, pk] of [[1, 1], [-1, 2]]) {
    const band = (ya, yb) => { const c = [0, 0, 0]; let k = 0; for (let i = 0; i < bs.n; i++) if (bs.part[i] === pk && P[i * 3 + 1] > ya && P[i * 3 + 1] < yb) { c[0] += P[i * 3]; c[1] += P[i * 3 + 1]; c[2] += P[i * 3 + 2]; k++; } return k ? c.map(v => v / k) : null; };
    const c1 = band(L.armpit - 3, L.armpit + 3), c2 = band(L.armpit - 22, L.armpit - 16);
    if (!c1 || !c2) continue;
    const u = [c2[0] - c1[0], c2[1] - c1[1], c2[2] - c1[2]], ul = Math.hypot(...u); u.forEach((v, k) => u[k] = v / ul);
    const top = L.shoulder - 1, s0 = (c1[1] - top) / u[1], S0 = [c1[0] + u[0] * s0, top, c1[2] + u[2] * s0];
    const e1 = [u[1], -u[0], 0], l1 = Math.hypot(...e1); e1.forEach((v, k) => e1[k] = v / l1);
    const e2 = [u[1] * e1[2] - u[2] * e1[1], u[2] * e1[0] - u[0] * e1[2], u[0] * e1[1] - u[1] * e1[0]];
    // the arm's cross-section at distance d down the axis: its centre and the radius of a circle with the same girth
    const rad = d => {
      const pts = [];
      for (let i = 0; i < bs.n; i++) { if (bs.part[i] !== pk) continue; const q = [P[i * 3] - S0[0], P[i * 3 + 1] - S0[1], P[i * 3 + 2] - S0[2]], t = q[0] * u[0] + q[1] * u[1] + q[2] * u[2]; if (Math.abs(t - d) > 0.8) continue; pts.push([q[0] * e1[0] + q[1] * e1[1] + q[2] * e1[2], q[0] * e2[0] + q[1] * e2[1] + q[2] * e2[2]]); }
      const h = hull(pts); if (h.length < 3) return { r: 4, c: [S0[0] + u[0] * d, S0[1] + u[1] * d, S0[2] + u[2] * d] };
      const cx = h.reduce((a, p) => a + p[0], 0) / h.length, cy = h.reduce((a, p) => a + p[1], 0) / h.length;
      const rmax = h.reduce((m, p) => Math.max(m, Math.hypot(p[0] - cx, p[1] - cy)), 0);
      return { r: Math.max(perim(h) / TAU, rmax * 0.95), c: [0, 1, 2].map(k => S0[k] + u[k] * d + e1[k] * cx + e2[k] * cy) };
    };
    S.arm[sgn] = { S0, u, rad };
  }
  return S;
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
  // neck girth at its base
  const NECK = k => k === 0;
  const nk = fitT(L.neck + 2, m.neck), fn = THREE.MathUtils.clamp(nk[1], 0.7, 1.4);
  const neckK = [[L.neck - 4, 1], [L.neck, fn], [L.neck + 5, fn], [L.neck + 10, 1]];
  // cross front / cross back: chest width armhole to armhole, a little above the armpit
  const cy = L.armpit + 3, cs = slice(P, bs.idx, bs.part, cy, NECK), czc = cs.reduce((a, p) => a + p[1], 0) / (cs.length || 1);
  const span = front => { let lo = 0, hi = 0; for (const [x, z] of cs) if ((z > czc) === front) { lo = Math.min(lo, x); hi = Math.max(hi, x); } return (hi - lo) * 1.35; }; // the arms take the outer part of the outline at this height
  const ffr = m.crossFrontOk ? THREE.MathUtils.clamp(m.crossFront / (span(true) || m.crossFront), 0.85, 1.18) : 1;
  const fbk = THREE.MathUtils.clamp(m.crossBack / (span(false) || m.crossBack), 0.85, 1.18);
  const crossK = [[L.bust + 1, 0], [cy, 1], [L.shoulder - 1, 0.6], [L.neck - 2, 0]];
  // bust points: move them to her bust point width
  let apx = 0, apz = -1e9; for (let i = 0; i < n; i++) if (bs.part[i] === 0 && P[i * 3] > 2 && Math.abs(P[i * 3 + 1] - L.bust) < 3 && P[i * 3 + 2] > apz) { apz = P[i * 3 + 2]; apx = P[i * 3]; }
  const dAp = THREE.MathUtils.clamp(m.apex / 2 - apx, -3, 3), bh = Math.max(6, L.bust - L.W) * 0.55;
  for (let i = 0; i < n; i++) {
    if (bs.part[i] !== 0) continue;
    const y = P[i * 3 + 1], x = P[i * 3], z = P[i * 3 + 2];
    if (y > L.neck - 4 && y < L.neck + 10) { const f = interp(neckK, y)[0]; P[i * 3] = x * f; P[i * 3 + 2] = nk[2] + (z - nk[2]) * f; }
    if (y > L.bust + 1 && y < L.neck - 2) { const wv = interp(crossK, y)[0], fz = THREE.MathUtils.clamp((z - czc) / 6 + 0.5, 0, 1), f = 1 + ((ffr * fz + fbk * (1 - fz)) - 1) * wv; P[i * 3] = x * f; }
    if (Math.abs(x) > 1 && z > apz - 9) { const wy = Math.max(0, 1 - ((y - L.bust) / bh) ** 2), wz = THREE.MathUtils.clamp((z - (apz - 9)) / 6, 0, 1), wx = THREE.MathUtils.clamp((Math.abs(x) - 1) / 4, 0, 1); P[i * 3] = x + Math.sign(x) * dAp * wy * wz * wx; }
  }
  const armFit = bs.aw ? hangArms(P, bs, n, mapY(bs.joints["l-shoulder"][1]), jx * fs, L.W - 2, H, m) : null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(bs.idx), 1));
  g.computeVertexNormals();
  // 3. tape lines for the ribbons, taken from the final shape
  const ring = (key, label, y, ok, C, vKey, vLabel) => { const h = hull(slice(P, bs.idx, bs.part, y, ok)); return { key, label, y, pts: h, C, vKey, vLabel }; };
  const under = underwear(P, bs, g, L, m);
  const rings = [
    ring('bust', 'Bust', L.bust, TORSO, m.bust),
    ring('waist', 'Waist', L.W, TORSO, m.waist, 'backLength', 'Centre back length'),
    ring('hip', 'Hip', L.hip, TORSO, m.hip, 'hipDepth', 'Hip depth'),
    ring('thigh', 'Thigh', thighY, LLEG, m.thigh),
    ring('calf', 'Calf', calfY, LLEG, m.calf)
  ];
  return { geometry: g, rings, top: H, under, surface: buildSurface(P, bs, L), fit: { arm: armFit, cross: [ffr, fbk], neck: fn, apex: apx + dAp } };
}
