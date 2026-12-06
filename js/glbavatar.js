// Her own 3D avatar (a .glb from MetaPerson Creator or similar), kept only on her device.
// We stand it in a relaxed A-pose, scale it to her height and reshape bust, waist and hip
// so the tape measurements match her numbers. Nothing here is uploaded anywhere.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const TAU = Math.PI * 2;
let cache = null; // { key, gltf, orig: Map(geometry -> Float32Array) }

function hullPerimeter(pts) { // convex hull in xz = what a tape measure follows
  if (pts.length < 3) return 0;
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const p of pts) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
  const h = lo.slice(0, -1).concat(up.slice(0, -1));
  let per = 0; for (let i = 0; i < h.length; i++) { const a = h[i], b = h[(i + 1) % h.length]; per += Math.hypot(a[0] - b[0], a[1] - b[1]); }
  return per;
}

function bone(root, name) { let b = null; root.traverse(o => { if (!b && o.isBone && o.name === name) b = o; }); return b; }

// Turn the arm from T-pose down to an A-pose angle (radians from vertical)
function lowerArm(root, side, ang) {
  const arm = bone(root, side + 'Arm'), fore = bone(root, side + 'ForeArm');
  if (!arm || !fore) return;
  root.updateMatrixWorld(true);
  const a = new THREE.Vector3().setFromMatrixPosition(arm.matrixWorld), f = new THREE.Vector3().setFromMatrixPosition(fore.matrixWorld);
  const cur = f.clone().sub(a).normalize();
  const want = new THREE.Vector3(Math.sign(cur.x || 1) * Math.sin(ang), -Math.cos(ang), 0.05).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(cur, want);
  const wq = arm.getWorldQuaternion(new THREE.Quaternion()), pq = arm.parent.getWorldQuaternion(new THREE.Quaternion());
  arm.quaternion.copy(pq.invert().multiply(q.multiply(wq)));
  root.updateMatrixWorld(true);
}

export async function loadAvatarGLB(blob) {
  const key = blob.size + ':' + blob.type;
  if (cache && cache.key === key) return cache;
  const url = URL.createObjectURL(blob);
  try {
    const gltf = await new GLTFLoader().loadAsync(url);
    const orig = new Map();
    gltf.scene.traverse(o => {
      if (!o.isMesh) return;
      orig.set(o.geometry, o.geometry.attributes.position.array.slice());
      const n = (o.material && o.material.name || '').toLowerCase();
      Object.assign(o.userData, { part: n, hair: /haircut|hair/.test(n), inner: /teeth|cornea|eyeball|eyelash/.test(n), acc: /glasses|necklace|earring/.test(n), outfit: /outfit/.test(n), skin: /avatarbody|avatarhead/.test(n) });
    });
    cache = { key, gltf, orig };
    return cache;
  } finally { URL.revokeObjectURL(url); }
}

// Build the posed, measured avatar. B = bodyModel(m) (landmarks in cm). Returns { group, anchors }.
export function buildAvatarFromGLB(c, B) {
  const { m, L } = B, sc = c.gltf.scene;
  sc.removeFromParent(); // measure in its own space, not inside the previous stage group
  // restore original vertex positions, then reshape
  for (const [g, arr] of c.orig) { g.attributes.position.array.set(arr); g.attributes.position.needsUpdate = true; }
  sc.traverse(o => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = true; o.receiveShadow = true; } });
  // T-pose reference for measuring
  sc.position.set(0, 0, 0); sc.scale.setScalar(1); sc.updateMatrixWorld(true);
  // size from the original (bind pose) vertices: skinned bounding boxes are cached and unreliable here
  let y0 = Infinity, y1 = -Infinity, xs = 0, zs = 0, cnt = 0;
  sc.traverse(o => { if (!o.isMesh || !(o.userData.skin || o.userData.outfit)) return; const a = c.orig.get(o.geometry); for (let i = 0; i < a.length; i += 3) { if (a[i + 1] < y0) y0 = a[i + 1]; if (a[i + 1] > y1) y1 = a[i + 1]; xs += a[i]; zs += a[i + 2]; cnt++; } });
  const Hg = y1 - y0, k = m.height / Hg; // cm per model unit
  const cx0 = xs / (cnt || 1), cz0 = zs / (cnt || 1);
  // MetaPerson cuts the body away under the outfit, so the body skin and the outfit are measured and reshaped together
  const parts = []; sc.traverse(o => { if (o.isMesh && (/avatarbody/.test(o.userData.part) || o.userData.outfit)) parts.push(o); });
  if (parts.length) {
    const arr = new Float32Array(parts.reduce((a, o) => a + o.geometry.attributes.position.array.length, 0));
    { let off = 0; for (const o of parts) { arr.set(o.geometry.attributes.position.array, off); off += o.geometry.attributes.position.array.length; } }
    const n = arr.length / 3;
    const yCm = i => (arr[i * 3 + 1] - y0) * k;
    const torsoHalf = (m.shoulder / 2 - 3) / k; // ignore T-pose arms when slicing
    const slice = yc => { const pts = []; let zs = 0; for (let i = 0; i < n; i++) if (Math.abs(yCm(i) - yc) < 0.9 && Math.abs(arr[i * 3]) < torsoHalf) { pts.push([arr[i * 3] * k, arr[i * 3 + 2] * k]); zs += arr[i * 3 + 2]; } return { C: hullPerimeter(pts), cz: pts.length ? zs / pts.length : 0, n: pts.length }; };
    const knots = [];
    const fit = (y, target) => { const s = slice(y); if (s.n > 8 && s.C > 10) knots.push([y, THREE.MathUtils.clamp(target / s.C, 0.7, 1.45), s.cz]); };
    fit(L.hip, m.hip); fit(L.W, m.waist); fit(L.underbust, m.underbust); fit(L.bust, m.bust);
    knots.sort((a, b) => a[0] - b[0]);
    if (knots.length) {
      const fh = knots[0][1], top = knots[knots.length - 1];
      const all = [[L.knee, 1, knots[0][2]], [L.crotch, fh, knots[0][2]], ...knots, [L.armpit, (top[1] + 1) / 2, top[2]], [L.shoulder, 1, top[2]]];
      const at = y => { if (y <= all[0][0]) return all[0]; if (y >= all[all.length - 1][0]) return all[all.length - 1]; for (let i = 1; i < all.length; i++) if (y <= all[i][0]) { const [ya, fa, za] = all[i - 1], [yb, fb, zb] = all[i], t = (y - ya) / (yb - ya || 1); return [y, fa + (fb - fa) * t, za + (zb - za) * t]; } };
      // leg centres (below the crotch the two legs scale around their own axis)
      const legX = [0, 0], legN = [0, 0];
      for (let i = 0; i < n; i++) { const yc = yCm(i); if (yc < L.crotch - 5 && yc > L.knee) { const s = arr[i * 3] > 0 ? 1 : 0; legX[s] += arr[i * 3]; legN[s]++; } }
      const lx = [legX[0] / (legN[0] || 1), legX[1] / (legN[1] || 1)];
      for (let i = 0; i < n; i++) {
        const yc = yCm(i); if (yc <= L.knee || yc >= L.shoulder) continue;
        const x = arr[i * 3], z = arr[i * 3 + 2];
        if (yc > L.crotch - 2 && Math.abs(x) > torsoHalf) continue; // arms/hands stay as they are
        const [, f, cz] = at(yc);
        const cx = yc < L.crotch ? lx[x > 0 ? 1 : 0] * Math.min(1, (L.crotch - yc) / 4) : 0;
        arr[i * 3] = cx + (x - cx) * f; arr[i * 3 + 2] = cz + (z - cz) * f;
      }
      let off = 0;
      for (const o of parts) { const a = o.geometry.attributes.position; a.array.set(arr.subarray(off, off + a.array.length)); off += a.array.length; a.needsUpdate = true; o.geometry.computeBoundingSphere(); }
    }
  }
  lowerArm(sc, 'Left', 0.21); lowerArm(sc, 'Right', 0.21);
  // scale to her height in cm (the stage root is in cm), feet on the floor
  sc.scale.setScalar(k);
  sc.position.set(-cx0 * k, -y0 * k, -cz0 * k); sc.updateMatrixWorld(true);
  // anchors for the measuring ribbons (her left = +x)
  const wp = name => { const b = bone(sc, name); return b ? new THREE.Vector3().setFromMatrixPosition(b.matrixWorld) : null; };
  const pick = (l, r) => { const a = wp(l), b = wp(r); if (!a) return b; if (!b) return a; return a.x > b.x ? a : b; };
  const sh = pick('LeftArm', 'RightArm'), el = pick('LeftForeArm', 'RightForeArm'), hd = pick('LeftHand', 'RightHand'), kn = pick('LeftLeg', 'RightLeg'), an = pick('LeftFoot', 'RightFoot');
  const v = p => p ? [p.x, p.y, p.z] : null;
  const anchors = { bicep: sh && el ? v(sh.clone().lerp(el, 0.4)) : null, wrist: v(hd), knee: v(kn), ankle: an ? [an.x, an.y + 4, an.z] : null, top: m.height };
  const group = new THREE.Group(); group.add(sc);
  return { group, anchors };
}
