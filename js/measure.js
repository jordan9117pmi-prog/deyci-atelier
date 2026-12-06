// Hologram look and "red ribbon" measuring tool on the avatar.
// Hover or tap a part of the body: a red ribbon appears around it. Drag it sideways to make the
// measurement bigger or smaller, or up and down for heights and lengths. The number updates live.
import * as THREE from 'three';

const TAU = Math.PI * 2;
const ellipseC = (a, b) => Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b)));

// ---------- hologram material ----------
export function holoMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: true, side: THREE.FrontSide,
    uniforms: { uFill: { value: new THREE.Color('#0B5FA5') }, uLine: { value: new THREE.Color('#3EB8F5') }, uLines: { value: 85.0 } },
    vertexShader: `#include <common>
      #include <skinning_pars_vertex>
      varying vec3 vN; varying vec3 vW; varying vec3 vV;
      void main(){
        #include <beginnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        vec4 w = modelMatrix * vec4(transformed, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * objectNormal);
        vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform vec3 uFill; uniform vec3 uLine; uniform float uLines; varying vec3 vN; varying vec3 vW; varying vec3 vV;
      void main(){
        vec3 n = normalize(vN);
        float ndv = abs(dot(n, vV));
        float fr = pow(1.0 - ndv, 2.5);
        float shade = 0.55 + 0.45 * max(dot(n, normalize(vec3(0.3, 0.6, 0.8))), 0.0);
        // thin bright scan lines, anti-aliased with screen-space derivatives
        float f = vW.y * uLines;
        float w = fwidth(f) * 1.2;
        float d = abs(fract(f) - 0.5);
        float line = 1.0 - smoothstep(0.17 - w, 0.17 + w, d);
        vec3 col = mix(uFill * 0.75, uLine * 1.25, line) * shade + vec3(0.25, 0.7, 1.0) * fr * 0.9;
        float a = mix(0.5, 1.0, line) + fr * 0.35;
        gl_FragColor = vec4(col, clamp(a, 0.0, 1.0));
      }`
  });
}

// ---------- where each measurement lives on the body (all in cm, body space) ----------
// kind: 'C' = circumference (drag sideways), 'H' = height/length (drag up/down), 'W' = width (drag sideways)
function arm(m, B, s, f) {
  const sh = B.L.shoulder, total = m.armLength, ang = 0.21, x0 = s * (m.shoulder / 2 - 2.6), d = total * f;
  return [x0 + s * Math.sin(ang) * d, sh - 2.5 - Math.cos(ang) * d, -0.8];
}
export function ribbons(B, A = null) {
  const { L, m } = B, out = [];
  const torsoRing = (key, label, y, C, extra = {}) => {
    const r = B.torso(y), k = C / ellipseC(r.a, r.b) * 1.02;
    out.push({ key, label, kind: 'C', c: [0, y, 0], a: r.a * k, b: r.b * k, C, ...extra });
  };
  torsoRing('bust', 'Bust', L.bust, m.bust, { zOff: 1.2 });
  torsoRing('underbust', 'Underbust', L.underbust, m.underbust);
  torsoRing('waist', 'Waist', L.W, m.waist, { vKey: 'backLength', vSign: -1 });
  torsoRing('hip', 'Hip', L.hip, m.hip, { vKey: 'hipDepth', vSign: -1 });
  const nr = m.neck / TAU * 1.06;
  out.push({ key: 'neck', label: 'Neck', kind: 'C', c: [0, L.neck + 1, -0.2], a: nr, b: nr * 0.95, C: m.neck });
  const bi = (A && A.bicep) || arm(m, B, 1, 0.22), wr = (A && A.wrist) || arm(m, B, 1, 0.97);
  out.push({ key: 'upperArm', label: 'Bicep', kind: 'C', c: bi, a: m.upperArm / TAU * 1.08, b: m.upperArm / TAU * 1.08, C: m.upperArm, tilt: 0.21 });
  out.push({ key: 'wrist', label: 'Wrist', kind: 'C', c: wr, a: m.wrist / TAU * 1.12, b: m.wrist / TAU * 1.12, C: m.wrist, tilt: 0.21, vKey: 'armLength', vSign: -1 });
  const lk = B.leg(L.knee), la = B.leg(13);
  out.push({ key: 'waistToKnee', label: 'Waist to knee', kind: 'H', c: (A && A.knee) || [lk.x, L.knee, 0], a: lk.r * 1.25, b: lk.r * 1.2, C: m.waistToKnee, vSign: -1 });
  out.push({ key: 'ankle', label: 'Ankle', kind: 'C', c: (A && A.ankle) || [la.x, 13, 0], a: m.ankle / TAU * 1.12, b: m.ankle / TAU * 1.12, C: m.ankle, vKey: 'pantLength', vSign: -1 });
  out.push({ key: 'height', label: 'Height', kind: 'H', c: [0, (A && A.top ? A.top : m.height) + 0.5, 0.5], a: 9, b: 9, C: m.height, vSign: 1, flat: true });
  out.push({ key: 'shoulder', label: 'Cross shoulder', kind: 'W', c: [0, L.shoulder + 0.5, -1], half: m.shoulder / 2, C: m.shoulder });
  return out;
}

function ribbonGeometry(r, thick) {
  if (r.kind === 'W') {
    const g = new THREE.CylinderGeometry(thick, thick, r.half * 2, 10); g.rotateZ(Math.PI / 2); return g;
  }
  const pts = [];
  for (let i = 0; i < 72; i++) { const t = i / 72 * TAU; pts.push(new THREE.Vector3(Math.sin(t) * r.a, 0, Math.cos(t) * r.b + (r.zOff && Math.cos(t) > 0 ? r.zOff * Math.cos(t) ** 4 : 0))); }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 96, thick, 8, true);
}

export class MeasureTool {
  constructor(stage, { onChange, onSelect, label }) {
    this.s = stage; this.onChange = onChange; this.onSelect = onSelect; this.labelOf = label || (x => x);
    this.group = new THREE.Group(); stage.root.add(this.group);
    this.ray = new THREE.Raycaster(); this.ptr = new THREE.Vector2();
    this.items = []; this.sel = null; this.hover = null; this.drag = null;
    this.tag = document.createElement('div'); this.tag.className = 'mtag'; this.tag.hidden = true; stage.el.appendChild(this.tag);
    stage.el._mt = this;
    const el = stage.renderer.domElement;
    this.h = {
      down: e => this.down(e), move: e => this.move(e), up: e => this.up(e),
      leave: () => { if (!this.drag) { this.hover = null; this.paint(); } }
    };
    el.addEventListener('pointerdown', this.h.down, { capture: true });
    el.addEventListener('pointermove', this.h.move);
    window.addEventListener('pointerup', this.h.up);
    window.addEventListener('pointercancel', this.h.up);
    el.addEventListener('pointerleave', this.h.leave);
  }
  detach() {
    const el = this.s.renderer.domElement;
    el.removeEventListener('pointerdown', this.h.down, { capture: true });
    el.removeEventListener('pointermove', this.h.move);
    window.removeEventListener('pointerup', this.h.up);
    window.removeEventListener('pointercancel', this.h.up);
    el.removeEventListener('pointerleave', this.h.leave);
    this.clear(); this.s.root.remove(this.group); this.tag.remove(); this.s.controls.enabled = true;
  }
  clear() { for (const it of this.items) { it.vis.geometry.dispose(); it.hit.geometry.dispose(); } this.group.clear(); this.items = []; }
  update(B) { // rebuild ribbons from the current body (keeps selection)
    this.B = B;
    if (this.drag) { this.pending = true; return; } // wait until the finger is lifted
    this.pending = false; this.clear();
    const red = new THREE.MeshBasicMaterial({ color: '#E8323F', transparent: true, opacity: 0.95, depthTest: false });
    const ghost = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
    for (const r of ribbons(B, this.s.anchors)) {
      const vis = new THREE.Mesh(ribbonGeometry(r, 0.45), red.clone()), hit = new THREE.Mesh(ribbonGeometry(r, 2.4), ghost);
      for (const o of [vis, hit]) { o.position.set(...r.c); if (r.tilt) o.rotation.z = r.tilt; }
      vis.renderOrder = 10; hit.userData.r = r;
      this.group.add(vis, hit); this.items.push({ r, vis, hit });
    }
    this.paint();
  }
  item(key) { return this.items.find(i => i.r.key === key); }
  select(key) { this.sel = key; this.paint(); }
  paint() {
    for (const it of this.items) {
      const on = it.r.key === this.sel || it.r.key === this.hover || (this.drag && this.drag.key === it.r.key);
      it.vis.visible = on || this.showAll;
      it.vis.material.opacity = on ? 1 : 0.5;
    }
    const key = (this.drag && this.drag.key) || this.hover || this.sel, it = key && this.item(key);
    if (it) {
      const v = this.drag ? this.drag.value : it.r.C;
      this.tag.innerHTML = `<b>${this.labelOf(it.r.label)}</b> ${(+v).toFixed(1)} cm${this.drag && this.drag.vKey && this.drag.axis === 'v' ? `<span>${this.labelOf(this.drag.vLabel)} ${(+this.drag.vValue).toFixed(1)} cm</span>` : ''}`;
      const p = new THREE.Vector3(...it.r.c).multiplyScalar(0.01).project(this.s.camera), w = this.s.el.clientWidth, h = this.s.el.clientHeight;
      this.tag.style.left = Math.min(w - 150, Math.max(8, (p.x + 1) / 2 * w + 40)) + 'px';
      this.tag.style.top = Math.min(h - 40, Math.max(8, (1 - p.y) / 2 * h - 16)) + 'px';
      this.tag.hidden = false;
    } else this.tag.hidden = true;
  }
  pick(e) {
    const rc = this.s.renderer.domElement.getBoundingClientRect();
    this.ptr.set((e.clientX - rc.left) / rc.width * 2 - 1, -((e.clientY - rc.top) / rc.height) * 2 + 1);
    this.ray.setFromCamera(this.ptr, this.s.camera);
    const hits = this.ray.intersectObjects(this.items.map(i => i.hit), false);
    return hits.length ? hits[0].object.userData.r : null;
  }
  cmPerPx(c) {
    const cam = this.s.camera, d = new THREE.Vector3(...c).multiplyScalar(0.01).distanceTo(cam.position);
    return 2 * d * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) / this.s.renderer.domElement.clientHeight * 100;
  }
  down(e) {
    const r = this.pick(e); if (!r) return;
    e.stopPropagation(); e.preventDefault();
    this.s.controls.enabled = false;
    const sx = new THREE.Vector3(...r.c).multiplyScalar(0.01).project(this.s.camera), rc = this.s.renderer.domElement.getBoundingClientRect();
    const cx = rc.left + (sx.x + 1) / 2 * rc.width;
    const side = r.kind === 'H' ? 0 : (e.clientX >= cx ? 1 : -1);
    const cur = this.B.m;
    this.drag = { key: r.key, r, x0: e.clientX, y0: e.clientY, v0: r.C, value: r.C, side, k: this.cmPerPx(r.c), axis: null,
      vKey: r.vKey, vLabel: r.vKey ? ({ backLength: 'Centre back length', hipDepth: 'Hip depth', armLength: 'Arm length', pantLength: 'Waist to ankle' })[r.vKey] : null, vV0: r.vKey ? cur[r.vKey] : 0, vValue: r.vKey ? cur[r.vKey] : 0 };
    this.sel = r.key; this.onSelect && this.onSelect(r.key);
    this.s.renderer.domElement.setPointerCapture?.(e.pointerId);
    this.paint();
  }
  move(e) {
    if (!this.drag) { if (e.pointerType === 'mouse') { const r = this.pick(e); const k = r ? r.key : null; if (k !== this.hover) { this.hover = k; this.s.renderer.domElement.style.cursor = k ? 'grab' : ''; this.paint(); } } return; }
    const d = this.drag, dx = e.clientX - d.x0, dy = e.clientY - d.y0;
    if (!d.axis && Math.hypot(dx, dy) > 6) d.axis = d.r.kind === 'H' ? 'v' : (Math.abs(dy) > Math.abs(dx) * 1.4 && d.vKey ? 'v' : 'h');
    if (!d.axis) return;
    const snap = v => Math.round(v * 2) / 2;
    if (d.axis === 'h') {
      const da = dx * d.k * d.side; // change of the ribbon's half-width in cm
      if (d.r.kind === 'W') d.value = snap(Math.max(20, d.v0 + 2 * da));
      else d.value = snap(Math.max(5, d.v0 + 1.2 * da)); // gentle: about 1 cm per 3 px at full-body zoom
      this.onChange(d.key, d.value);
      const it = this.item(d.key); if (it) { const f = d.r.kind === 'W' ? d.value / d.v0 : d.value / d.v0; if (d.r.kind === 'W') it.vis.scale.set(f, 1, 1); else it.vis.scale.set(f, 1, f); }
    } else {
      const dyc = -dy * d.k;
      if (d.r.kind === 'H') {
        d.value = snap(Math.max(5, d.v0 + dyc * (d.r.vSign || 1)));
        this.onChange(d.key, d.value);
        const it = this.item(d.key); if (it) it.vis.position.y = d.r.c[1] + dyc;
      } else {
        d.vValue = snap(Math.max(5, d.vV0 + dyc * (d.r.vSign || 1)));
        this.onChange(d.vKey, d.vValue);
        const it = this.item(d.key); if (it) it.vis.position.y = d.r.c[1] + dyc;
      }
    }
    this.paint();
  }
  up() {
    if (!this.drag) return;
    this.drag = null; this.s.controls.enabled = true;
    if (this.pending && this.B) this.update(this.B); else this.paint();
  }
}
