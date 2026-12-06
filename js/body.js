// Lifelike body: one continuous skin surface built from her measurements.
// Shapes are signed-distance functions blended smoothly, then meshed with marching cubes.
import * as THREE from 'three';
import { edgeTable, triTable } from 'three/addons/objects/MarchingCubes.js';

const TAU = Math.PI * 2;
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

// round cone between a and b with radii ra, rb (approximate SDF)
function cone(px, py, pz, s) {
  const bx = px - s.ax, by = py - s.ay, bz = pz - s.az;
  const t = clamp((bx * s.dx + by * s.dy + bz * s.dz) * s.inv, 0, 1);
  const cx = bx - s.dx * t, cy = by - s.dy * t, cz = bz - s.dz * t;
  return Math.sqrt(cx * cx + cy * cy + cz * cz) - (s.ra + (s.rb - s.ra) * t);
}
function seg(a, b, ra, rb) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
  return { ax: a[0], ay: a[1], az: a[2], dx, dy, dz, inv: 1 / (dx * dx + dy * dy + dz * dz || 1), ra, rb };
}
function ellip(px, py, pz, c, r) {
  const x = (px - c[0]) / r[0], y = (py - c[1]) / r[1], z = (pz - c[2]) / r[2];
  const k0 = Math.sqrt(x * x + y * y + z * z);
  const x1 = x / r[0], y1 = y / r[1], z1 = z / r[2];
  const k1 = Math.sqrt(x1 * x1 + y1 * y1 + z1 * z1) || 1e-6;
  return k0 * (k0 - 1) / k1;
}
function chain(points, radii) { const o = []; for (let i = 0; i < points.length - 1; i++) o.push(seg(points[i], points[i + 1], radii[i], radii[i + 1])); return o; }
function chainD(px, py, pz, c, k = 2.5) { let d = 1e9; for (const s of c) { const v = cone(px, py, pz, s); d = d > 1e8 ? v : smin(d, v, k); } return d; }
const smax = (a, b, k) => -smin(-a, -b, k);

export function bodySDF(B, hair, look = 'basic') {
  const { L, m } = B;
  const sh = L.shoulder, neckY = L.neck;
  // torso rings cached per cm
  const yT0 = L.crotch - 4, yT1 = neckY + 1;
  const rings = [];
  for (let y = Math.floor(yT0); y <= Math.ceil(yT1) + 1; y++) rings.push(B.torso(y));
  const ring = y => { const f = clamp(y - Math.floor(yT0), 0, rings.length - 1.001), i = Math.floor(f), t = f - i, a = rings[i], b = rings[i + 1]; return [a.a + (b.a - a.a) * t, a.b + (b.b - a.b) * t, a.bp + (b.bp - a.bp) * t]; };
  const sig2 = 2 * 5.5 * 5.5, ha = B.apex / 2;
  const torso = (x, y, z) => {
    const [a, b] = ring(y), dy = y - B.L.bust, bp = Math.exp(-(dy * dy) / (dy < 0 ? 50 : 70));
    const rho = Math.sqrt(x * x + z * z) || 1e-6, sn = x / rho, cs = z / rho;
    let R = a * b / Math.sqrt(b * b * sn * sn + a * a * cs * cs);
    if (cs > 0 && bp > 0.01) { const xx = R * sn; R += B.bumpH * bp * Math.exp(-((Math.abs(xx) - ha) ** 2) / sig2) * cs * cs; }
    let d = rho - R;
    d = smax(d, (L.crotch - 1) - y, 4); d = Math.max(d, y - yT1);
    return d;
  };
  // legs
  const legs = [-1, 1].map(s => {
    const pts = [], rad = [];
    for (let y = L.crotch + 8; y >= 8; y -= 3) { const l = B.leg(y); pts.push([s * l.x, y, 0]); rad.push(l.r); }
    const l = B.leg(8); pts.push([s * l.x, 7.5, -0.5]); rad.push(m.ankle / TAU * 1.05);
    return chain(pts, rad);
  });
  const feet = [-1, 1].map(s => chain([[s * 7.3, 4.2, -2.5], [s * 7.6, 3.4, 3], [s * 7.9, 2.6, 11.5]], [3.3, 3.2, 2.6]));
  // arms (A-pose)
  const lenU = m.armLength * 0.54, lenF = m.armLength * 0.46, total = lenU + lenF, ang = 0.21;
  const arms = [-1, 1].map(s => {
    const x0 = s * (m.shoulder / 2 - 2.6), pts = [], rad = [];
    const prof = [[0, m.upperArm * 1.08], [0.2, m.upperArm], [0.45, m.upperArm * 0.9], [0.54, m.upperArm * 0.8], [0.7, m.upperArm * 0.86], [1, m.wrist]];
    const at = f => { for (let k = 1; k < prof.length; k++) if (f <= prof[k][0]) { const [fa, ca] = prof[k - 1], [fb, cb] = prof[k]; return ca + (cb - ca) * (f - fa) / (fb - fa); } return m.wrist; };
    for (let d = 0; d <= total + 0.01; d += total / 12) pts.push([x0 + s * Math.sin(ang) * d, sh - 2.5 - Math.cos(ang) * d, -0.8]), rad.push(at(d / total) / TAU);
    const w = pts[pts.length - 1];
    return { c: chain(pts, rad), hand: [w[0] + s * 1.0, w[1] - 6.5, w[2] + 0.3], thumb: seg([w[0] - s * 0.2, w[1] - 2.5, w[2] + 2], [w[0] - s * 0.5, w[1] - 6.5, w[2] + 3.4], 1.0, 0.75), x0 };
  });
  const shoulders = [-1, 1].map(s => seg([s * 4, neckY - 3.5, -1.2], [s * (m.shoulder / 2 - 2.8), sh - 2, -0.8], 4.6, 4.2));
  const neckR = m.neck / TAU;
  const neck = seg([0, neckY - 4, -0.6], [0, neckY + 8, 0.2], neckR * 1.05, neckR * 0.95);
  const semi = look === 'semi';
  const headC = [0, neckY + 17, 0.8], headR = semi ? [8.1, 11.2, 9.9] : [7.5, 10.6, 9.4];
  const noseC = [0, headC[1] - 2.6, headC[2] + headR[2] - 0.6];
  const jawC = [0, neckY + 10.8, 2.6], jawR = [5.6, 4.6, 6.2];
  const skin = (x, y, z) => {
    let d = torso(x, y, z);
    if (y < L.crotch + 32) for (const c of legs) d = smin(d, chainD(x, y, z, c), 4);
    if (y < 10) for (const c of feet) d = smin(d, chainD(x, y, z, c), 2);
    if (y > L.crotch - 10 && Math.abs(x) > m.shoulder / 2 - 12) for (const a of arms) {
      if (Math.sign(x) !== Math.sign(a.x0)) continue;
      d = smin(d, chainD(x, y, z, a.c), 2.2);
      const hd = ellip(x, y, z, a.hand, [2.0, 6.0, 4.4]);
      d = smin(d, smin(hd, cone(x, y, z, a.thumb), 1.2), 1.5);
    }
    if (y > sh - 10) {
      for (const s of shoulders) d = smin(d, cone(x, y, z, s), 3);
      d = smin(d, cone(x, y, z, neck), 2.5);
      if (y > neckY + 4) {
        let hd = smin(ellip(x, y, z, headC, headR), ellip(x, y, z, jawC, jawR), 3);
        if (semi) hd = smin(hd, ellip(x, y, z, noseC, [0.9, 1.45, 1.05]), 1.2);
        d = smin(d, hd, 2);
      }
    }
    return d;
  };
  const hairFn = hair && hair.style !== 'none' ? hairSDF(B, hair.style, headC, headR, neckY, ring) : null;
  return { skin, hair: hairFn, headC, headR, box: { x0: -(m.shoulder / 2 + 16), x1: m.shoulder / 2 + 16, y0: -2, y1: headC[1] + headR[1] + 4, z0: -22, z1: 18 } };
}

function hairSDF(B, style, hc, hr, neckY, ring) {
  const cap = [hr[0] + 1.1, hr[1] + 1.1, hr[2] + 1.2];
  const bustY = B.L.bust, shY = B.L.shoulder;
  const longC = chain([[0, hc[1] + 2, -5], [0, neckY + 2, -7.5], [0, shY - 6, -ring(shY - 6)[1] - 3], [0, bustY - 2, -ring(bustY - 2)[1] - 2.6]], [7.5, 7.2, 6.8, 5.2]);
  const bob = chain([[0, hc[1] + 1, -1], [0, neckY + 7, -2.5]], [hr[0] + 1.6, hr[0] + 2.3]);
  const bun = [0, hc[1] + 4.5, -hr[2] - 3.2];
  return (x, y, z) => {
    let d = ellip(x, y, z, hc, cap);
    const faceD = Math.max(hc[2] + 1.5 - z, y - (hc[1] + 4.5 - 0.035 * x * x - Math.max(0, 2.5 - Math.abs(x)) * 0.4)); // curved hairline, face stays open
    d = Math.max(d, -faceD);
    d = Math.max(d, (hc[1] - 6) - y - (z < hc[2] - 3 ? 6 : 0));
    if (style === 'long' || style === 'wavy') {
      let l = chainD(x * 0.72, y, z, longC);
      if (style === 'wavy') l += 0.7 * Math.sin(y * 0.5 + x * 0.3);
      d = smin(d, l, 3);
    } else if (style === 'bob') {
      d = smin(d, Math.max(chainD(x, y, z, bob), -faceD), 2);
    } else if (style === 'bun') {
      d = smin(d, ellip(x, y, z, bun, [4.8, 4.4, 4.2]), 2);
    }
    // strand texture
    const ang = Math.atan2(x, z);
    d += 0.08 * Math.sin(ang * 46) + 0.04 * Math.sin(ang * 97 + y * 0.3);
    return d;
  };
}

// Marching cubes on a box grid. Returns a BufferGeometry in cm.
export function mesh(fn, box, step = 1.25) {
  const nx = Math.ceil((box.x1 - box.x0) / step) + 1, ny = Math.ceil((box.y1 - box.y0) / step) + 1, nz = Math.ceil((box.z1 - box.z0) / step) + 1;
  const F = new Float32Array(nx * ny * nz);
  const idx = (i, j, k) => i + j * nx + k * nx * ny;
  for (let k = 0; k < nz; k++) { const z = box.z0 + k * step; for (let j = 0; j < ny; j++) { const y = box.y0 + j * step; for (let i = 0; i < nx; i++) F[idx(i, j, k)] = -fn(box.x0 + i * step, y, z); } }
  const pos = [];
  const C = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const E = [[0, 1], [1, 3], [2, 3], [0, 2], [4, 5], [5, 7], [6, 7], [4, 6], [0, 4], [1, 5], [3, 7], [2, 6]];
  const BIT = [1, 2, 8, 4, 16, 32, 128, 64];
  const f = new Float32Array(8), vx = new Float32Array(36);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let ci = 0;
    for (let c = 0; c < 8; c++) { f[c] = F[idx(i + C[c][0], j + C[c][1], k + C[c][2])]; if (f[c] < 0) ci |= BIT[c]; }
    const bits = edgeTable[ci]; if (!bits) continue;
    for (let e = 0; e < 12; e++) if (bits & (1 << e)) {
      const [a, b] = E[e], t = f[a] / (f[a] - f[b]);
      vx[e * 3] = box.x0 + (i + C[a][0] + (C[b][0] - C[a][0]) * t) * step;
      vx[e * 3 + 1] = box.y0 + (j + C[a][1] + (C[b][1] - C[a][1]) * t) * step;
      vx[e * 3 + 2] = box.z0 + (k + C[a][2] + (C[b][2] - C[a][2]) * t) * step;
    }
    const o = ci << 4;
    for (let n = 0; triTable[o + n] !== -1; n += 3) for (const q of [0, 1, 2]) { const e = triTable[o + n + q]; pos.push(vx[e * 3], vx[e * 3 + 1], vx[e * 3 + 2]); }
  }
  const P = new Float32Array(pos), N = new Float32Array(P.length), h = 0.9;
  for (let v = 0; v < P.length; v += 3) {
    const x = P[v], y = P[v + 1], z = P[v + 2];
    let gx = fn(x + h, y, z) - fn(x - h, y, z), gy = fn(x, y + h, z) - fn(x, y - h, z), gz = fn(x, y, z + h) - fn(x, y, z - h);
    const l = Math.hypot(gx, gy, gz) || 1; N[v] = gx / l; N[v + 1] = gy / l; N[v + 2] = gz / l;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  return g;
}

export function buildHuman(B, skin = '#C99A74', hair = { style: 'long', color: '#2B1D16' }, look = 'basic', eyes = '#5A3A22') {
  const S = bodySDF(B, hair, look);
  const g = new THREE.Group();
  const c = new THREE.Color(skin);
  const skinMat = new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.62, metalness: 0, sheen: 0.25, sheenRoughness: 0.8, sheenColor: c.clone().lerp(new THREE.Color('#ffd9c7'), 0.5) });
  const body = new THREE.Mesh(mesh(S.skin, S.box, 1.2), skinMat);
  body.castShadow = body.receiveShadow = true; g.add(body);
  if (S.hair) {
    const hc = new THREE.Color(hair.color);
    const hairMat = new THREE.MeshStandardMaterial({ color: hc, roughness: 0.5, metalness: 0.05, envMapIntensity: 0.6 });
    const top = { ...S.box, y0: B.L.bust - 8, x0: -16, x1: 16 };
    const h = new THREE.Mesh(mesh(S.hair, top, 0.9), hairMat); h.castShadow = true; h.userData.hair = true; g.add(h);
  }
  if (look === 'semi') g.add(face(S.headC, S.headR, skin, hair.color, eyes));
  return g;
}

// Stylised animated-film face (semi-realistic look)
function irisTexture(color) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 8, 64, 64, 64);
  const col = new THREE.Color(color);
  g.addColorStop(0, '#000'); g.addColorStop(0.32, '#0b0705'); g.addColorStop(0.36, '#' + col.clone().multiplyScalar(0.6).getHexString());
  g.addColorStop(0.75, '#' + col.getHexString()); g.addColorStop(0.95, '#' + col.clone().multiplyScalar(0.45).getHexString()); g.addColorStop(1, '#' + col.clone().multiplyScalar(0.45).getHexString());
  x.fillStyle = g; x.beginPath(); x.arc(64, 64, 64, 0, Math.PI * 2); x.fill();
  x.fillStyle = 'rgba(255,255,255,0.95)'; x.beginPath(); x.arc(46, 44, 11, 0, Math.PI * 2); x.fill();
  x.fillStyle = 'rgba(255,255,255,0.6)'; x.beginPath(); x.arc(80, 82, 5, 0, Math.PI * 2); x.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function face(hc, hr, skin, hairColor, eyeColor) {
  const g = new THREE.Group();
  const front = (x, y) => hc[2] + hr[2] * Math.sqrt(Math.max(0, 1 - (x / hr[0]) ** 2 - ((y - hc[1]) / hr[1]) ** 2));
  const white = new THREE.MeshPhysicalMaterial({ color: 0xfbf7f2, roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.05 });
  const iris = new THREE.MeshPhysicalMaterial({ map: irisTexture(eyeColor), roughness: 0.1, clearcoat: 1 });
  const dark = new THREE.MeshStandardMaterial({ color: new THREE.Color(hairColor).multiplyScalar(0.7), roughness: 0.6 });
  const lipC = new THREE.Color(skin).lerp(new THREE.Color('#C25A5E'), 0.55);
  const lips = new THREE.MeshPhysicalMaterial({ color: lipC, roughness: 0.35, clearcoat: 0.4 });
  const blush = new THREE.MeshBasicMaterial({ color: '#E87F7A', transparent: true, opacity: 0.18, depthWrite: false });
  const eyeY = hc[1] + 0.2, er = 1.75;
  for (const s of [-1, 1]) {
    const ex = s * 3.0, ez = front(ex, eyeY) - 1.3;
    const ball = new THREE.Mesh(new THREE.SphereGeometry(er, 32, 24), white); ball.position.set(ex, eyeY, ez); ball.scale.set(1, 1.08, 1); g.add(ball);
    const ir = new THREE.Mesh(new THREE.CircleGeometry(1.12, 40), iris); ir.position.set(ex + s * 0.05, eyeY - 0.05, ez + er * 0.985); ir.rotation.y = s * 0.12; g.add(ir);
    // upper lid line with lashes
    const lid = new THREE.Mesh(new THREE.TorusGeometry(er * 1.02, 0.17, 8, 24, Math.PI * 0.78), dark);
    lid.position.set(ex, eyeY + 0.05, ez + 0.55); lid.rotation.z = Math.PI * 0.11; lid.scale.set(1, 1.05, 1); g.add(lid);
    const lash = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.9, 6), dark); lash.position.set(ex + s * er * 0.98, eyeY + 0.6, ez + 0.6); lash.rotation.z = -s * 1.0; g.add(lash);
    // brow
    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 2.3, 4, 8), dark);
    brow.position.set(ex + s * 0.15, eyeY + 2.75, front(ex, eyeY + 2.75) + 0.05); brow.rotation.z = Math.PI / 2 + s * 0.16; brow.rotation.y = s * 0.3; g.add(brow);
    // cheek blush
    const ch = new THREE.Mesh(new THREE.CircleGeometry(1.6, 24), blush); ch.position.set(s * 4.1, eyeY - 3.6, front(s * 4.1, eyeY - 3.6) + 0.08); ch.rotation.y = s * 0.45; g.add(ch);
  }
  // smiling lips
  const ly = hc[1] - 5.6, lz = front(0, ly) + 0.75;
  const upper = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), lips); upper.scale.set(1.9, 0.42, 0.6); upper.position.set(0, ly + 0.28, lz - 0.15); g.add(upper);
  const lower = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), lips); lower.scale.set(1.6, 0.5, 0.62); lower.position.set(0, ly - 0.35, lz - 0.2); g.add(lower);
  for (const s of [-1, 1]) { const c = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 8), lips); c.position.set(s * 1.85, ly + 0.25, lz - 0.45); g.add(c); }
  return g;
}
