// 3D avatar built from real measurements + garments generated from a spec.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildHuman } from './body.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { holoMaterial } from './measure.js';
import { loadAvatarGLB, buildAvatarFromGLB } from './glbavatar.js';
import { loadBase, shapeBody } from './humanbody.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const N = 72; // points around each ring
const TAU = Math.PI * 2;
const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Ramanujan: ellipse half-axes from circumference and depth/width ratio k
function axesFromC(C, k) { const f = 3 * (1 + k) - Math.sqrt((3 + k) * (1 + 3 * k)); const a = C / (Math.PI * f); return [a, a * k]; }
function ellipseC(a, b) { return Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b))); }

// Catmull-Rom over keyframes sorted by y
function sampler(keys, fields) {
  keys.sort((p, q) => p.y - q.y);
  return y => {
    if (y <= keys[0].y) return { ...keys[0], y };
    if (y >= keys[keys.length - 1].y) return { ...keys[keys.length - 1], y };
    let i = 0; while (keys[i + 1].y < y) i++;
    const p0 = keys[Math.max(0, i - 1)], p1 = keys[i], p2 = keys[i + 1], p3 = keys[Math.min(keys.length - 1, i + 2)];
    const t = (y - p1.y) / (p2.y - p1.y), t2 = t * t, t3 = t2 * t;
    const o = { y };
    for (const f of fields) {
      const m1 = (p2[f] - p0[f]) / 2, m2 = (p3[f] - p1[f]) / 2;
      o[f] = (2 * t3 - 3 * t2 + 1) * p1[f] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2[f] + (t3 - t2) * m2;
    }
    return o;
  };
}

export function bodyModel(m) {
  const W = m.waistToFloor, BL = m.backLength, H = m.height;
  const neck = W + BL, armpit = neck - Math.max(12, m.armholeDepth - 2.5);
  const bust = m.bustPointOk ? neck - m.bustPointLength * 0.9 : W + BL * 0.47;
  // vertical landmarks: crotch from seated crotch depth, fullest hip a little above it
  const crotch = Math.min(0.5 * H, Math.max(0.43 * H, W - m.crotchDepth - 1));
  const hipY = Math.max(crotch + 4, W - Math.min(m.hipDepth, m.crotchDepth - 4));
  const L = {
    W, crotch, hip: hipY, underbust: W + (bust - W) * 0.62, bust,
    armpit: Math.max(armpit, bust + 3), shoulder: W + BL * 0.9, neck, knee: W - m.waistToKnee, H
  };
  const ring = (y, C, k, bp = 0, ex = {}) => { const [a, b] = axesFromC(C, k); return { y, a, b, bp, ...ex }; };
  const keys = [
    ring(L.crotch - 3, m.hip * 0.86, 0.8),
    ring(L.crotch + 1, m.hip * 0.95, 0.75),
    ring(L.hip, m.hip, 0.72),
    ring((L.hip + W) / 2, (m.hip + m.waist) / 2 + 1.5, 0.73),
    ring(W, m.waist, 0.74),
    ring(L.underbust, m.underbust, 0.7, 0.4),
    ring(L.bust, Math.max(m.underbust, m.bust - 6), 0.7, 1),
    ring(L.armpit, m.bust * 0.93, 0.6, 0.4),
    { y: L.shoulder - 3, a: m.shoulder / 2 - 2.5, b: 8, bp: 0 },
    { y: L.shoulder, a: m.shoulder / 2 - 3.5, b: 6.2, bp: 0 },
    { y: L.neck - 1.5, a: m.neck / TAU * 1.35, b: m.neck / TAU * 1.05, bp: 0 },
    { y: L.neck + 7, a: m.neck / TAU * 0.98, b: m.neck / TAU * 0.98, bp: 0 }
  ];
  const torso = sampler(keys, ['a', 'b', 'bp']);
  const bumpH = Math.max(1.2, (m.bust - m.underbust - 8) * 0.3 + 1.5);
  const tc = torso(L.crotch);
  const rTop = tc.a * 0.52, xTop = tc.a - rTop;
  const thigh = m.hip * 0.58 / TAU, sc = m.hip / 98;
  const kneeY = L.knee;
  const legKeys = [
    { y: L.crotch + 8, r: rTop, x: xTop },
    { y: L.crotch - 2, r: Math.max(thigh, rTop * 0.95), x: xTop + 0.5 },
    { y: (L.crotch + kneeY) / 2, r: m.hip * 0.5 / TAU, x: xTop + 1.5 },
    { y: kneeY + 3, r: 36 * Math.sqrt(sc) / TAU, x: Math.max(7.5, xTop + 1.5) },
    { y: kneeY - 11, r: 33 * Math.sqrt(sc) / TAU, x: Math.max(7.5, xTop + 1.2) },
    { y: 12, r: m.ankle / TAU, x: Math.max(7, xTop + 0.5) },
    { y: 7, r: (m.ankle + 2) / TAU, x: Math.max(7, xTop + 0.5) }
  ];
  const leg = sampler(legKeys, ['r', 'x']);
  return { L, torso, leg, bumpH, apex: m.apex, m };
}

// Body surface point for torso ring at angle t (0 = front, +x = her left)
function torsoPoint(B, y, t, bridge = false, out = new THREE.Vector3()) {
  const r = B.torso(y);
  const x = r.a * Math.sin(t), zz = r.b * Math.cos(t);
  let z = zz;
  if (zz > 0 && r.bp > 0.01) {
    const sig = 5.5, ha = B.apex / 2;
    const g = bridge ? Math.exp(-Math.pow(Math.max(0, Math.abs(x) - ha), 2) / (2 * sig * sig))
      : Math.exp(-Math.pow(Math.abs(x) - ha, 2) / (2 * sig * sig));
    z += B.bumpH * r.bp * g * Math.min(1, zz / (r.b * 0.5));
  }
  return out.set(x, y, z);
}

function gridGeometry(rows, cols, fn, uvfn, flip = true) {
  const pos = new Float32Array(rows * (cols + 1) * 3), uv = new Float32Array(rows * (cols + 1) * 2);
  const v = new THREE.Vector3();
  let p = 0, q = 0;
  for (let i = 0; i < rows; i++) for (let j = 0; j <= cols; j++) {
    fn(i, j % cols, v); pos[p++] = v.x; pos[p++] = v.y; pos[p++] = v.z;
    const w = uvfn ? uvfn(i, j, v) : [j / cols, i / (rows - 1)]; uv[q++] = w[0]; uv[q++] = w[1];
  }
  const idx = [];
  for (let i = 0; i < rows - 1; i++) for (let j = 0; j < cols; j++) {
    const a = i * (cols + 1) + j, b = a + 1, c = a + cols + 1, d = c + 1;
    if (flip) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

function tube(rings, cols = 40) { // rings: [{x,y,z,a,b}]
  return gridGeometry(rings.length, cols, (i, j, v) => {
    const r = rings[i], t = Math.PI + j / cols * TAU; v.set(r.x + r.a * Math.sin(t), r.y, r.z + r.b * Math.cos(t));
  }, null, false);
}

export function buildBody(B, skin) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: skin, roughness: 0.62, metalness: 0.0 });
  const { L } = B;
  const y0 = L.crotch - 2, y1 = L.neck + 7, rows = Math.ceil((y1 - y0) / 1.2);
  const torso = gridGeometry(rows, N, (i, j, v) => torsoPoint(B, y0 + (y1 - y0) * i / (rows - 1), (Math.PI + j / N * TAU), false, v));
  g.add(new THREE.Mesh(torso, mat));
  // bottom cap
  const cap = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16, 0, TAU, Math.PI / 2, Math.PI / 2), mat);
  const r0 = B.torso(y0); cap.scale.set(r0.a, 3, r0.b); cap.position.y = y0; g.add(cap);
  // legs
  for (const s of [-1, 1]) {
    const rings = [];
    for (let y = L.crotch + 5; y >= 7; y -= 2) { const l = B.leg(y); rings.push({ x: s * l.x, y, z: 0, a: l.r, b: l.r * 1.05 }); }
    g.add(new THREE.Mesh(tube(rings), mat));
    const foot = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), mat);
    foot.scale.set(4.2, 3.2, 11); foot.position.set(s * 7.5, 4, 4); g.add(foot);
  }
  // arms (slight A-pose)
  const m = B.m, sh = L.shoulder, lenU = m.armLength * 0.54, lenF = m.armLength * 0.46;
  for (const s of [-1, 1]) {
    const x0 = s * (m.shoulder / 2 - 2.2), ang = 0.21, rings = [];
    const prof = [[0, m.upperArm * 1.12], [0.25, m.upperArm], [0.5, m.upperArm * 0.95], [0.53, m.upperArm * 0.82], [0.75, m.upperArm * 0.8], [1, m.wrist + 0.5]];
    const at = f => { for (let k = 1; k < prof.length; k++) if (f <= prof[k][0]) { const [fa, ca] = prof[k - 1], [fb, cb] = prof[k]; return ca + (cb - ca) * (f - fa) / (fb - fa); } return m.wrist; };
    const total = lenU + lenF;
    for (let d = 0; d <= total; d += 2) {
      const f = d / total, C = at(f) / TAU;
      rings.push({ x: x0 + s * Math.sin(ang) * d, y: sh - 2 - Math.cos(ang) * d, z: -0.5, a: C, b: C * 1.05 });
    }
    rings[0].a *= 0.9;
    const arm = new THREE.Mesh(tube(rings), mat); g.add(arm);
    const top = new THREE.Mesh(new THREE.SphereGeometry(m.upperArm * 1.12 / TAU, 24, 16), mat); top.position.set(x0, sh - 2, -0.5); g.add(top);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), mat);
    const e = rings[rings.length - 1]; hand.scale.set(2.2, 9, 4.5); hand.position.set(e.x + s * 0.8, e.y - 8, e.z); g.add(hand);
  }
  // head
  const head = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 28), mat);
  head.scale.set(7.6, 11, 9.4); head.position.set(0, L.neck + 7 + 9, 0.6); g.add(head);
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

// ---------- Garments ----------
function legEnvelope(B, y) { const l = B.leg(y); return { a: l.x + l.r + 0.5, b: l.r + 1.2 }; }

function bodyRingAt(B, y) {
  if (y >= B.L.crotch + 1) { const r = B.torso(y); return { a: r.a, b: r.b }; }
  const t = B.torso(B.L.crotch + 1), e = legEnvelope(B, y), k = sstep(B.L.crotch - 10, B.L.crotch + 1, y);
  return { a: e.a + (t.a - e.a) * k, b: e.b + (t.b - e.b) * k };
}

export function garmentLevels(spec, B) {
  const { L, m } = B;
  const waistY = spec.type === 'dress' && spec.waistline === 'empire' ? L.underbust : L.W;
  const hemY = Math.max(2, L.W - spec.length);
  return { waistY, hemY };
}

// Fabric circumference at depth d below the skirt seam (cm)
function skirtFabricC(spec, B, d, waistC) {
  const m = B.m, hipC = m.hip + 4, hd = Math.max(8, m.hipDepth - (B.L.W - garmentLevels(spec, B).waistY));
  switch (spec.skirtStyle) {
    case 'pencil': return d < hd ? waistC + (hipC - waistC) * Math.sin(Math.PI / 2 * d / hd) : hipC - Math.min(6, (d - hd) * 0.12);
    case 'straight': return d < hd ? waistC + (hipC - waistC) * Math.sin(Math.PI / 2 * d / hd) : hipC;
    case 'aline': return (d < hd ? waistC + (hipC - waistC) * Math.sin(Math.PI / 2 * d / hd) : hipC) + Math.max(0, d - 4) * 0.75;
    case 'gathered': return Math.max(hipC * 1.8, waistC * 2);
    case 'half': return Math.PI * (waistC / Math.PI + d);
    case 'circle': return TAU * (waistC / TAU + d);
  }
  return hipC;
}
const SPREAD = { pencil: 0, straight: 0, aline: 0.8, gathered: 1.1, half: 1.6, circle: 2.3 };
const FOLDS = { pencil: 0, straight: 0, aline: 6, gathered: 26, half: 9, circle: 12 };

function makeProfile(spec, B, surf) {
  const { waistY, hemY } = garmentLevels(spec, B);
  const isDress = spec.type === 'dress';
  const shift = isDress && spec.waistline === 'none';
  const style = shift ? 'straight' : spec.skirtStyle;
  const sk = { ...spec, skirtStyle: style };
  const wr = bodyRingAt(B, waistY);
  const ease = spec.closure === 'elastic' || spec.closure === 'shirring' ? 1.5 : spec.waistEase;
  const waistC = (surf ? surf.C(waistY) : ellipseC(wr.a, wr.b)) + ease + (shift ? 10 : 0);
  // a shift dress hangs from the bust; a skirt from its waist seam
  const seamY = shift ? B.L.underbust : waistY;
  const hang = surf ? surf.hang(seamY) : null;
  // returns ring params at y for the skirt part
  const skirtAt = y => {
    if (hang) { // fitted to the mannequin: the outline it hangs from, scaled out to the fabric's width
      const d = waistY - y, Cb = hang.C(y), bodyC = Cb + TAU * 0.6;
      const Cf = shift ? bodyC + 4 : Math.max(skirtFabricC(sk, B, d, waistC), bodyC);
      let Cv = Cf;
      if (SPREAD[style] > 0 && style !== 'aline') Cv = Math.max(bodyC + 1, Math.min(Cf, waistC + Math.max(0, d) * SPREAD[style] * (style === 'gathered' ? (d < 6 ? 2.5 : 1) : 1)));
      if (style === 'aline') Cv = Math.max(bodyC, Cf * 0.97);
      const ex = Math.max(0, Cf - Cv), n = FOLDS[style], r0 = Cv / TAU;
      let A = n ? Math.min(r0 * 0.3, (r0 / n) * 2 * Math.sqrt(ex / Cv)) : 0;
      if (style === 'gathered') A *= 0.35 + 0.65 * sstep(0, 14, d); else A *= sstep(0, 10, d);
      return { add: Math.max(0, (Cv - Cb) / TAU), A, n, C: Cv, hang };
    }
    const d = waistY - y, br = bodyRingAt(B, y), bodyC = ellipseC(br.a, br.b);
    const Cf = Math.max(skirtFabricC(sk, B, d, waistC), bodyC + 2);
    let Cv = Cf;
    if (SPREAD[style] > 0 && style !== 'aline') Cv = Math.max(bodyC + 2.5, Math.min(Cf, waistC + d * SPREAD[style] * (style === 'gathered' ? (d < 6 ? 2.5 : 1) : 1)));
    if (style === 'aline') Cv = Math.max(bodyC + 2, Cf * 0.97);
    const ex = Math.max(0, Cf - Cv), k = br.b / br.a;
    const [a, b] = axesFromC(Cv, Math.min(0.92, Math.max(k, 0.6 + Math.min(0.3, d / 120))));
    const n = FOLDS[style], r0 = Cv / TAU;
    let A = n ? Math.min(r0 * 0.3, (r0 / n) * 2 * Math.sqrt(ex / Cv)) : 0;
    if (style === 'gathered') A *= 0.35 + 0.65 * sstep(0, 14, d);
    else A *= sstep(0, 10, d);
    return { a, b, A, n, C: Cv };
  };
  return { waistY, hemY, skirtAt, isDress, style, seamY: surf ? seamY : waistY };
}

function necklineCut(spec, B, t) {
  t = Math.atan2(Math.sin(t), Math.cos(t)); // angle from the front, -π..π
  const c = Math.cos(t), s = Math.sin(t);
  if (c <= 0) return 2.5 * Math.pow(-c, 0.5) + 1; // back neck
  const dep = spec.neckDepth;
  if (spec.neckline === 'v') return 1.5 + dep * Math.max(0, 1 - Math.abs(t) / 0.75);
  if (spec.neckline === 'square') return 1.5 + dep * (1 - sstep(0.45, 0.62, Math.abs(t)));
  return 1.5 + dep * Math.pow(c, 3);
}

export function buildGarment(spec, B, texture, opts = {}) {
  const g = new THREE.Group();
  const surf = opts.surf || null;
  const P = makeProfile(spec, B, surf), { L, m } = B;
  const scale = spec.scale || 25;
  const suede = spec.finish === 'suede';
  const mainMat = suede ? new THREE.MeshPhysicalMaterial({ color: texture ? 0xffffff : spec.color, map: texture || suedeTexture(), roughness: 1, sheen: 1, sheenRoughness: 0.75, sheenColor: new THREE.Color(spec.color).lerp(new THREE.Color('#ffffff'), 0.35), side: THREE.DoubleSide })
    : new THREE.MeshStandardMaterial({ color: texture ? 0xffffff : spec.color, map: texture || null, roughness: 0.85, side: THREE.DoubleSide });
  const yTopGlobal = P.isDress ? L.neck - 1.2 : L.W + 3.2;
  const fr = spec.fringe && spec.fringe.on ? Math.min(spec.fringe.length, Math.max(0, (yTopGlobal - P.hemY) - 12)) : 0;
  const yBot = P.hemY + fr; // with fringe, the solid fabric ends where the strips begin
  const rows = Math.max(12, Math.ceil((yTopGlobal - yBot) / 1.1));
  const off = 0.45;
  const v2 = new THREE.Vector3();
  const strapC = m.shoulder / 2 * 0.52;

  const topFor = t => {
    if (!P.isDress) return yTopGlobal;
    let top = L.neck - 1.2 - necklineCut(spec, B, t);
    const xs = Math.abs((m.shoulder / 2 - 3) * Math.sin(t)); // x on shoulder line
    const front = Math.cos(t) > 0;
    if (spec.sleeves === 'straps') {
      const inStrap = 1 - sstep(1.6, 2.4, Math.abs(xs - strapC));
      const bodiceTop = front ? L.bust + 7 : L.armpit - 3;
      top = Math.min(top, bodiceTop + (top - bodiceTop) * inStrap);
    } else if (spec.sleeves === 'sleeveless') {
      const k = sstep(m.shoulder / 2 - 7, m.shoulder / 2 - 4.5, xs);
      top = top + (L.armpit - 1.5 - top) * k;
    }
    return top;
  };

  const pointAt = (y, t, v, extra = 0) => {
    if (surf) {
      if (P.isDress && y >= P.seamY - 0.01) return surf.point(y, t, off + (spec.closure === 'shirring' ? 0.1 : 0.35) + extra, v);
      if (!P.isDress && y > P.waistY) return surf.point(y, t, off + 0.3 + extra, v);
      const s = P.skirtAt(y), ph = s.n ? s.n * t + Math.PI / 2 : 0;
      const r = s.hang.r(y, t) + s.add + off + 0.35 + s.A * (1 + Math.sin(ph)) + extra; // folds only ever stand out from the body
      return v.set(r * Math.sin(t), y, s.hang.cz + r * Math.cos(t));
    }
    if (y >= P.waistY - 0.01 && P.isDress) {
      torsoPoint(B, y, t, true, v);
      const r = B.torso(y), nx = Math.sin(t) / r.a, nz = Math.cos(t) / r.b, nl = Math.hypot(nx, nz);
      const e = off + (spec.closure === 'shirring' ? 0.1 : 0.35);
      v.x += nx / nl * e; v.z += nz / nl * e; return v;
    }
    if (!P.isDress && y > P.waistY) { // waistband region on skirts
      torsoPoint(B, y, t, false, v); const r = B.torso(y), nx = Math.sin(t) / r.a, nz = Math.cos(t) / r.b, nl = Math.hypot(nx, nz);
      v.x += nx / nl * (off + 0.3); v.z += nz / nl * (off + 0.3); return v;
    }
    const s = P.skirtAt(y);
    const ph = s.n ? s.n * t + Math.PI / 2 : 0;
    const rr = s.A * Math.sin(ph);
    const x = s.a * Math.sin(t), z = s.b * Math.cos(t);
    const nx = Math.sin(t) / s.a, nz = Math.cos(t) / s.b, nl = Math.hypot(nx, nz);
    // ensure skirt never cuts into the body at the waist
    v.set(x + nx / nl * (rr + off), y, z + nz / nl * (rr + off));
    return v;
  };

  const uvAt = (y, t) => { const s = y < P.waistY ? P.skirtAt(y) : null; const C = s ? s.C : 80; return [t / TAU * C / scale, y / scale]; };
  const main = gridGeometry(rows, N * 2, (i, j, v) => {
    const t = (Math.PI + j / (N * 2) * TAU), top = topFor(t), y = yBot + (top - yBot) * i / (rows - 1);
    return pointAt(y, t, v);
  }, (i, j) => { const t = (Math.PI + j / (N * 2) * TAU), top = topFor(t), y = yBot + (top - yBot) * i / (rows - 1); return uvAt(y, t); });
  g.add(new THREE.Mesh(main, mainMat));

  // sleeves
  if (P.isDress && (spec.sleeves === 'cap' || spec.sleeves === 'short')) {
    const len = spec.sleeves === 'cap' ? 6 : 17;
    for (const s of [-1, 1]) {
      const A = surf && surf.arm[s];
      if (A) {
        const rings = [];
        const dArm = (A.S0[1] - L.armpit) / -A.u[1], top = A.rad(dArm + 3), cap = spec.sleeves === 'cap', r0 = top.r + (cap ? 0.8 : 1.0);
        for (let d = -3; d <= dArm + len; d += 1.2) { const c = [0, 1, 2].map(k => top.c[k] + A.u[k] * (d - dArm - 3)), r = r0 + Math.max(0, d - dArm) * 0.05 + (d < dArm ? Math.sin(Math.PI * Math.min(1, (dArm - d) / dArm)) * (cap ? 0.5 : 0.8) - Math.max(0, (dArm - d) / dArm - 0.7) * 3 : 0); rings.push({ x: c[0], y: c[1], z: c[2], a: r, b: r * 1.05 }); }
        g.add(new THREE.Mesh(tube(rings, 40), mainMat));
        continue;
      }
      const x0 = s * (m.shoulder / 2 - 2.2), ang = 0.21 + (spec.sleeves === 'cap' ? 0.25 : 0.1), rings = [];
      for (let d = -1; d <= len; d += 1.5) {
        const C = (m.upperArm + (spec.sleeves === 'cap' ? 9 : 6) + d * 0.15) / TAU;
        rings.push({ x: x0 + s * Math.sin(0.21) * d, y: L.shoulder - 2 - Math.cos(ang) * d, z: -0.5, a: C * 1.12, b: C * 1.18 });
      }
      g.add(new THREE.Mesh(tube(rings, 40), mainMat));
    }
  }

  // contrast hem band
  if (spec.band && spec.band.on) {
    const bm = new THREE.MeshStandardMaterial({ color: spec.band.color, roughness: 0.7, side: THREE.DoubleSide });
    const h = Math.min(spec.band.width, (yTopGlobal - yBot) * 0.4), br = Math.max(3, Math.ceil(h / 0.8));
    g.add(new THREE.Mesh(gridGeometry(br, N * 2, (i, j, v) => { const t = (Math.PI + j / (N * 2) * TAU); const y = yBot + h * i / (br - 1); if (surf) return pointAt(y, t, v, 0.25); pointAt(y, t, v); const s = P.skirtAt(y); v.x *= 1 + 0.25 / s.a; v.z *= 1 + 0.25 / s.b; return v; }), bm));
  }
  // waistband (skirts) or belt
  const beltOn = spec.belt && spec.belt.on;
  if (beltOn || (!P.isDress && spec.closure !== 'elastic')) {
    const col = beltOn ? spec.belt.color : null;
    const bm = new THREE.MeshStandardMaterial({ color: col || (texture ? 0xffffff : spec.color), map: col ? null : texture, roughness: 0.75, side: THREE.DoubleSide });
    const y0 = P.waistY - (beltOn ? 2 : 0.6), y1 = P.waistY + (beltOn ? 2.5 : 3.4), br = 6, e = beltOn ? 1.2 : 0.95;
    g.add(new THREE.Mesh(gridGeometry(br, N, (i, j, v) => {
      const t = (Math.PI + j / N * TAU), y = y0 + (y1 - y0) * i / (br - 1);
      if (surf) { surf.point(Math.max(y, P.waistY), t, off + e, v); v.y = y; return v; }
      torsoPoint(B, Math.max(y, P.waistY), t, P.isDress, v); v.y = y;
      const r = B.torso(P.waistY), nx = Math.sin(t) / r.a, nz = Math.cos(t) / r.b, nl = Math.hypot(nx, nz);
      v.x += nx / nl * e; v.z += nz / nl * e; return v;
    }), bm));
  }
  if (!P.isDress && spec.closure === 'elastic') { // ruched elastic waist
    const bm = mainMat, y0 = P.waistY - 0.5, y1 = P.waistY + 3.2, br = 5;
    g.add(new THREE.Mesh(gridGeometry(br, N * 2, (i, j, v) => {
      const t = (Math.PI + j / (N * 2) * TAU), y = y0 + (y1 - y0) * i / (br - 1);
      if (surf) { surf.point(P.waistY, t, off + 1 + 0.35 * Math.sin(t * 40), v); v.y = y; return v; }
      torsoPoint(B, P.waistY, t, false, v); v.y = y;
      const r = B.torso(P.waistY), nx = Math.sin(t) / r.a, nz = Math.cos(t) / r.b, nl = Math.hypot(nx, nz), e = 1 + 0.35 * Math.sin(t * 40);
      v.x += nx / nl * e; v.z += nz / nl * e; return v;
    }), bm));
  }
  if (fr > 0) { // fringe: strips cut from the hem, hanging straight down
    const Cb = P.skirtAt(yBot).C, n = Math.min(800, Math.round(Cb / 0.4)), pos = [], uv = [], nor = [];
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const v0 = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const t = (i + rnd() * 0.6) / n * TAU, w = 0.3, len = fr * (0.9 + rnd() * 0.15), sway = (rnd() - 0.5) * 0.8;
      pointAt(yBot + 0.6, t, v0, 0.05 + (i % 2) * 0.35 + rnd() * 0.15); // two rows, so it looks full
      const tx = Math.cos(t), tz = -Math.sin(t), segs = 5;
      for (let k = 0; k < segs; k++) {
        const a = k / segs, b = (k + 1) / segs, ya = v0.y - len * a, yb = v0.y - len * b, xa = sway * a * a, xb = sway * b * b;
        const q = [[-w, ya, xa], [w, ya, xa], [w, yb, xb], [-w, yb, xb]].map(([o, y, s]) => [v0.x + tx * (o + s), y, v0.z + tz * (o + s)]);
        for (const j of [0, 1, 2, 0, 2, 3]) { pos.push(...q[j]); nor.push(Math.sin(t), 0, Math.cos(t)); uv.push(i / n * Cb / scale, q[j][1] / scale); }
      }
    }
    const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); fg.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); fg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.add(new THREE.Mesh(fg, mainMat));
  }
  if (beltOn && spec.belt.bow) g.add(bow(spec.belt.color, surf ? surf.point(P.waistY + 0.2, 0, off + 2.1, new THREE.Vector3()) : torsoPoint(B, P.waistY, 0, P.isDress, new THREE.Vector3()).add(new THREE.Vector3(0, 0, 2))));
  // the skirt's outer surface, so the arms can hang over it instead of through it
  if (surf) g.userData.clear = { top: P.seamY, hem: P.hemY, cz: (y) => P.skirtAt(y).hang.cz, r: (y, t) => { const s = P.skirtAt(y); return s.hang.r(y, t) + s.add + off + 0.35 + 2 * Math.abs(s.A); } };
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

// Soft mottled nap for suede (used when no fabric photo is chosen)
let suedeTex = null;
function suedeTexture() {
  if (suedeTex) return suedeTex;
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  x.fillStyle = '#d9d9d9'; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) { const r = 2 + Math.random() * 10, v = 200 + Math.random() * 55 | 0; x.fillStyle = `rgba(${v},${v},${v},0.18)`; x.beginPath(); x.arc(Math.random() * 256, Math.random() * 256, r, 0, 7); x.fill(); }
  suedeTex = new THREE.CanvasTexture(c); suedeTex.wrapS = suedeTex.wrapT = THREE.RepeatWrapping; suedeTex.colorSpace = THREE.SRGBColorSpace;
  return suedeTex;
}

// A soft bow at the front of a belt: two loops and two tails
function bow(color, at) {
  const g = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ color, roughness: 0.7, side: THREE.DoubleSide });
  for (const s of [-1, 1]) {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.9, 12, 28), mat); loop.scale.set(1.25, 0.75, 0.45); loop.position.set(s * 3, 0.3, 0); loop.rotation.z = s * 0.15; g.add(loop);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(2.4, 11, 0.35), mat); tail.position.set(s * 1.8, -5.6, 0.2); tail.rotation.z = s * 0.22; g.add(tail);
  }
  const knot = new THREE.Mesh(new THREE.SphereGeometry(1.3, 16, 12), mat); knot.scale.set(1, 1.1, 0.7); g.add(knot);
  g.scale.setScalar(1.35); g.position.copy(at);
  return g;
}

// ---------- Stage ----------
export class Stage {
  constructor() {
    this.el = document.createElement('div');
    this.el.className = 'stage-wrap';
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.el.appendChild(this.renderer.domElement);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(28, 1, 0.05, 50);
    this.camera.position.set(0.9, 1.1, 4.8);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    Object.assign(this.controls, { enableDamping: true, dampingFactor: 0.08, minDistance: 0.6, maxDistance: 7, enablePan: true, maxPolarAngle: Math.PI * 0.62, autoRotateSpeed: 1.6 });
    this.controls.target.set(0, 0.95, 0);
    const pm = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.45;
    const hemi = new THREE.HemisphereLight(0xfff6ee, 0xd9c2b4, 0.7); this.scene.add(hemi);
    const key = new THREE.DirectionalLight(0xfff4ea, 1.5); key.position.set(2, 4, 3); key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -1, right: 1, top: 2.2, bottom: -0.2, near: 0.5, far: 10 }); key.shadow.bias = -0.0005;
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0xffe3d6, 0.7); rim.position.set(-3, 2.5, -2); this.scene.add(rim);
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.53, 0.04, 96), new THREE.MeshStandardMaterial({ color: 0xf6ede4, roughness: 0.9 }));
    ped.position.y = -0.02; ped.receiveShadow = true; this.scene.add(ped);
    this.ped = ped;
    const rimRing = this.rimRing = new THREE.Mesh(new THREE.TorusGeometry(0.515, 0.006, 12, 160), new THREE.MeshStandardMaterial({ color: 0xb8975a, metalness: 0.8, roughness: 0.3 }));
    rimRing.rotation.x = Math.PI / 2; rimRing.position.y = 0.0; this.scene.add(rimRing);
    this.root = new THREE.Group(); this.root.scale.setScalar(0.01); this.scene.add(this.root);
    this.texLoader = new THREE.TextureLoader();
    this.texCache = new Map();
    const ro = new ResizeObserver(() => this.resize()); ro.observe(this.el);
    const loop = () => { this.controls.update(); if (this.holo && this.composer) this.composer.render(); else this.renderer.render(this.scene, this.camera); this.raf = requestAnimationFrame(loop); };
    loop();
  }
  resize() { const w = this.el.clientWidth, h = this.el.clientHeight; if (!w || !h) return; this.renderer.setSize(w, h, false); if (this.composer) this.composer.setSize(w, h); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
  // look: 'basic' | 'semi' | 'real'. For 'real', glb is a Blob of her own avatar kept on the device.
  async setBody(m, skin = '#C99A74', hair, look = 'basic', eyes, glb) {
    this.B = bodyModel(m);
    const token = (this._tok = (this._tok || 0) + 1);
    let obj;
    this.anchors = null; this.rings = null; this.surf = null; this.armRig = null;
    if (look === 'basic') { // lifelike body from the CC0 MakeHuman mesh, shaped to her numbers
      try {
        const bs = await loadBase(); if (token !== this._tok) return;
        const r = shapeBody(bs, this.B);
        const c = new THREE.Color(skin);
        const mat = new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.6, sheen: 0.25, sheenRoughness: 0.8, sheenColor: c.clone().lerp(new THREE.Color('#ffd9c7'), 0.5) });
        const mesh = new THREE.Mesh(r.geometry, mat); mesh.castShadow = mesh.receiveShadow = true;
        obj = new THREE.Group(); obj.add(mesh); this.rings = r.rings; this.anchors = { top: r.top }; this.surf = r.surface;
        this.armRig = { mesh, base: Float32Array.from(r.geometry.attributes.position.array), aw: bs.aw, part: bs.part };
        // white underwear, one layer each, so a design can hide them (e.g. no bra under a blouse)
        const cloth = new THREE.MeshPhysicalMaterial({ color: '#F7F4EF', roughness: 0.75, sheen: 0.6, sheenRoughness: 0.5, sheenColor: new THREE.Color('#ffffff'), side: THREE.DoubleSide });
        for (const k of ['bra', 'panty']) { const u = new THREE.Mesh(r.under[k], cloth.clone()); u.castShadow = true; u.userData.under = k; u.userData.inner = true; obj.add(u); }
        if (hair && hair.style !== 'none') { const h = mannequinHair(r.geometry, bs.part, this.B, hair); if (h) obj.add(h); }
      } catch (e) { console.warn(e); obj = null; }
    }
    if (look === 'real' && glb) {
      try { const c = await loadAvatarGLB(glb); if (token !== this._tok) return; const r = buildAvatarFromGLB(c, this.B); obj = r.group; obj.userData.keep = true; this.anchors = r.anchors; } catch (e) { console.warn(e); obj = null; }
      if (token !== this._tok) return;
    }
    if (!obj) obj = buildHuman(this.B, skin, hair || { style: 'long', color: '#2B1D16' }, look === 'real' ? 'semi' : look, eyes);
    if (this.body) { this.root.remove(this.body); if (!this.body.userData.keep) dispose(this.body); else if (this.body !== obj) this.body.clear(); }
    this.body = obj; this.root.add(this.body);
    this.setLayers(this.layers);
    if (this.holo) this.applyHolo(true);
    this.controls.target.set(0, m.height * 0.0052, 0);
    if (this.measure) this.measure.update(this.B);
  }
  // Lift each arm out just enough to hang over a full skirt (a real arm rests on the fabric)
  clearArms(c) {
    const R = this.armRig; if (!R || !this.surf) return;
    const P = R.mesh.geometry.attributes.position.array; P.set(R.base);
    if (c) for (const sgn of [1, -1]) {
      const A = this.surf.arm[sgn], pk = sgn > 0 ? 1 : 2; if (!A) continue;
      const S = A.S0, idx = []; for (let i = 0; i < R.part.length; i++) if (R.part[i] === pk && R.aw[i] > 128 && R.base[i * 3 + 1] < c.top && R.base[i * 3 + 1] > c.hem) idx.push(i);
      const rot = (i, phi) => { const w = R.aw[i] / 255, x = R.base[i * 3] - S[0], y = R.base[i * 3 + 1] - S[1], cs = Math.cos(-sgn * phi), sn = Math.sin(-sgn * phi); return [R.base[i * 3] + w * (x * cs + y * sn - x), R.base[i * 3 + 1] + w * (-x * sn + y * cs - y)]; };
      let phi = 0;
      for (; phi < 0.7; phi += 0.015) {
        let ok = true;
        for (const i of idx) { const [x, y] = rot(i, phi), z = R.base[i * 3 + 2]; if (y >= c.top || y <= c.hem) continue; const cz = c.cz(y), t = Math.atan2(x, z - cz); if (Math.hypot(x, z - cz) < c.r(y, t) + 0.6) { ok = false; break; } }
        if (ok) break;
      }
      if (phi > 0) for (let i = 0; i < R.part.length; i++) { if (!R.aw[i] || Math.sign(R.base[i * 3]) !== sgn) continue; const [x, y] = rot(i, phi); P[i * 3] = x; P[i * 3 + 1] = y; }
    }
    R.mesh.geometry.attributes.position.needsUpdate = true; R.mesh.geometry.computeVertexNormals(); R.mesh.geometry.computeBoundingSphere();
  }
  // Underwear layers on the mannequin: { bra: true, panty: true }
  setLayers(l) {
    this.layers = { bra: true, panty: true, ...(l || {}) };
    if (this.body) this.body.visible = !this.hideBody;
    this.body?.traverse(o => { const k = o.userData.under; if (!k) return; if ('hid' in o.userData) o.userData.hid = this.layers[k]; else o.visible = this.layers[k]; });
  }
  // Blue hologram look for the measurements screen
  setHolo(on) {
    const was = this.holo; this.holo = !!on; this.el.classList.toggle('holo', this.holo); if (was !== this.holo && this.B) this.view('full');
    this.ped.visible = this.rimRing.visible = !this.holo;
    if (this.holo) {
      if (!this.holoBg) {
        const c = document.createElement('canvas'); c.width = 4; c.height = 256; const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 256);
        g.addColorStop(0, '#252C3D'); g.addColorStop(0.62, '#2B3347'); g.addColorStop(0.8, '#363E55'); g.addColorStop(1, '#2A3044');
        x.fillStyle = g; x.fillRect(0, 0, 4, 256); this.holoBg = new THREE.CanvasTexture(c); this.holoBg.colorSpace = THREE.SRGBColorSpace;
      }
      this.scene.background = this.holoBg;
      if (!this.composer) {
        const w = this.el.clientWidth || 600, h = this.el.clientHeight || 800;
        this.composer = new EffectComposer(this.renderer);
        this.composer.addPass(new RenderPass(this.scene, this.camera));
        this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(w, h), 0.45, 0.4, 0.5));
        this.composer.addPass(new OutputPass());
        this.composer.setSize(w, h);
      }
    } else this.scene.background = null;
    this.applyHolo(this.holo);
  }
  applyHolo(on) {
    if (!this.body) return;
    const hm = on ? holoMaterial() : null;
    this.body.traverse(o => {
      if (!o.isMesh) return;
      if (on) { if (!o.userData.mat) o.userData.mat = o.material; o.material = hm; o.castShadow = false; if (o.userData.hair || o.userData.inner || o.userData.acc) { if (!("hid" in o.userData)) o.userData.hid = o.visible; o.visible = false; } }
      else if (o.userData.mat) { o.material = o.userData.mat; delete o.userData.mat; o.castShadow = true; if ('hid' in o.userData) { o.visible = o.userData.hid; delete o.userData.hid; } else if (o.userData.hair) o.visible = true; }
    });
  }
  async loadGLB(blob, heightCm) {
    const url = URL.createObjectURL(blob);
    try {
      const gltf = await new GLTFLoader().loadAsync(url);
      const sc = gltf.scene;
      const box = new THREE.Box3().setFromObject(sc), size = box.getSize(new THREE.Vector3());
      const k = heightCm / size.y;
      sc.scale.setScalar(k);
      const b2 = new THREE.Box3().setFromObject(sc), c = b2.getCenter(new THREE.Vector3());
      sc.position.set(-c.x, -b2.min.y, -c.z);
      const g = new THREE.Group(); g.add(sc);
      g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; } });
      return g;
    } finally { URL.revokeObjectURL(url); }
  }
  texture(url) {
    if (!url) return Promise.resolve(null);
    if (this.texCache.has(url)) return Promise.resolve(this.texCache.get(url));
    return new Promise(res => this.texLoader.load(url, t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; this.texCache.set(url, t); res(t); }, undefined, () => res(null)));
  }
  async setGarment(spec, fabricUrl) {
    const tex = await this.texture(fabricUrl);
    if (this.garment) { this.root.remove(this.garment); dispose(this.garment, true); }
    this.garment = spec ? buildGarment(spec, this.B, tex, { surf: this.surf }) : null;
    // underwear under a garment is hidden unless she turns it on (a dress covers the bra, any garment covers the briefs)
    this.setLayers(spec ? { bra: spec.type !== 'dress', panty: false, ...(spec.layers || {}) } : null);
    if (this.garment) this.root.add(this.garment);
    this.clearArms(this.garment && this.garment.userData.clear);
  }
  view(which) {
    const H = this.B ? this.B.m.height : 160, c = this.controls;
    const presets = { face: [0, (H - 13) * 0.01, 0.9], full: [0, H * 0.0055, 4.8], top: [0, H * 0.0072, 1.8], skirt: [0, H * 0.0045, 2.4], back: [0, H * 0.0058, -4.2] };
    const [x, ty, z] = presets[which] || presets.full;
    const side = which === 'back' ? 0 : which === 'face' ? 0.12 : (this.holo ? 0.85 : 0.6); // hologram: body turned a little, like a fashion scan
    c.target.set(0, ty, 0); this.camera.position.set(x + side, ty + (which === 'face' ? 0.02 : 0.25), z);
  }
  zoom(f) { const c = this.controls, d = this.camera.position.clone().sub(c.target).multiplyScalar(f); if (d.length() > c.minDistance && d.length() < c.maxDistance) this.camera.position.copy(c.target).add(d); }
  spin(on) { this.controls.autoRotate = on ?? !this.controls.autoRotate; return this.controls.autoRotate; }
  snapshot(w = 600, h = 800) {
    const r = this.renderer, oldSize = r.getSize(new THREE.Vector2()), oldAspect = this.camera.aspect, pos = this.camera.position.clone(), tg = this.controls.target.clone();
    this.view('full'); this.camera.position.multiplyScalar(0.82); this.camera.position.y += 0.12;
    r.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    r.render(this.scene, this.camera);
    const url = r.domElement.toDataURL('image/png');
    r.setSize(oldSize.x, oldSize.y, false); this.camera.aspect = oldAspect; this.camera.updateProjectionMatrix();
    this.camera.position.copy(pos); this.controls.target.copy(tg);
    return url;
  }
}

// Simple sculpted hair for the mannequin: a cap that follows the head, plus a bun, a long fall or a bob
function mannequinHair(geo, part, B, hair) {
  const P = geo.attributes.position.array, N = geo.attributes.normal.array, idx = geo.index.array, L = B.L, n = part.length, y0 = L.neck + 3;
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (let i = 0; i < n; i++) { if (part[i] !== 0 || P[i * 3 + 1] < y0) continue; for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], P[i * 3 + c]); hi[c] = Math.max(hi[c], P[i * 3 + c]); } }
  if (hi[1] < y0) return null;
  const hc = [0, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2], hr = [(hi[0] - lo[0]) / 2, (hi[1] - lo[1]) / 2, (hi[2] - lo[2]) / 2];
  const st = hair.style, bob = st === 'bob';
  const foreY = hc[1] + hr[1] * 0.5, napeY = bob ? hc[1] - hr[1] * 0.75 : hc[1] - hr[1] * 0.45, sideY = bob ? hc[1] - hr[1] * 0.6 : hc[1] + hr[1] * 0.12;
  const field = (x, y, z) => {
    const fr = (z - hc[2]) / hr[2];
    const line = fr > 0 ? sideY + (foreY - sideY) * THREE.MathUtils.smoothstep(fr, 0.15, 0.75) - 0.04 * x * x * (fr > 0.5 ? 1 : 0) : sideY + (napeY - sideY) * THREE.MathUtils.smoothstep(-fr, 0, 0.7);
    return y - line;
  };
  const pos = [], nor = [], off = bob ? 1.3 : 0.7;
  const F = new Float32Array(n); for (let i = 0; i < n; i++) F[i] = part[i] === 0 && P[i * 3 + 1] > L.neck - 2 ? field(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]) : -1;
  const vert = (a, b, t) => { const p = [], q = []; for (let c = 0; c < 3; c++) { p.push(P[a * 3 + c] + (P[b * 3 + c] - P[a * 3 + c]) * t); q.push(N[a * 3 + c] + (N[b * 3 + c] - N[a * 3 + c]) * t); } const l = Math.hypot(...q) || 1; q.forEach((v, c) => q[c] = v / l); return [p[0] + q[0] * off, p[1] + q[1] * off, p[2] + q[2] * off, ...q]; };
  for (let t = 0; t < idx.length; t += 3) {
    const v = [idx[t], idx[t + 1], idx[t + 2]], f = v.map(i => F[i]);
    if (f[0] <= 0 && f[1] <= 0 && f[2] <= 0) continue;
    const poly = [];
    for (let k = 0; k < 3; k++) { const a = v[k], b = v[(k + 1) % 3], fa = f[k], fb = f[(k + 1) % 3]; if (fa > 0) poly.push(vert(a, a, 0)); if ((fa > 0) !== (fb > 0)) poly.push(vert(a, b, fa / (fa - fb))); }
    for (let k = 1; k + 1 < poly.length; k++) for (const p of [poly[0], poly[k], poly[k + 1]]) { pos.push(p[0], p[1], p[2]); nor.push(p[3], p[4], p[5]); }
  }
  const cap = new THREE.BufferGeometry(); cap.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); cap.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color(hair.color), roughness: 0.55, metalness: 0.05, envMapIntensity: 0.6, side: THREE.DoubleSide });
  const g = new THREE.Group(), add = geom => { const m = new THREE.Mesh(geom, mat); m.castShadow = true; m.userData.hair = true; g.add(m); };
  add(cap);
  if (st === 'bun') {
    const b = new THREE.Mesh(new THREE.SphereGeometry(4.2, 32, 20), mat); b.scale.set(1.1, 0.95, 0.85); b.position.set(0, hc[1] + hr[1] * 0.25, lo[2] - 1.8); b.castShadow = true; b.userData.hair = true; g.add(b);
  } else if (st === 'long' || st === 'wavy') { // a soft fall of hair down the back, to the bra line
    const back = new Map(); for (let i = 0; i < n; i++) { if (part[i] !== 0) continue; const y = Math.round(P[i * 3 + 1]); if (!(back.get(y) <= P[i * 3 + 2])) back.set(y, P[i * 3 + 2]); }
    const bz = y => { y = Math.round(y); for (let d = 0; d < 6; d++) { const v = back.get(y - d) ?? back.get(y + d); if (v !== undefined) return v; } return lo[2]; };
    const yTop = hc[1] - hr[1] * 0.05, yBot = L.bust + 1, rows = 28, cols = 28, P2 = [], ind = [];
    for (let r = 0; r <= rows; r++) {
      const s = r / rows, y = yTop + (yBot - yTop) * s;
      const end = Math.sqrt(Math.max(0, 1 - Math.max(0, (s - 0.85) / 0.15) ** 2)), a = (hr[0] * (0.82 - 0.12 * s) + (st === 'wavy' ? 0.6 * Math.sin(s * 14) : 0)) * (0.5 + 0.5 * end), b = (3.6 - 2.4 * Math.min(1, s * 1.5)) * end + 0.05;
      let z = Math.min(bz(y), y > L.neck ? lo[2] + (hc[1] - y) * 0.05 : 1e9) - b * 0.6 - 0.4; if (y > hc[1] - hr[1] * 0.45) z = Math.max(z, lo[2] + 2.2); // top of the fall tucked into the back of the head
      for (let c = 0; c <= cols; c++) { const t = c / cols * Math.PI * 2; P2.push(Math.sin(t) * a, y, z + Math.cos(t) * b * (Math.cos(t) > 0 ? 0.5 : 1)); }
    }
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const a = r * (cols + 1) + c, b = a + cols + 1; ind.push(a, b, a + 1, a + 1, b, b + 1); }
    const fall = new THREE.BufferGeometry(); fall.setAttribute('position', new THREE.Float32BufferAttribute(P2, 3)); fall.setIndex(ind); fall.computeVertexNormals();
    add(fall);
  }
  return g;
}

function dispose(obj, keepTex) {
  obj.traverse(o => { if (o.isMesh) { o.geometry.dispose(); if (o.userData.mat) { o.userData.mat.map?.dispose(); o.userData.mat.dispose(); } if (!keepTex && o.material.map) o.material.map.dispose(); o.material.dispose(); } });
}
