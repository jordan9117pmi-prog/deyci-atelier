// Made-to-measure pattern drafting (cm). Pieces include seam allowance lines.
const SA = 1.5, HEM = 3, NARROW_HEM = 1.5;
const TAU = Math.PI * 2;

function bez(p0, p1, p2, p3, n = 14) { const o = []; for (let i = 1; i <= n; i++) { const t = i / n, u = 1 - t; o.push([u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]]); } return o; }
function arc(cx, cy, r, a0, a1, n = 30) { const o = []; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; o.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } return o; }

// Build an outline from segments: each seg = {pts:[...], sa}
function outline(segs) {
  const pts = [], sa = [];
  for (const s of segs) for (const p of s.pts) { pts.push(p); sa.push(s.sa); }
  return { pts, sa };
}

export function offsetPoly(pts, sa) {
  const n = pts.length; let A = 0;
  for (let i = 0; i < n; i++) { const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % n]; A += x1 * y2 - x2 * y1; }
  const sgn = A > 0 ? 1 : -1;
  const lines = [];
  for (let i = 0; i < n; i++) {
    const p = pts[i], q = pts[(i + 1) % n]; let dx = q[0] - p[0], dy = q[1] - p[1]; const l = Math.hypot(dx, dy) || 1e-9; dx /= l; dy /= l;
    const nx = dy * sgn, ny = -dx * sgn, d = sa[i];
    lines.push({ p: [p[0] + nx * d, p[1] + ny * d], dx, dy, d, q: [q[0] + nx * d, q[1] + ny * d] });
  }
  const out = [];
  for (let i = 0; i < n; i++) {
    const L1 = lines[(i - 1 + n) % n], L2 = lines[i];
    const den = L1.dx * L2.dy - L1.dy * L2.dx;
    if (Math.abs(den) < 1e-4) { out.push(L2.p); continue; }
    const t = ((L2.p[0] - L1.p[0]) * L2.dy - (L2.p[1] - L1.p[1]) * L2.dx) / den;
    const X = [L1.p[0] + L1.dx * t, L1.p[1] + L1.dy * t];
    const lim = 3 * Math.max(L1.d, L2.d, 0.5);
    if (Math.hypot(X[0] - pts[i][0], X[1] - pts[i][1]) > lim) out.push(L2.p, ); else out.push(X);
  }
  return out;
}

function piece(name, cut, o, extra = {}) {
  const cutLine = offsetPoly(o.pts, o.sa);
  const all = o.pts.concat(cutLine);
  const xs = all.map(p => p[0]), ys = all.map(p => p[1]);
  return { name, cut, pts: o.pts, cutLine, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], marks: [], ...extra };
}

// ---------- Skirts ----------
function straightSkirt(m, spec, W, L, back, pullOn) {
  const Hh = m.hip + 4, D = Math.max(10, m.hipDepth), hq = Hh / 4, wq = pullOn ? hq + 0.5 : W / 4;
  const intake = Math.max(0, hq - wq);
  const dartW = pullOn ? 0 : Math.min(back ? 4.5 : 3.2, intake * (back ? 0.62 : 0.5));
  const sideX = wq + dartW;
  const style = spec.skirtStyle;
  const hemX = style === 'pencil' ? hq - 1.5 : style === 'aline' ? hq + L * 0.2 : hq;
  const hemLift = style === 'aline' ? 1.2 : 0;
  const top = pullOn ? -3.5 : 0; // casing
  const Pw = [sideX, top - (pullOn ? 0 : 1)];
  const sideCurve = bez(Pw, [sideX + (hq - sideX) * 0.6, D * 0.25], [hq, D * 0.6], [hq, D], 10);
  const hemSide = [hemX, L - hemLift];
  const hemCurve = bez(hemSide, [hemX * 0.6, L], [hemX * 0.3, L], [0, L], 8);
  const pts = [[0, top], Pw, ...sideCurve, hemSide, ...hemCurve];
  const hs = style === 'aline' ? 2 : HEM;
  const sa = [SA, SA, ...sideCurve.map(() => SA), hs, ...hemCurve.map(() => hs)];
  sa[sa.length - 1] = back ? SA : 0; // centre line back to top
  const o = { pts, sa };
  const p = piece(back ? 'Back skirt' : 'Front skirt', back ? 'Cut 2 (mirror)' : 'Cut 1 on fold', fixClosed(o), { fold: !back });
  if (dartW > 0.4) {
    const dx = back ? Math.min(sideX * 0.45, 9.5) : Math.min(sideX * 0.42, 9), len = back ? 13 : 9;
    p.marks.push({ type: 'dart', pts: [[dx - dartW / 2, 0], [dx, len], [dx + dartW / 2, 0]] });
  }
  p.grain = [[hq * 0.5, D + 3], [hq * 0.5, L - 8]];
  return p;
}

// Polygons above end with the starting point duplicated by construction; normalise
function fixClosed(o) {
  const pts = [], sa = [];
  for (let i = 0; i < o.pts.length; i++) {
    const p = o.pts[i], q = pts[pts.length - 1];
    if (q && Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.05) { sa[sa.length - 1] = o.sa[i]; continue; }
    pts.push(p); sa.push(o.sa[i]);
  }
  if (pts.length > 2 && Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 0.05) { pts.pop(); sa.pop(); }
  return { pts, sa };
}

function wedge(name, cut, r, L, ang, fold) {
  // centre at origin, fold/centre line along +y axis, wedge opens toward +x
  const a0 = Math.PI / 2 - ang, a1 = Math.PI / 2;
  const inner = arc(0, 0, r, a1, a0, 24), outer = arc(0, 0, r + L, a0, a1, 40);
  const pts = [...inner, ...outer], sa = [];
  for (let i = 0; i < inner.length - 1; i++) sa.push(SA); sa.push(SA); // last inner -> first outer = side seam
  for (let i = 0; i < outer.length - 1; i++) sa.push(NARROW_HEM); sa.push(fold ? 0 : SA); // outer end -> inner start = centre line
  const p = piece(name, cut, { pts, sa }, { fold, direct: { kind: 'wedge', r, L, deg: Math.round(ang * 180 / Math.PI) } });
  const am = (a0 + a1) / 2; p.grain = [[Math.cos(a1) * (r + 4) + 3, r + 4], [Math.cos(a1) * (r + L - 6) + 3, r + L - 6]];
  p.marks.push({ type: 'note', at: [Math.cos(am) * (r + L * 0.5), Math.sin(am) * (r + L * 0.5)], text: 'Let hang 24 h before hemming' });
  return p;
}

function rect(name, cut, w, h, sas, fold) { // sas: [top,right,bottom,left]
  const pts = [[0, 0], [w, 0], [w, h], [0, h]];
  const p = piece(name, cut, { pts, sa: sas }, { fold, direct: { kind: 'rect', w, h, sas } });
  p.grain = [[w / 2, h * 0.2], [w / 2, h * 0.8]];
  return p;
}

export function skirtPieces(m, spec, opts = {}) {
  const W = opts.waistC || m.waist + (spec.closure === 'elastic' ? 0 : 1);
  const L = opts.length || spec.length;
  const pullOn = spec.closure === 'elastic' || spec.closure === 'shirring';
  const out = [];
  const st = spec.skirtStyle;
  if (st === 'pencil' || st === 'straight' || st === 'aline') {
    out.push(straightSkirt(m, spec, W, L, false, pullOn && !opts.inDress));
    out.push(straightSkirt(m, spec, W, L, true, pullOn && !opts.inDress));
  } else if (st === 'half' || st === 'circle') {
    const r = st === 'half' ? W / Math.PI : W / TAU;
    const ang = st === 'half' ? Math.PI / 4 : Math.PI / 2;
    out.push(wedge('Front skirt', 'Cut 1 on fold', r, L, ang, true));
    out.push(wedge('Back skirt', 'Cut 2 (mirror)', r, L, ang, false));
  } else if (st === 'gathered') {
    const full = (m.hip + 4) * 1.8;
    out.push(rect('Front skirt panel', 'Cut 1 on fold', full / 4, L + (pullOn && !opts.inDress ? 3.5 : 0), [SA, SA, HEM, 0], true));
    out.push(rect('Back skirt panel', 'Cut 1 on fold', full / 4, L + (pullOn && !opts.inDress ? 3.5 : 0), [SA, SA, HEM, 0], true));
  }
  if (!opts.inDress && !pullOn) out.push(rect('Waistband', 'Cut 1 + interfacing', W + 3, 8, [SA, SA, SA, SA], false));
  if (spec.pockets) out.push(pocketBag());
  return out;
}

function pocketBag() {
  const pts = [[0, 0], [2, 0], ...bez([2, 0], [14, -1], [17, 10], [16, 18], 10), ...bez([16, 18], [15, 26], [6, 27], [0, 22], 10)];
  const p = piece('Pocket bag', 'Cut 4', { pts, sa: pts.map(() => 1) });
  p.grain = [[6, 4], [6, 18]];
  return p;
}

// ---------- Dress bodice ----------
function bodice(m, spec, back) {
  const Be = m.bust + 6, NW = m.backLength;
  const empire = spec.waistline === 'empire', shift = spec.waistline === 'none';
  const nw = m.neck / 6 + 0.8;
  const SNPy = -2;
  const shX = Math.min(m.shoulder / 2 + 0.5, nw + m.shoulderLength * 0.96) - (back ? 0 : 0.6);
  const slope = (shX - nw) * (back ? 0.33 : 0.42);
  const ahY = m.armholeDepth + 1 - (back ? 0 : 0.8); // POM armhole depth already sits 2.5 cm below the armpit
  const halfW = back ? m.crossBack / 2 + 0.6 : (m.crossFrontOk ? m.crossFront / 2 + 0.6 : shX - 1.5);
  const bpY = m.bustPointOk ? SNPy + m.bustPointLength : NW * 0.5;
  const q = Be / 4 + (back ? -0.8 : 0.8);
  const frontExtra = Math.max(0, (m.bust - m.underbust - 10) * 0.45);
  const fullLen = back ? NW : NW + 1.5 + frontExtra;
  const bodLen = empire ? fullLen - NW * 0.3 : fullLen;
  const wTarget = empire ? m.underbust + 3 : shift ? m.waist + 12 : m.waist + 3;
  const wq = wTarget / 4 + (back ? -0.5 : 0.5);
  const intake = Math.max(0, q - wq), sideIn = Math.min(2.5, intake * 0.35), dartW = Math.max(0, intake - sideIn);
  const cbIn = back && !shift ? 1 : 0;
  const neckDrop = back ? 2 : 5 + spec.neckDepth;
  const segs = [];
  const sleeves = spec.sleeves;
  const strapC = m.shoulder / 2 * 0.52;
  let top;
  if (sleeves === 'straps') {
    const yT = back ? ahY - 1 : Math.min(ahY + 2, NW * 0.45);
    top = [[0, yT], ...bez([0, yT], [q * 0.4, yT - 0.5], [q * 0.8, ahY + 1], [q, ahY + 1.5], 10)];
  } else {
    const shoulderEnd = sleeves === 'sleeveless' ? shX - 3.5 : shX;
    const neck = spec.neckline === 'v' && !back ? [[0, SNPy + neckDrop], [nw + 0.5, SNPy]] :
      spec.neckline === 'square' && !back ? [[0, SNPy + neckDrop], [nw + 0.5, SNPy + neckDrop], [nw + 0.5, SNPy + 1.5], [nw + 0.5, SNPy]] :
        [[0, SNPy + neckDrop], ...bez([0, SNPy + neckDrop], [nw * 0.6, SNPy + neckDrop], [nw + 0.5, SNPy + neckDrop * 0.6], [nw + 0.5, SNPy], 10)];
    const sp = [shoulderEnd, SNPy + slope * (shoulderEnd - nw) / (shX - nw)];
    const armBack = sleeves === 'sleeveless' ? Math.min(halfW, shX - 3) - 1.5 : halfW;
    top = [...neck, sp, ...bez(sp, [armBack, ahY * 0.55], [armBack - 0.5, ahY - 1], [q, ahY + 1.5], 12)];
  }
  // side + waist + centre
  let side;
  const sideDart = !back ? Math.max(0, (bodLen - ahY) - (NW - (m.armholeDepth + 1) - (empire ? NW * 0.3 : 0))) : 0;
  if (shift) {
    const L = spec.length + bodLen, hipY = bodLen + m.hipDepth, hx = (m.hip + 6) / 4 + (back ? -0.3 : 0.3);
    const hemX = spec.skirtStyle === 'aline' ? hx + spec.length * 0.15 : hx;
    side = [[q - 0.5, bodLen - 2], ...bez([q - 0.5, bodLen - 2], [q - 1, bodLen + 4], [hx, hipY - 6], [hx, hipY], 8), [hemX, L - (spec.skirtStyle === 'aline' ? 1 : 0)], ...bez([hemX, L], [hemX * 0.6, L], [hemX * 0.3, L], [0, L], 6)];
  } else {
    side = [[wq + dartW, bodLen], [cbIn, bodLen]];
  }
  const o = { pts: [], sa: [] };
  const add = (arr, s) => { for (const p of arr) { o.pts.push(p); o.sa.push(s); } };
  add(top.slice(0, -1), SA);
  add([top[top.length - 1]], SA);
  add(side.slice(0, -1), SA);
  if (shift) { o.sa[o.sa.length - 1] = HEM; }
  add([side[side.length - 1]], back ? SA : 0);
  // first edge from centre-bottom up to neck is the centre line
  const f = fixClosed(o);
  // the edge from last point back to the first is CF/CB
  f.sa[f.sa.length - 1] = back ? (spec.closure === 'buttons' ? 0.01 : SA) : 0;
  const p = piece(back ? (shift ? 'Back dress' : 'Back bodice') : (shift ? 'Front dress' : 'Front bodice'), back ? 'Cut 2 (mirror)' : 'Cut 1 on fold', f, { fold: !back });
  if (dartW > 0.5) {
    const dx = back ? Math.min(q * 0.42, 9.5) : m.apex / 2, dTop = back ? ahY + 2 : bpY + 2;
    p.marks.push({ type: 'dart', pts: [[dx - dartW / 2, bodLen], [dx, dTop], [dx + dartW / 2, bodLen]] });
  }
  if (sideDart > 0.8 && !back) {
    const y = Math.min(bodLen - 6, Math.max(ahY + 3, bpY - 1));
    p.marks.push({ type: 'dart', pts: [[q - 0.2, y - sideDart / 2], [m.apex / 2 + 2.5, bpY], [q - 0.2, y + sideDart / 2]] });
  }
  p.grain = [[q * 0.5, ahY], [q * 0.5, bodLen - 3]];
  if (back && spec.closure === 'buttons') {
    p.marks.push({ type: 'note', at: [2, ahY + 4], text: 'Add 2 cm button stand + 5 cm facing at CB' });
    for (let i = 0; i < 5; i++) p.marks.push({ type: 'bh', at: [1, SNPy + neckDrop + 2 + i * (bodLen - 6) / 4] });
  }
  return p;
}

function sleeve(m, spec) {
  const bw = m.upperArm + 6, ch = spec.sleeves === 'cap' ? 9 : 12, len = spec.sleeves === 'cap' ? 5 : 13;
  const h = bw / 2;
  const pts = [[-h, ch], ...bez([-h, ch], [-h * 0.55, ch * 0.9], [-h * 0.45, 0], [0, 0], 12), ...bez([0, 0], [h * 0.45, 0], [h * 0.55, ch * 0.9], [h, ch], 12), [h - 1, ch + len], [-h + 1, ch + len]];
  const sa = pts.map(() => SA); sa[sa.length - 2] = 2.5; // hem edge
  const p = piece('Sleeve', 'Cut 2 (mirror)', { pts, sa });
  p.grain = [[0, 3], [0, ch + len - 2]];
  return p;
}

export function dressPieces(m, spec) {
  const out = [bodice(m, spec, false), bodice(m, spec, true)];
  if (spec.waistline !== 'none') {
    const empire = spec.waistline === 'empire';
    const W = (empire ? m.underbust + 3 : m.waist + 3);
    const L = spec.length + (empire ? m.backLength * 0.3 : 0);
    const skSpec = { ...spec, skirtStyle: spec.skirtStyle === 'pencil' && empire ? 'aline' : spec.skirtStyle };
    out.push(...skirtPieces(m, skSpec, { waistC: W, length: L, inDress: true }));
  } else if (spec.pockets) out.push(pocketBag());
  if (spec.sleeves === 'cap' || spec.sleeves === 'short') out.push(sleeve(m, spec));
  if (spec.sleeves === 'straps') out.push(rect('Strap', 'Cut 2', 4, m.backLength * 0.55 + 6, [1, 1, 1, 1], false));
  if (spec.belt && spec.belt.on) out.push(rect('Sash belt', 'Cut 2, join at centre back', 10, (m.waist + 70) / 2, [1, 1, 1, 1], false));
  return out;
}

export function allPieces(m, spec) {
  const ps = spec.type === 'dress' ? dressPieces(m, spec) : skirtPieces(m, spec);
  if (spec.type === 'skirt' && spec.belt && spec.belt.on) ps.push(rect('Sash belt', 'Cut 2, join at centre back', 10, (m.waist + 70) / 2, [1, 1, 1, 1], false));
  if (spec.band && spec.band.on) {
    const hemC = estimateHem(m, spec);
    ps.push(rect('Contrast hem band', 'Cut in contrast fabric, join to length', Math.min(140, hemC / 2 + 3), spec.band.width * 2, [SA, SA, SA, SA], false));
  }
  return ps;
}

export function estimateHem(m, spec) {
  const W = spec.type === 'dress' && spec.waistline === 'empire' ? m.underbust + 3 : m.waist + 2, L = spec.length;
  return { pencil: m.hip, straight: m.hip + 4, aline: m.hip + 4 + L * 0.8, gathered: (m.hip + 4) * 1.8, half: Math.PI * (W / Math.PI + L), circle: TAU * (W / TAU + L) }[spec.skirtStyle] || m.hip + 4;
}

// ---------- Cutting layout & yardage ----------
// Fabric folded lengthwise, right sides together: fold on the left (x = 0), selvedges on the right.
// Grain lines stay parallel to the fold. A 1 cm raster packs the real piece shapes (not their boxes).
const contrast = p => /contrast/i.test(p.cut);
const swapXY = a => a.map(([x, y]) => [y, x]);
function turned(p) { // long strips (waistband, bands) go with their length along the grain
  const w = p.box[2] - p.box[0], h = p.box[3] - p.box[1];
  if (!p.direct || p.direct.kind !== 'rect' || p.fold || w <= h) return p;
  return { ...p, cutLine: swapXY(p.cutLine), box: [p.box[1], p.box[0], p.box[3], p.box[2]], grain: [[p.box[1] + h / 2, p.box[0] + w * 0.15], [p.box[1] + h / 2, p.box[2] - w * 0.15]] };
}
// Build the shape to place: mode n = as is, f = mirrored, r = turned 180°, m = opened out (piece + its mirror, for "on fold" pieces on open fabric)
function shape(p, mode) {
  const X = ([x, y]) => mode === 'f' ? [-x, y] : mode === 'r' ? [-x, -y] : [x, y];
  let polys = [p.cutLine.map(X)], grain = p.grain ? p.grain.map(X) : null;
  if (mode === 'm') polys = [p.cutLine, p.cutLine.map(([x, y]) => [-x, y])];
  const all = polys.flat(), x0 = Math.min(...all.map(q => q[0])), y0 = Math.min(...all.map(q => q[1]));
  polys = polys.map(pl => pl.map(([x, y]) => [x - x0, y - y0]));
  if (grain) grain = grain.map(([x, y]) => [x - x0, y - y0]);
  if (mode === 'm' && grain) grain = grain.map(([x, y]) => [x + 3, y]);
  const pts = polys.flat();
  return { polys, grain, w: Math.max(...pts.map(q => q[0])), h: Math.max(...pts.map(q => q[1])) };
}
function inPoly(x, y, pl) { let c = false; for (let i = 0, j = pl.length - 1; i < pl.length; j = i++) { const [xi, yi] = pl[i], [xj, yj] = pl[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; }
function spans(s, gap) { // per 1 cm row: [from, to] columns covered (dilated by the gap)
  const H = Math.ceil(s.h) + 1, rows = [];
  for (let r = 0; r < H; r++) {
    let a = Infinity, b = -Infinity;
    for (const y of [r + 0.05, r + 0.5, r + 0.95]) for (const pl of s.polys) for (let i = 0, j = pl.length - 1; i < pl.length; j = i++) {
      const [xi, yi] = pl[i], [xj, yj] = pl[j];
      if ((yi > y) !== (yj > y)) { const x = (xj - xi) * (y - yi) / (yj - yi) + xi; a = Math.min(a, x); b = Math.max(b, x); }
    }
    rows.push(a === Infinity ? null : [Math.floor(a) - gap, Math.ceil(b) + gap]);
  }
  // dilate vertically
  return rows.map((_, r) => { let a = Infinity, b = -Infinity; for (let k = -gap; k <= gap; k++) { const q = rows[r + k]; if (q) { a = Math.min(a, q[0]); b = Math.max(b, q[1]); } } return a === Infinity ? null : [a, b]; });
}
function pack(items, W) {
  const cols = Math.floor(W), grid = [], placed = [];
  const row = y => { while (grid.length <= y) grid.push(new Uint8Array(cols + 2)); return grid[y]; };
  const free = (sp, x, y) => { for (let r = 0; r < sp.length; r++) { const s = sp[r]; if (!s) continue; const g = row(y + r); for (let c = Math.max(0, x + s[0]); c <= Math.min(cols, x + s[1]); c++) if (g[c]) return false; } return true; };
  for (const it of items) {
    let best = null;
    for (const v of it.variants) {
      const sp = spans(v, 1), maxX = it.atFold ? 0 : Math.floor(W - v.w);
      if (maxX < 0) continue;
      let found = null;
      for (let y = 0; !found && y < 5000; y++) for (let x = 0; x <= maxX; x++) if (free(sp, x, y)) { found = [x, y]; break; }
      if (found && (!best || found[1] + v.h < best.y + best.v.h - 0.5)) best = { v, sp, x: found[0], y: found[1] };
    }
    if (!best) continue;
    spans(best.v, 0).forEach((s, r) => { if (!s) return; const g = row(best.y + r); for (let c = Math.max(0, best.x + s[0]); c <= Math.min(cols, best.x + s[1]); c++) g[c] = 1; });
    placed.push({ p: it.p, ...best.v, x: best.x, y: best.y, mode: best.v.mode });
  }
  return { placed, H: placed.reduce((a, q) => Math.max(a, q.y + q.h), 0) };
}
function arrange(pieces, fabricWidth, turnable, allOpen) {
  const FW = fabricWidth / 2 - 1, OW = fabricWidth - 2; // usable width, 1 cm off the selvedges
  const folded = [], open = [], tooWide = [], noFit = [], split = [], skipped = [];
  const vs = (p, modes) => modes.map(md => ({ ...shape(p, md), mode: md }));
  const rot = p => turnable && p.direct && p.direct.kind === 'wedge';
  for (let p of pieces) {
    if (contrast(p)) { skipped.push(p.name); continue; }
    p = turned(p);
    const w = p.box[2] - p.box[0];
    if (w <= FW && !allOpen) {
      const n = /Cut 4/.test(p.cut) ? 2 : 1;
      for (let i = 0; i < n; i++) folded.push({ p, atFold: !!p.fold, variants: vs(p, rot(p) && !p.fold ? ['n', 'r'] : ['n']) });
      continue;
    }
    if (w > FW) tooWide.push(p.name);
    if (p.fold && w * 2 > OW) { split.push(p.name); p = { ...p, fold: false, cut: 'Cut 2 (mirror)' }; }
    if (p.fold) { open.push({ p, variants: vs(p, ['m']) }); continue; }
    if (w > OW) noFit.push(p.name);
    const n = /Cut 4/.test(p.cut) ? 4 : /Cut 2/.test(p.cut) ? 2 : 1;
    for (let i = 0; i < n; i++) open.push({ p, variants: vs(p, i % 2 ? (rot(p) ? ['f', 'r'] : ['f']) : (rot(p) ? ['n', 'r'] : ['n'])) });
  }
  const size = it => it.variants[0].w * it.variants[0].h;
  const order = a => a.sort((a, b) => (b.atFold || 0) - (a.atFold || 0) || size(b) - size(a));
  const A = pack(order(folded), FW), Bk = pack(order(open), OW);
  const total = A.H + (open.length ? Bk.H + 2 : 0);
  const metres = Math.ceil((total * 1.05 + 10) / 10) / 10; // +5 % for shrinking and straightening, +10 cm to square the ends
  return { fabricWidth, folded: A.placed, foldedH: A.H, open: Bk.placed, openH: open.length ? Bk.H : 0, metres, tooWide, noFit, split, skipped };
}
export function cutLayout(pieces, fabricWidth = 140) {
  const best = turnable => { // try: small pieces on the folded part, or everything on open fabric; keep the shorter
    const a = arrange(pieces, fabricWidth, turnable, false);
    if (!a.open.length) return a;
    const b = arrange(pieces, fabricWidth, turnable, true);
    return b.metres < a.metres ? b : a;
  };
  const L = best(true), N = best(false);
  if (N.metres <= L.metres) { N.napMetres = N.metres; return N; } // one-way layout is just as good
  L.napMetres = N.metres; return L;
}
export function yardage(pieces, fabricWidth = 140) { const L = cutLayout(pieces, fabricWidth); return { metres: L.metres, tooWide: L.tooWide }; }

const TINTS = ['#F3D9D4', '#E9DCC4', '#DCE3D6', '#E4D8E8', '#F6E6C9', '#D8E2EA'];
export function layoutSVG(L, labels = {}) {
  const tr = s => labels[s] || s;
  const W = L.fabricWidth / 2, pad = 6, gapY = L.open.length && L.folded.length ? 10 : 0;
  const fh = L.foldedH + 3, oh = L.openH + 3;
  const totalH = (L.folded.length ? fh : 0) + (L.open.length ? gapY + oh : 0);
  const VW = (L.open.length ? L.fabricWidth : W) + 22, VH = totalH + pad * 2;
  const names = [...new Set([...L.folded, ...L.open].map(q => q.p.name))];
  const tint = n => TINTS[names.indexOf(n) % TINTS.length];
  const g = [`<svg class="layout" viewBox="-6 ${-pad} ${VW} ${VH}" xmlns="http://www.w3.org/2000/svg">${DEFS}`];
  const ruler = (x, y0, h) => { for (let y = 10; y < h; y += 10) g.push(`<line x1="${x}" y1="${y0 + y}" x2="${x + (y % 50 ? 1.2 : 2.5)}" y2="${y0 + y}" stroke="#9A8F88" stroke-width="0.2"/>${y % 50 ? '' : `<text x="${x + 3.2}" y="${y0 + y + 0.8}" font-size="2" fill="#9A8F88">${y}</text>`}`); };
  const draw = (q, ox, oy) => {
    let out = '';
    for (const pl of q.polys) out += `<path d="M${pl.map(([x, y]) => (x + ox).toFixed(1) + ' ' + (y + oy).toFixed(1)).join(' L')} Z" fill="${tint(q.p.name)}" stroke="#2E2A28" stroke-width="0.25"/>`;
    if (q.grain) { const [[x1, y1], [x2, y2]] = q.grain; out += `<line x1="${(x1 + ox).toFixed(1)}" y1="${(y1 + oy).toFixed(1)}" x2="${(x2 + ox).toFixed(1)}" y2="${(y2 + oy).toFixed(1)}" stroke="#2E2A28" stroke-width="0.3" marker-start="url(#ar)" marker-end="url(#ar)"/>`; }
    const fs = Math.max(1.6, Math.min(3, q.w / 10));
    out += `<text x="${(ox + q.w / 2).toFixed(1)}" y="${(oy + q.h / 2).toFixed(1)}" font-size="${fs.toFixed(1)}" text-anchor="middle" font-family="Georgia" fill="#2E2A28">${tr(q.p.name)}</text>`;
    if (q.mode === 'm') out += `<line x1="${(ox + q.w / 2).toFixed(1)}" y1="${oy}" x2="${(ox + q.w / 2).toFixed(1)}" y2="${(oy + q.h).toFixed(1)}" stroke="#B8975A" stroke-width="0.3" stroke-dasharray="1 0.8"/>`;
    return out;
  };
  let y0 = 0;
  if (L.folded.length) {
    g.push(`<rect x="0" y="0" width="${W}" height="${fh}" fill="#FBF6EF" stroke="#C9B9A6" stroke-width="0.25"/>`);
    g.push(`<line x1="0" y1="0" x2="0" y2="${fh}" stroke="#B8975A" stroke-width="0.6" stroke-dasharray="2 1.2"/>`);
    g.push(`<text x="-2" y="${fh / 2}" font-size="2.2" fill="#B8975A" text-anchor="middle" transform="rotate(-90 -2 ${fh / 2})">${tr('FOLD')}</text>`);
    g.push(`<text x="${W + 9}" y="${fh / 2}" font-size="2.2" fill="#9A8F88" text-anchor="middle" transform="rotate(90 ${W + 9} ${fh / 2})">${tr('SELVEDGES')}</text>`);
    ruler(W, 0, fh);
    for (const q of L.folded) g.push(draw(q, q.x, q.y + 1.5));
    y0 = fh + gapY;
  }
  if (L.open.length) {
    g.push(`<text x="0" y="${y0 - 2.5}" font-size="2.4" fill="#7D726C" font-family="Georgia">${tr(L.folded.length ? 'Then open the rest of the fabric (single layer)' : 'Open fabric (single layer)')}</text>`);
    g.push(`<rect x="0" y="${y0}" width="${L.fabricWidth}" height="${oh}" fill="#FBF6EF" stroke="#C9B9A6" stroke-width="0.25"/>`);
    ruler(L.fabricWidth, y0, oh);
    for (const q of L.open) g.push(draw(q, q.x + 1, q.y + y0 + 1.5));
  }
  g.push('</svg>');
  return g.join('');
}

// Lay out all pieces on one big sheet for printing
export function sheetLayout(pieces, maxW = 90) {
  let x = 0, y = 0, rowH = 0; const placed = [];
  for (const p of pieces) {
    const w = p.box[2] - p.box[0], h = p.box[3] - p.box[1];
    if (x + w > maxW && x > 0) { x = 0; y += rowH + 4; rowH = 0; }
    placed.push({ p, dx: x - p.box[0], dy: y - p.box[1] });
    x += w + 4; rowH = Math.max(rowH, h);
  }
  return { placed, W: Math.max(maxW, ...placed.map(q => q.dx + q.p.box[2])), H: y + rowH };
}

const path = pts => 'M' + pts.map(p => p[0].toFixed(2) + ' ' + p[1].toFixed(2)).join(' L') + ' Z';

export function pieceSVG(p, dx = 0, dy = 0, opts = {}) {
  const g = [];
  g.push(`<g transform="translate(${dx.toFixed(2)} ${dy.toFixed(2)})">`);
  g.push(`<path d="${path(p.cutLine)}" fill="${opts.fill || '#FFF8F2'}" stroke="#2E2A28" stroke-width="0.12"/>`);
  g.push(`<path d="${path(p.pts)}" fill="none" stroke="#C98E8E" stroke-width="0.08" stroke-dasharray="0.6 0.4"/>`);
  if (p.fold) { const xs = p.pts.filter(q => Math.abs(q[0]) < 0.05); if (xs.length >= 2 || true) g.push(`<text x="-0.8" y="${((p.box[1] + p.box[3]) / 2).toFixed(1)}" font-size="1.3" fill="#B8975A" transform="rotate(-90 -0.8 ${((p.box[1] + p.box[3]) / 2).toFixed(1)})" text-anchor="middle">PLACE ON FOLD</text>`); }
  for (const mk of p.marks) {
    if (mk.type === 'dart') g.push(`<polyline points="${mk.pts.map(q => q.join(',')).join(' ')}" fill="none" stroke="#2E2A28" stroke-width="0.1"/>`);
    if (mk.type === 'bh') g.push(`<line x1="${mk.at[0]}" y1="${mk.at[1]}" x2="${mk.at[0] + 2}" y2="${mk.at[1]}" stroke="#2E2A28" stroke-width="0.25"/>`);
    if (mk.type === 'note') g.push(`<text x="${mk.at[0].toFixed(1)}" y="${mk.at[1].toFixed(1)}" font-size="1.1" fill="#7D726C">${mk.text}</text>`);
  }
  if (p.grain) { const [[x1, y1], [x2, y2]] = p.grain; g.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#2E2A28" stroke-width="0.12" marker-start="url(#ar)" marker-end="url(#ar)"/>`); }
  const cx = (p.box[0] + p.box[2]) / 2, cy = (p.box[1] + p.box[3]) / 2;
  const fs = Math.max(1.2, Math.min(2.6, (p.box[2] - p.box[0]) / 12));
  g.push(`<text x="${cx.toFixed(1)}" y="${(cy - fs).toFixed(1)}" font-size="${fs.toFixed(2)}" text-anchor="middle" font-family="Georgia" fill="#2E2A28">${p.name}</text>`);
  g.push(`<text x="${cx.toFixed(1)}" y="${(cy + fs * 0.4).toFixed(1)}" font-size="${(fs * 0.6).toFixed(2)}" text-anchor="middle" fill="#7D726C">${p.cut}</text>`);
  g.push('</g>');
  return g.join('');
}

export const DEFS = `<defs><marker id="ar" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="#2E2A28"/></marker></defs>`;

export function previewSVG(p) {
  const pad = 3, [x0, y0, x1, y1] = p.box;
  return `<svg viewBox="${x0 - pad} ${y0 - pad} ${x1 - x0 + 2 * pad} ${y1 - y0 + 2 * pad}" xmlns="http://www.w3.org/2000/svg">${DEFS}${pieceSVG(p)}</svg>`;
}

// Full-size SVG (1 unit = 1 cm) for print shops / A0
export function fullSVG(pieces, title) {
  const L = sheetLayout(pieces, 100);
  const body = L.placed.map(q => pieceSVG(q.p, q.dx + 2, q.dy + 6)).join('');
  const W = L.W + 6, H = L.H + 10;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W * 10}mm" height="${H * 10}mm" viewBox="0 0 ${W} ${H}">${DEFS}<text x="2" y="3" font-size="2" font-family="Georgia">${title} · seam allowance included (1.5 cm, hems as marked)</text><rect x="${W - 8}" y="1" width="5" height="5" fill="none" stroke="#2E2A28" stroke-width="0.1"/><text x="${W - 5.5}" y="4" font-size="0.9" text-anchor="middle">5 cm</text>${body}</svg>`;
}

// Tiled A4 pages: returns array of SVG strings each 19.4 x 28.1 cm
export function tiledPages(pieces, title) {
  pieces = pieces.filter(p => !p.direct);
  if (!pieces.length) return { pages: [], cols: 0, rows: 0 };
  const L = sheetLayout(pieces, 50);
  const TW = 18, TH = 26.5, cols = Math.ceil((L.W + 4) / TW), rows = Math.ceil((L.H + 8) / TH);
  const body = L.placed.map(q => pieceSVG(q.p, q.dx + 2, q.dy + 6, { fill: 'none' })).join('');
  const pages = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x = c * TW, y = r * TH;
    const hit = L.placed.some(q => { const bx0 = q.p.box[0] + q.dx + 2, by0 = q.p.box[1] + q.dy + 6, bx1 = q.p.box[2] + q.dx + 2, by1 = q.p.box[3] + q.dy + 6; return bx0 < x + TW && bx1 > x && by0 < y + TH && by1 > y; });
    if (!hit && !(r === 0 && c === 0)) continue;
    pages.push(`<svg xmlns="http://www.w3.org/2000/svg" width="194mm" height="281mm" viewBox="${x - 0.7} ${y - 0.7} 19.4 28.1">${DEFS}
<rect x="${x}" y="${y}" width="${TW}" height="${TH}" fill="none" stroke="#B8975A" stroke-width="0.05" stroke-dasharray="0.4 0.3"/>
${body}
${r === 0 && c === 0 ? `<text x="${x + 1}" y="${y + 1.8}" font-size="1.2" font-family="Georgia">${title}</text><text x="${x + 1}" y="${y + 3}" font-size="0.6">Print at 100% / "Actual size". Check the 5 cm square first.</text><rect x="${x + 12}" y="${y + 0.8}" width="5" height="5" fill="none" stroke="#000" stroke-width="0.06"/><text x="${x + 14.5}" y="${y + 3.5}" font-size="0.7" text-anchor="middle">5 cm</text>` : ''}
<text x="${x + TW - 0.3}" y="${y + TH - 0.3}" font-size="0.8" text-anchor="end" fill="#B8975A">${String.fromCharCode(65 + r)}${c + 1}</text>
<circle cx="${x}" cy="${y}" r="0.25" fill="#B8975A"/><circle cx="${x + TW}" cy="${y}" r="0.25" fill="#B8975A"/><circle cx="${x}" cy="${y + TH}" r="0.25" fill="#B8975A"/><circle cx="${x + TW}" cy="${y + TH}" r="0.25" fill="#B8975A"/>
</svg>`);
  }
  return { pages, cols, rows };
}
