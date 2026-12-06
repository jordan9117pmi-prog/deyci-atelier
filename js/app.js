import { db, uid, fileToDataURL } from './db.js';
import { MEASURES, defaultMeasures, withDerived, newSpec, parseDescription, cleanSpec, lengthFor, LENGTHS, SKIRT_STYLES } from './garments.js';
import { Stage } from './avatar.js';
import { MeasureTool } from './measure.js';
import { plan, MACHINE } from './workshop.js';
import { previewSVG, tiledPages, fullSVG, cutLayout, layoutSVG } from './pattern.js';
import { ai } from './ai.js';
import { ES } from './i18n.js';
import { LESSONS, practiceSheets } from './school.js';

// ---------- basics ----------
let LANG = localStorage.getItem('lang') || 'en';
const t = s => (LANG === 'es' && ES[s]) || s;
const L = o => o ? (o[LANG] || o.en) : '';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const view = $('#view');
function toast(msg) { const el = $('#toast'); el.textContent = msg; el.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('show'), 2600); }
function applyStatic() {
  document.documentElement.lang = LANG;
  $('#langBtn').textContent = LANG === 'en' ? 'ES' : 'EN';
  $$('[data-i18n]').forEach(el => { el.dataset.en ??= el.textContent; el.textContent = t(el.dataset.en); });
}
$('#langBtn').onclick = () => { LANG = LANG === 'en' ? 'es' : 'en'; localStorage.setItem('lang', LANG); applyStatic(); route(); };

const LABEL = {
  pencil: 'Pencil', straight: 'Straight', aline: 'A-line', gathered: 'Gathered', half: 'Half circle', circle: 'Full circle',
  zip: 'Zip', elastic: 'Elastic waist', buttons: 'Buttons', shirring: 'Shirred (elastic thread)',
  natural: 'Natural waist', empire: 'Empire (under bust)', none: 'Shift (no waist seam)',
  round: 'Round', v: 'V-neck', square: 'Square', straps: 'Straps', sleeveless: 'Sleeveless', cap: 'Cap sleeves', short: 'Short sleeves',
  skirt: 'Skirt', dress: 'Dress', draft: 'Draft', almost: 'Almost ready', made: 'Made',
  mini: 'Mini', 'above knee': 'Above knee', knee: 'Knee', midi: 'Midi', maxi: 'Maxi'
};
const lab = k => t(LABEL[k] || k);

// ---------- profile & stage ----------
async function profile() {
  const p = await db.getKV('profile', null);
  if (p) {
    p.m = withDerived(p.m); p.hair = p.hair || { style: 'long', color: '#2B1D16' }; p.look = p.look || 'basic'; p.eyes = p.eyes || '#5A3A22';
    if (p.lv !== 2) { p.look = 'basic'; p.lv = 2; await db.setKV('profile', p); } // for now designs use the mannequin built from her measurements
    return p;
  }
  return { m: defaultMeasures(), skin: '#C99A74', hair: { style: 'long', color: '#2B1D16' }, look: 'basic', lv: 2, eyes: '#5A3A22', photo: null, history: [], name: 'Deyci' };
}
let stage = null;
// Her 3D avatar: one uploaded on this device wins; otherwise the one that ships with the app (avatar/deyci.glb)
let builtinGLB;
async function avatarGLB() {
  const own = await db.getKV('avatarGLB', null); if (own) return own;
  if (builtinGLB === undefined) builtinGLB = fetch('avatar/deyci.glb').then(r => r.ok ? r.blob() : null).catch(() => null);
  return builtinGLB;
}
async function showBody(s, p, m = p.m, look = p.look) { const glb = look === 'real' ? await avatarGLB() : null; return s.setBody(m, p.skin, p.hair, look, p.eyes, glb); }
function getStage() { if (!stage) stage = new Stage(); return stage; }
function mountStage(container, label) {
  const s = getStage();
  container.appendChild(s.el);
  s.el.querySelector('.stage-tools')?.remove(); s.el.querySelector('.stage-label')?.remove(); s.el.querySelector('.stage-hint')?.remove();
  s.el.insertAdjacentHTML('beforeend', `<div class="stage-hint">${t('Drag to turn · pinch or scroll to zoom')}</div>
    <div class="stage-tools"><button data-z="in" title="Zoom in">＋</button><button data-z="out" title="Zoom out">－</button><button data-v="full" title="Full">⤢</button><button data-v="face" title="Face">☺</button><button data-v="top" title="Top">◠</button><button data-v="back" title="Back">⟲</button><button data-spin title="360°">↻</button></div>
    ${label ? `<div class="stage-label">${esc(label)}</div>` : ''}`);
  s.el.querySelector('[data-z=in]').onclick = () => s.zoom(0.8);
  s.el.querySelector('[data-z=out]').onclick = () => s.zoom(1.25);
  $$('[data-v]', s.el).forEach(b => b.onclick = () => s.view(b.dataset.v));
  s.el.querySelector('[data-spin]').onclick = e => { e.currentTarget.style.background = s.spin() ? 'var(--blush)' : ''; };
  requestAnimationFrame(() => { s.resize(); s.view('full'); });
  return s;
}
function parkStage() { if (stage) { if (stage.hideBody) { stage.hideBody = false; stage.setLayers(stage.layers); } if (stage.measure) { stage.measure.detach(); stage.measure = null; } if (stage.holo) stage.setHolo(false); } if (stage && stage.el.parentNode) { stage.spin(false); $('#stageHome').appendChild(stage.el); } }

async function fabricUrl(spec) {
  if (!spec.fabricId) return null;
  const f = await db.get('fabrics', spec.fabricId); return f ? f.photo : null;
}

// ---------- router ----------
const routes = {};
async function route() {
  if ($('#modal').open) $('#modal').close();
  parkStage();
  const [, name = 'designs', id] = (location.hash || '#/designs').split('/');
  $$('#tabs a').forEach(a => a.classList.toggle('on', a.dataset.tab === name || (name === 'design' && a.dataset.tab === 'designs') || (name === 'workshop' && a.dataset.tab === 'designs') || (name === 'collection' && a.dataset.tab === 'closet')));
  view.innerHTML = '';
  window.scrollTo(0, 0);
  try { await (routes[name] || routes.designs)(id); } catch (e) { console.error(e); view.innerHTML = `<div class="empty"><div class="big">${t('Something went wrong')}</div>${esc(e.message)}</div>`; }
}
window.addEventListener('hashchange', route);

// ---------- modal ----------
function modal(html, onMount) {
  const d = $('#modal'), body = $('#modalBody');
  body.innerHTML = html + `<div class="row" style="justify-content:flex-end;margin-top:16px"><button class="btn ghost" value="cancel">${t('Close')}</button></div>`;
  d.showModal(); onMount && onMount(body, () => d.close());
  return d;
}
const confirmBox = (msg) => new Promise(res => {
  const d = modal(`<h3>${esc(msg)}</h3><div class="row"><button type="button" class="btn rose" id="yes">${t('Yes')}</button></div>`, (b, close) => { $('#yes', b).onclick = () => { close(); res(true); }; });
  d.addEventListener('close', () => res(false), { once: true });
});

// ---------- DESIGNS ----------
routes.designs = async () => {
  const [designs, p] = await Promise.all([db.all('designs'), profile()]);
  const filter = sessionStorage.getItem('dfilter') || 'all';
  const shown = designs.filter(d => filter === 'all' || d.status === filter);
  const stale = !p.history.length || Date.now() - p.history[p.history.length - 1].date > 31 * 864e5;
  view.innerHTML = `
  ${stale ? `<div class="notice row"><div><b>${t('Time to update your measurements')}</b><div class="small muted">${t('Your avatar is only as good as your numbers. It takes 5 minutes.')}</div></div><span class="spacer"></span><a class="btn sm" href="#/me">${t('Update')}</a></div>` : ''}
  <div class="hero"><div><div class="eyebrow">${t('The studio')}</div><h1>${t('Your designs')}</h1></div>
    <div class="row"><button class="btn ghost" data-new="skirt">＋ ${t('Skirt')}</button><button class="btn ghost" data-new="dress">＋ ${t('Dress')}</button><button class="btn rose" data-new="describe">✦ ${t('Describe an idea')}</button><a class="btn ghost" href="#/school">✎ ${t('Sewing school')}</a></div></div>
  <div class="chips" style="margin-bottom:14px">${['all', 'draft', 'almost', 'made'].map(f => `<button class="chip ${f === filter ? 'on' : ''}" data-f="${f}">${f === 'all' ? t('All') : lab(f)}</button>`).join('')}</div>
  ${shown.length ? `<div class="grid">${shown.map(designCard).join('')}</div>` :
      `<div class="empty"><div class="big">${t('Your first design starts here')}</div>${t('Pick a fabric, describe what you imagine (or dictate it), and try it on your avatar.')}</div>`}`;
  $$('[data-f]').forEach(b => b.onclick = () => { sessionStorage.setItem('dfilter', b.dataset.f); route(); });
  $$('[data-new]').forEach(b => b.onclick = () => createDesign(b.dataset.new));
  $$('[data-open]').forEach(c => c.onclick = () => location.hash = '#/design/' + c.dataset.open);
  $$('[data-deld]').forEach(b => b.onclick = async e => { e.stopPropagation(); if (await confirmBox(t('Delete this design?'))) { await db.del('designs', b.dataset.deld); route(); } });
  refreshThumbs(shown, p);
};
// Pictures made with an older avatar are redrawn on the mannequin in underwear, one at a time
const THUMB_V = 3;
async function refreshThumbs(list, p) {
  const old = list.filter(d => d.tv !== THUMB_V); if (!old.length) return;
  const s = getStage(), here = location.hash;
  if (s.el.parentNode?.id !== 'stageHome') return;
  await showBody(s, p);
  for (const d of old) {
    if (location.hash !== here || s.el.parentNode?.id !== 'stageHome') return; // she moved on: stop
    await s.setGarment(d, await fabricUrl(d));
    d.thumb = await thumb(s); d.tv = THUMB_V; await db.put('designs', d);
    const img = document.querySelector(`[data-open="${d.id}"] .ph`); if (img) img.innerHTML = `<img src="${d.thumb}" alt="">`;
  }
  await s.setGarment(null);
}
function designCard(d) {
  const badge = d.status === 'made' ? `<span class="badge made">✓ ${lab('made')}</span>` : d.status === 'almost' ? `<span class="badge almost">${lab('almost')}</span>` : '';
  return `<div class="card click" data-open="${d.id}"><div class="ph">${d.thumb ? `<img src="${d.thumb}" alt="">` : '<span class="ph-empty">✦</span>'}</div>${badge}
  <div class="meta"><b>${esc(d.name)}</b><span class="small muted">${lab(d.type)} · ${lab(d.skirtStyle)}</span><div class="row" style="margin-top:8px;gap:6px"><a class="btn ghost sm" href="#/workshop/${d.id}" onclick="event.stopPropagation()">✂ ${t('Workshop')}</a><span class="spacer"></span><button class="btn ghost sm" data-deld="${d.id}" title="${t('Delete')}" style="color:var(--bad)">🗑 ${t('Delete')}</button></div></div></div>`;
}
async function createDesign(kind, extra = {}) {
  const p = await profile();
  const spec = { ...newSpec(kind === 'dress' ? 'dress' : 'skirt', p.m), id: uid(), ...extra };
  if (!extra.name) spec.name = t(spec.type === 'dress' ? 'New dress' : 'New skirt');
  await db.put('designs', spec);
  sessionStorage.setItem('dtab', kind === 'describe' || extra.sourceBase ? 'describe' : 'edit');
  location.hash = '#/design/' + spec.id;
}

// ---------- DESIGN STUDIO ----------
routes.design = async (id) => {
  let d = await db.get('designs', id);
  if (!d) { location.hash = '#/designs'; return; }
  const p = await profile();
  const fabrics = await db.all('fabrics');
  const tab = sessionStorage.getItem('dtab') || 'fit';
  view.innerHTML = `<div class="hero"><div><div class="eyebrow"><a href="#/designs">← ${t('Designs')}</a></div><h1 id="dname">${esc(d.name)}</h1></div>
    <div class="row"><button class="btn ghost sm" id="share">⤴ ${t('Share')}</button><a class="btn gold" href="#/workshop/${d.id}">✂ ${t('Workshop')}</a></div></div>
    <div class="studio"><div id="stageSlot"></div><div class="panel" id="side"></div></div>`;
  const s = mountStage($('#stageSlot'));
  await showBody(s, p);
  let pending = 0;
  const redraw = async (save = true) => {
    const my = ++pending;
    await s.setGarment(d, await fabricUrl(d));
    if (my !== pending) return;
    if (save) { clearTimeout(redraw.t); redraw.t = setTimeout(async () => { d.thumb = await thumb(s); d.tv = THUMB_V; await db.put('designs', d); }, 700); }
  };
  const fresh = d.thumb && d.tv === THUMB_V;
  await redraw(!fresh);
  if (!fresh) { d.thumb = await thumb(s); d.tv = THUMB_V; await db.put('designs', d); }
  $('#share').onclick = () => shareDesign(d, s);

  const side = $('#side');
  const renderSide = (which) => {
    sessionStorage.setItem('dtab', which);
    side.innerHTML = `<div class="tabs2">${[['describe', t('Describe')], ['edit', t('Edit')], ['fit', t('Fitting room')], ['info', t('Details')]].map(([k, v]) => `<button data-t="${k}" class="${k === which ? 'on' : ''}">${v}</button>`).join('')}</div><div id="sideBody"></div>`;
    $$('[data-t]', side).forEach(b => b.onclick = () => renderSide(b.dataset.t));
    ({ describe: sideDescribe, edit: sideEdit, fit: sideFit, info: sideInfo })[which]($('#sideBody'));
  };
  const fabPicker = () => `<div class="fab-pick"><div class="sw ${!d.fabricId ? 'on' : ''}" data-fab="" style="background:${d.color}" title="${t('Plain colour')}"></div>${fabrics.map(f => `<div class="sw ${d.fabricId === f.id ? 'on' : ''}" data-fab="${f.id}" title="${esc(f.name)}" style="background-image:url('${f.photo}')"></div>`).join('')}<a class="sw" href="#/fabrics" style="display:grid;place-items:center;text-decoration:none;border:1px dashed var(--gold)">＋</a></div>`;
  const bindFab = (root) => $$('[data-fab]', root).forEach(el => el.onclick = () => { d.fabricId = el.dataset.fab || null; $$('[data-fab]', root).forEach(x => x.classList.toggle('on', x === el)); redraw(); });

  function sideDescribe(el) {
    const base = d.sourceBase;
    el.innerHTML = `<p class="muted small">${t('Choose a fabric, then describe the piece. You can type or dictate in English or Spanish.')}</p>
      <label class="f">${t('Fabric')}</label>${fabPicker()}
      ${base ? `<label class="f">${t('Inspiration')}</label><div class="thumbs" id="baseThumb"></div>` : ''}
      <label class="f">${t('Your idea')}</label>
      <div class="row" style="align-items:flex-start"><textarea id="idea" placeholder="${t('e.g. A midi A-line skirt with a gold band at the hem and pockets')}">${esc(d.prompt || '')}</textarea><button class="mic" id="mic" title="${t('Dictate')}">🎙</button></div>
      <div class="row" style="margin-top:10px"><button class="btn rose" id="make">✦ ${t('Create design')}</button><span class="small muted" id="aiNote"></span></div>`;
    bindFab(el);
    if (base) db.get('base', base).then(b => { if (b) $('#baseThumb').innerHTML = `<img src="${b.photo}" alt="">`; });
    ai.cfg().then(c => $('#aiNote').textContent = c.url ? t('Using Claude') : t('Offline mode (add the AI helper in Settings for smarter results)'));
    dictation($('#mic'), $('#idea'));
    $('#make').onclick = async () => {
      const text = $('#idea').value.trim();
      d.prompt = text;
      const btn = $('#make'); btn.disabled = true; btn.textContent = t('Designing…');
      try {
        const c = await ai.cfg();
        let next;
        if (c.url) {
          const fab = d.fabricId ? await db.get('fabrics', d.fabricId) : null;
          const img = base ? (await db.get('base', base))?.photo : null;
          const r = await ai.spec(text, strip(d), fab && { name: fab.name, composition: fab.composition, kind: fab.kind, weight: fab.weight }, img);
          next = cleanSpec(r.spec || r, p.m, d);
        } else next = parseDescription(text, p.m, d);
        Object.assign(d, next, { id: d.id, fabricId: d.fabricId, status: d.status, collections: d.collections, thumb: d.thumb, sourceBase: d.sourceBase, prompt: text });
        if (isDefaultName(d.name)) d.name = await autoName(d);
        $('#dname').textContent = d.name;
        await redraw(); toast(t('Design updated. Try it in the fitting room.'));
        renderSide('fit');
      } catch (e) { toast(e.message); }
      btn.disabled = false; btn.textContent = '✦ ' + t('Create design');
    };
  }

  function seg(key, opts, val, onPick) {
    return `<div class="seg" data-seg="${key}">${opts.map(o => `<button class="${o === val ? 'on' : ''}" data-v="${o}">${lab(o)}</button>`).join('')}</div>`;
  }
  function bindSegs(el, after) {
    $$('[data-seg]', el).forEach(g => $$('button', g).forEach(b => b.onclick = () => {
      const k = g.dataset.seg; let v = b.dataset.v;
      if (k === 'lengthPreset') d.length = lengthFor(v, p.m); else d[k] = v;
      $$('button', g).forEach(x => x.classList.toggle('on', x === b));
      redraw(); after && after(k);
    }));
  }
  const lay = () => ({ bra: d.type !== 'dress', panty: false, ...(d.layers || {}) });
  function sideEdit(el) {
    el.innerHTML = `<div class="ctrl"><div class="lab">${t('Garment')}</div>${seg('type', ['skirt', 'dress'], d.type)}</div>
      <div class="ctrl"><div class="lab">${t('Skirt shape')}</div>${d.type === 'dress' && d.waistline === 'none' ? `<div class="small muted">${t('A shift dress has no waist seam, so it hangs straight from the bust. Choose Natural waist or Empire to give it a skirt shape.')}</div>` : seg('skirtStyle', SKIRT_STYLES, d.skirtStyle)}</div>
      <div class="ctrl"><div class="lab">${t('Length')}</div>${seg('lengthPreset', LENGTHS, null)}</div>
      <div class="ctrl"><div class="lab">${t('Closure')}</div>${seg('closure', ['zip', 'elastic', 'buttons', 'shirring'], d.closure)}</div>
      ${d.type === 'dress' ? `
      <div class="ctrl"><div class="lab">${t('Waistline')}</div>${seg('waistline', ['natural', 'empire', 'none'], d.waistline)}</div>
      <div class="ctrl"><div class="lab">${t('Neckline')}</div>${seg('neckline', ['round', 'v', 'square'], d.neckline)}</div>
      <div class="ctrl"><div class="lab">${t('Sleeves')}</div>${seg('sleeves', ['straps', 'sleeveless', 'cap', 'short'], d.sleeves)}</div>` : ''}
      <div class="ctrl"><div class="lab">${t('Fabric')}</div>${fabPicker()}<div class="row" style="margin-top:8px"><span class="small muted">${t('Plain colour')}</span><input type="color" id="col" value="${d.color}"></div></div>
      <div class="ctrl"><div class="lab">${t('Finish')}</div><div class="seg"><button data-fin="plain" class="${(d.finish || 'plain') === 'plain' ? 'on' : ''}">${t('Plain')}</button><button data-fin="suede" class="${d.finish === 'suede' ? 'on' : ''}">${t('Suede look')}</button></div>
        <div class="seg" style="margin-top:6px"><button data-fringe class="${d.fringe && d.fringe.on ? 'on' : ''}">〰 ${t('Fringe')}</button></div>
        ${d.fringe && d.fringe.on ? `<div class="lab" style="margin-top:6px">${t('Fringe length')}<b id="frv">${d.fringe.length} cm</b></div><input type="range" id="frl" min="8" max="50" step="1" value="${d.fringe.length}">` : ''}</div>
      <div class="ctrl"><div class="lab">${t('Layers')}</div><div class="small muted" style="margin-bottom:6px">${t('Show or hide what is under the design.')}</div>
        <div class="seg"><button class="on" disabled>✓ ${lab(d.type)}</button><button id="hideAv" class="${s.hideBody ? '' : 'on'}">${s.hideBody ? '○' : '◉'} ${t('Avatar')}</button>${['bra', 'panty'].map(k => `<button data-layer="${k}" class="${lay()[k] ? 'on' : ''}">${lay()[k] ? '◉' : '○'} ${t({ bra: 'Bra', panty: 'Briefs' }[k])}</button>`).join('')}</div></div>`;
    $$('[data-fin]', el).forEach(b => b.onclick = () => { d.finish = b.dataset.fin; redraw(); sideEdit(el); });
    $('[data-fringe]', el).onclick = () => { d.fringe = { length: 25, ...(d.fringe || {}), on: !(d.fringe && d.fringe.on) }; redraw(); sideEdit(el); };
    $('#frl', el) && ($('#frl', el).oninput = e => { d.fringe.length = +e.target.value; $('#frv', el).textContent = d.fringe.length + ' cm'; redraw(); });
    $('#hideAv', el).onclick = () => { s.hideBody = !s.hideBody; s.setLayers(s.layers); sideEdit(el); };
    $$('[data-layer]', el).forEach(b => b.onclick = () => { const k = b.dataset.layer; d.layers = { ...lay(), [k]: !lay()[k] }; s.setLayers(d.layers); sideEdit(el); redraw(); });
    bindSegs(el, (k) => { if (k === 'waistline') sideEdit(el); if (k === 'type') { if (isDefaultName(d.name)) { d.name = t(d.type === 'dress' ? 'New dress' : 'New skirt'); $('#dname').textContent = d.name; } sideEdit(el); } });
    bindFab(el);
    $('#col', el).oninput = e => { d.color = e.target.value; d.fabricId = null; redraw(); };
  }
  function slider(key, label, min, max, step, val, unit = 'cm') {
    return `<div class="ctrl"><div class="lab">${label}<b id="v_${key}">${val} ${unit}</b></div><input type="range" data-k="${key}" min="${min}" max="${max}" step="${step}" value="${val}"></div>`;
  }
  function sideFit(el) {
    const maxL = Math.round(p.m.waistToFloor - 2);
    el.innerHTML = `<p class="small muted">${t('Changes show instantly on your avatar.')}</p>
      ${slider('length', t('Length (from waist)'), 25, maxL, 1, d.length)}
      ${d.type === 'dress' ? slider('neckDepth', t('Neckline depth'), 3, 22, 0.5, d.neckDepth) : ''}
      ${slider('waistEase', t('Waist ease'), 0, 8, 0.5, d.waistEase)}
      ${slider('scale', t('Fabric print size'), 8, 60, 1, d.scale || 25)}
      <div class="ctrl"><div class="lab">${t('Add-ons')}</div>
        <div class="seg"><button data-tg="band" class="${d.band.on ? 'on' : ''}">${t('Hem band')}</button><button data-tg="belt" class="${d.belt.on ? 'on' : ''}">${t('Belt / sash')}</button><button data-tg="pockets" class="${d.pockets ? 'on' : ''}">${t('Pockets')}</button></div></div>
      ${d.band.on ? `<div class="ctrl"><div class="lab">${t('Band colour')}<input type="color" id="bandCol" value="${d.band.color}"></div>${slider('bandWidth', t('Band width'), 2, 20, 0.5, d.band.width)}</div>` : ''}
      ${d.belt.on ? `<div class="ctrl"><div class="lab">${t('Belt colour')}<input type="color" id="beltCol" value="${d.belt.color}"></div><div class="seg" style="margin-top:6px"><button data-bow class="${d.belt.bow ? 'on' : ''}">🎀 ${t('Bow')}</button></div></div>` : ''}
      <div class="ctrl"><div class="lab">${t('Quick alteration')}</div>
        <div class="row" style="align-items:flex-start"><input type="text" id="alt" placeholder="${t('e.g. shorter, add pockets, V-neck')}"><button class="mic" id="mic2">🎙</button><button class="btn sm" id="altGo">${t('Apply')}</button></div></div>
      <div class="ctrl" id="realBox"></div>`;
    $$('[data-k]', el).forEach(r => r.oninput = () => {
      const k = r.dataset.k, v = +r.value;
      if (k === 'bandWidth') d.band.width = v; else d[k] = v;
      $('#v_' + k).textContent = v + ' cm'; redraw();
    });
    $$('[data-tg]', el).forEach(b => b.onclick = () => { const k = b.dataset.tg; if (k === 'pockets') d.pockets = !d.pockets; else d[k].on = !d[k].on; redraw(); sideFit(el); });
    $('#bandCol', el) && ($('#bandCol', el).oninput = e => { d.band.color = e.target.value; redraw(); });
    $('#beltCol', el) && ($('#beltCol', el).oninput = e => { d.belt.color = e.target.value; redraw(); });
    $('[data-bow]', el) && ($('[data-bow]', el).onclick = () => { d.belt.bow = !d.belt.bow; redraw(); sideFit(el); });
    dictation($('#mic2', el), $('#alt', el));
    $('#altGo', el).onclick = async () => {
      const txt = $('#alt', el).value.trim(); if (!txt) return;
      const c = await ai.cfg();
      try {
        let next;
        if (c.url) { const r = await ai.spec('Apply this alteration to the current design: ' + txt, strip(d)); next = cleanSpec(r.spec || r, p.m, d); }
        else next = alterOffline(txt, d, p.m);
        Object.assign(d, next, { id: d.id, fabricId: d.fabricId, status: d.status, collections: d.collections, thumb: d.thumb, name: d.name });
        await redraw(); sideFit(el); toast(t('Done'));
      } catch (e) { toast(e.message); }
    };
    realisticBox($('#realBox', el));
  }
  async function realisticBox(box) {
    const u = await ai.usage(), c = await ai.cfg();
    const ok = d.status === 'almost' || d.status === 'made';
    box.innerHTML = `<div class="lab">${t('Realistic view')}<b>${u.n}/${u.limit} ${t('this month')}</b></div>
      ${ok ? `<button class="btn gold sm" id="real" ${!c.url || !p.photo ? 'disabled' : ''}>✧ ${t('See it on my photo')}</button>
        ${!c.url ? `<div class="small muted">${t('Needs the AI helper (Settings).')}</div>` : !p.photo ? `<div class="small muted">${t('Add a full-body photo in Me first.')}</div>` : ''}`
        : `<div class="small muted">${t('Available when the design is marked "Almost ready" (Details tab), so images are only used on finished ideas.')}</div>`}
      <div class="thumbs" style="margin-top:8px">${(d.realistic || []).map(r => `<img src="${r}" data-big>`).join('')}</div>`;
    $$('[data-big]', box).forEach(i => i.onclick = () => modal(`<img src="${i.src}" style="width:100%;border-radius:14px">`));
    const b = $('#real', box);
    if (b) b.onclick = async () => {
      b.disabled = true; b.textContent = t('Creating… (about 20 s)');
      try {
        const garment = await garmentOnly(s, d);
        const r = await ai.tryon(p.photo, garment, d.type === 'dress' ? 'one-pieces' : 'bottoms');
        d.realistic = [r.image, ...(d.realistic || [])].slice(0, 6); await db.put('designs', d);
        realisticBox(box);
      } catch (e) { toast(e.message); b.disabled = false; b.textContent = '✧ ' + t('See it on my photo'); }
    };
  }
  async function sideInfo(el) {
    const cols = await db.all('collections');
    el.innerHTML = `<label class="f">${t('Name')}</label><input type="text" id="nm" value="${esc(d.name)}">
      <label class="f">${t('Status')}</label>${seg('status', ['draft', 'almost', 'made'], d.status)}
      <label class="f">${t('Collections')}</label><div class="seg">${cols.map(c => `<button data-col="${c.id}" class="${(d.collections || []).includes(c.id) ? 'on' : ''}">${esc(c.name)}</button>`).join('') || `<span class="small muted">${t('Create collections in Closet.')}</span>`}</div>
      <label class="f">${t('Notes')}</label><textarea id="notes">${esc(d.notes || '')}</textarea>
      <div id="madeBox"></div>
      <hr class="gold"><div class="row"><button class="btn ghost sm" id="dup">${t('Duplicate')}</button><span class="spacer"></span><button class="btn ghost sm" id="del" style="color:var(--bad);border-color:var(--bad)">${t('Delete')}</button></div>`;
    $('#nm', el).onchange = e => { d.name = e.target.value || d.name; $('#dname').textContent = d.name; db.put('designs', d); };
    $('#notes', el).onchange = e => { d.notes = e.target.value; db.put('designs', d); };
    $$('[data-seg=status] button', el).forEach(b => b.onclick = async () => {
      d.status = b.dataset.v; if (d.status === 'made' && !d.madeDate) d.madeDate = Date.now();
      await db.put('designs', d); sideInfo(el); if (d.status === 'made') toast(t('Beautiful! It is now in your Wardrobe.'));
    });
    $$('[data-col]', el).forEach(b => b.onclick = async () => { const id = b.dataset.col; d.collections = d.collections || []; d.collections = d.collections.includes(id) ? d.collections.filter(x => x !== id) : [...d.collections, id]; b.classList.toggle('on'); await db.put('designs', d); });
    if (d.status === 'made') {
      $('#madeBox', el).innerHTML = `<label class="f">${t('Photo of the finished piece')}</label><div class="row">${d.madePhoto ? `<img src="${d.madePhoto}" style="width:80px;border-radius:10px">` : ''}<label class="btn ghost sm">📷 ${t('Add photo')}<input type="file" accept="image/*" hidden id="mp"></label></div>`;
      $('#mp', el).onchange = async e => { d.madePhoto = await fileToDataURL(e.target.files[0], 1200); await db.put('designs', d); sideInfo(el); };
    }
    $('#dup', el).onclick = async () => { const c = { ...structuredClone(d), id: uid(), name: d.name + ' (2)', status: 'draft', created: 0, realistic: [] }; await db.put('designs', c); location.hash = '#/design/' + c.id; };
    $('#del', el).onclick = async () => { if (await confirmBox(t('Delete this design?'))) { await db.del('designs', d.id); location.hash = '#/designs'; } };
  }
  renderSide(tab);
};
const isDefaultName = n => /^(New (skirt|dress)|Nueva falda|Nuevo vestido)$/.test(n);
const strip = d => { const { thumb, realistic, madePhoto, ...r } = d; return r; };

async function thumb(s) {
  const hid = s.body && !s.body.visible; if (hid) s.body.visible = true; // pictures always show her
  const png = s.snapshot(450, 600);
  if (hid) s.body.visible = false;
  return compose(png, 450, 600, '#F4E9E0');
}
function compose(png, w, h, bg) {
  return new Promise(res => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); const g = x.createRadialGradient(w / 2, h * 0.2, 10, w / 2, h * 0.4, h); g.addColorStop(0, '#FFFDF9'); g.addColorStop(1, bg); x.fillStyle = g; x.fillRect(0, 0, w, h); const i = new Image(); i.onload = () => { x.drawImage(i, 0, 0, w, h); res(c.toDataURL('image/jpeg', 0.82)); }; i.src = png; });
}
async function garmentOnly(s, d) {
  const body = s.body; body.visible = false;
  const png = s.snapshot(768, 1024); body.visible = true;
  return compose(png, 768, 1024, '#FFFFFF');
}
async function autoName(d) {
  const f = d.fabricId ? await db.get('fabrics', d.fabricId) : null;
  const word = f ? f.name.split(/[\s,]+/).find(w => w.length > 3 && !/fabric|cotton|metre|cm|\d/i.test(w)) : null;
  return `${word ? word[0].toUpperCase() + word.slice(1).toLowerCase() + ' ' : ''}${lab(d.skirtStyle)} ${lab(d.type).toLowerCase()}`;
}
function alterOffline(txt, d, m) {
  const s = txt.toLowerCase(), n = { ...d, band: { ...d.band }, belt: { ...d.belt } };
  const num = +(s.match(/(\d+)\s*cm/) || [])[1] || 5;
  if (/short|corta|acorta|subir|sube/.test(s)) n.length = Math.max(25, d.length - num);
  if (/long|larga|alarga|bajar|baja/.test(s)) n.length = Math.min(m.waistToFloor - 2, d.length + num);
  return parseDescription(txt.replace(/short(er)?|long(er)?|cort[ao]|larg[ao]|\d+\s*cm/gi, ''), m, n);
}

// ---------- dictation ----------
function dictation(btn, input) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { btn.title = t('Dictation is not supported in this browser'); btn.onclick = () => toast(t('Dictation is not supported in this browser')); return; }
  let rec = null;
  btn.onclick = () => {
    if (rec) { rec.stop(); return; }
    rec = new SR(); rec.lang = LANG === 'es' ? 'es-CO' : 'en-AU'; rec.interimResults = true; rec.continuous = true;
    const start = input.value ? input.value.trim() + ' ' : '';
    rec.onresult = e => { let s = ''; for (const r of e.results) s += r[0].transcript; input.value = start + s; };
    rec.onend = () => { btn.classList.remove('rec'); rec = null; };
    rec.onerror = e => { toast(t('Microphone: ') + e.error); };
    btn.classList.add('rec'); rec.start();
  };
}

// ---------- share ----------
async function shareDesign(d, s) {
  const W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#FBF6F0'); g.addColorStop(1, '#EFDFD3'); x.fillStyle = g; x.fillRect(0, 0, W, H);
  const img = await new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = s.snapshot(900, 1100); });
  x.drawImage(img, 90, 60, 900, 1100);
  x.strokeStyle = '#B8975A'; x.lineWidth = 2; x.strokeRect(40, 40, W - 80, H - 80);
  await document.fonts.ready;
  x.fillStyle = '#2E2A28'; x.textAlign = 'center'; x.font = '600 64px "Cormorant Garamond", Georgia'; x.fillText(d.name, W / 2, 1210);
  x.fillStyle = '#B8975A'; x.font = '500 26px Jost, sans-serif'; x.fillText('DESIGNED BY DEYCI · ATELIER', W / 2, 1262);
  const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.9));
  const file = new File([blob], d.name.replace(/\W+/g, '-') + '.jpg', { type: 'image/jpeg' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: d.name, text: t('My new design') + ': ' + d.name }); } catch (e) { } }
  else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click(); toast(t('Image saved')); }
}

// ---------- WORKSHOP ----------
routes.workshop = async (id) => {
  const d = await db.get('designs', id); if (!d) { location.hash = '#/designs'; return; }
  const p = await profile(), fab = d.fabricId ? await db.get('fabrics', d.fabricId) : null;
  const P = plan(d, p.m, fab);
  d.progress = d.progress || {};
  const stars = '★'.repeat(P.difficulty) + '☆'.repeat(5 - P.difficulty);
  view.innerHTML = `<div class="hero"><div><div class="eyebrow"><a href="#/design/${d.id}">← ${esc(d.name)}</a></div><h1>${t('Workshop')}</h1></div>
    <div class="row"><a class="btn ghost" href="#/school">✎ ${t('Sewing school')}</a><button class="btn gold" id="print">⎙ ${t('Print pattern (A4)')}</button><button class="btn ghost" id="svg">${t('Full-size file')}</button></div></div>
    <div class="grid wide" style="margin-bottom:16px">
      <div class="panel"><div class="eyebrow">${t('Overview')}</div><dl class="kv" style="margin-top:8px">
        <dt>${t('Difficulty')}</dt><dd style="color:var(--gold)">${stars}</dd>
        <dt>${t('Time')}</dt><dd>${t('about')} ${P.hours} h</dd>
        <dt>${t('Fabric to buy')}</dt><dd><b id="buyM">${P.metres} m</b> ${t('of')} <span id="buyW">${fab?.width || 140}</span> cm ${t('wide')}</dd>
        <dt>${t('Fabric')}</dt><dd>${fab ? esc(fab.name) : t('Plain colour (choose a real fabric to get exact advice)')}</dd>
        <dt>${t('Hem width')}</dt><dd>${P.hem} cm</dd></dl></div>
      <div class="panel"><div class="eyebrow">${t('You will need')}</div><ul class="small" style="padding-left:18px;margin:8px 0 0">${P.notions.map(n => `<li>${L(n)}</li>`).join('')}</ul></div>
      <div class="panel"><div class="eyebrow">${MACHINE.name}</div><div class="small" style="margin-top:8px">${MACHINE.can.map(c => `<div>✓ ${L(c)}</div>`).join('')}${MACHINE.cannot.map(c => `<div class="muted">✕ ${L(c)}</div>`).join('')}</div></div>
    </div>
    ${P.warnings.map(w => `<div class="alert ${w.lvl}"><b>${L(w.t)}</b>${L(w.d)}</div>`).join('')}
    <hr class="gold"><h2>${t('Pattern pieces')}</h2><p class="small muted">${t('Made from your measurements. Solid line = cutting line (seam allowance included). Dashed = sewing line.')}</p>
    <div class="pieces">${P.pieces.map(pc => `<div class="piece">${previewSVG(pc)}<b>${t(pc.name)}</b><div class="small muted">${t(pc.cut)}</div>${pc.direct ? `<div class="small" style="margin-top:4px">${directText(pc)}</div>` : ''}</div>`).join('')}</div>
    <hr class="gold"><h2>${t('Cutting layout')}</h2><p class="small muted">${t('How to place the pieces on the fabric, drawn to scale. Fold the fabric in half lengthwise, right sides together, selvedges matching. Arrows = grain line, parallel to the fold.')}</p>
    <div class="chips" id="fwChips" style="margin:10px 0">${[...new Set([fab?.width || 140, 112, 140, 150])].sort((a, b) => a - b).map(w => `<button class="chip" data-fw="${w}">${w} cm${fab && w === fab.width ? ' ★' : ''}</button>`).join('')}</div>
    <div id="layoutBox"></div>
    <hr class="gold"><h2>${t('Step by step')}</h2><p class="small muted">${t('Tap a number when the step is done. Your progress is saved.')}</p>
    <ol class="steps">${P.steps.map((s, i) => `<li class="${d.progress[i] ? 'done' : ''}" data-i="${i}"><span class="n">${d.progress[i] ? '✓' : i + 1}</span><div class="txt"><b>${L(s.t)}</b>${L(s.d)}${s.mach ? `<div class="machine">⚙ ${L(s.mach)}</div>` : ''}</div></li>`).join('')}</ol>
    <div class="row" style="margin-top:20px"><button class="btn rose" id="made">✓ ${t('I made it!')}</button></div>
    <div class="print-only" id="printArea"></div>`;
  const TL = new Proxy({}, { get: (_, k) => t(k) });
  const showLayout = w => {
    const Lo = cutLayout(P.pieces, w);
    $$('#fwChips .chip').forEach(c => c.classList.toggle('on', +c.dataset.fw === w));
    $('#buyM').textContent = Lo.metres + ' m'; $('#buyW').textContent = w;
    const notes = [];
    if (Lo.split.length) notes.push(`<div class="alert warn"><b>${t('Extra centre seam')}</b>${t('Too wide to cut in one piece even on open fabric. Cut it as two mirrored halves and add 1.5 cm seam allowance at the centre:')} ${Lo.split.map(t).join(', ')}</div>`);
    if (Lo.noFit.length) notes.push(`<div class="alert bad"><b>${t('Does not fit this width')}</b>${Lo.noFit.map(t).join(', ')}. ${t('Choose a wider fabric.')}</div>`);
    if (Lo.napMetres > Lo.metres) notes.push(`<div class="alert warn"><b>${t('One-way prints and velvet')}</b>${t('This plan turns some pieces upside down to save fabric. If the print has a direction or the fabric has a nap, buy')} <b>${Lo.napMetres} m</b>.</div>`);
    if (Lo.skipped.length) notes.push(`<div class="alert ok"><b>${t('Not in this plan')}</b>${Lo.skipped.map(t).join(', ')}: ${t('cut from the contrast fabric.')}</div>`);
    $('#layoutBox').innerHTML = `<div class="panel layout-wrap"><div class="row" style="justify-content:space-between"><b>${Lo.metres} m × ${w} cm</b><span class="small muted">${t('Includes 5% for pre-washing shrinkage and 10 cm to straighten the ends.')}</span></div>${layoutSVG(Lo, TL)}</div>${notes.join('')}`;
  };
  $$('#fwChips .chip').forEach(c => c.onclick = () => showLayout(+c.dataset.fw));
  showLayout(fab?.width || 140);
  $$('.steps li .n').forEach(n => n.onclick = async () => { const i = n.parentNode.dataset.i; d.progress[i] = !d.progress[i]; await db.put('designs', d); n.parentNode.classList.toggle('done'); n.textContent = d.progress[i] ? '✓' : +i + 1; });
  $('#made').onclick = async () => { d.status = 'made'; d.madeDate = Date.now(); await db.put('designs', d); toast(t('Beautiful! It is now in your Wardrobe.')); location.hash = '#/design/' + d.id; sessionStorage.setItem('dtab', 'info'); };
  $('#print').onclick = () => {
    const T = tiledPages(P.pieces, d.name);
    if (!T.pages.length) { toast(t('Nothing to print: all pieces are drawn directly on the fabric.')); return; }
    $('#printArea').innerHTML = T.pages.map(pg => `<div class="ppage">${pg}</div>`).join('');
    toast(`${T.pages.length} ${t('pages')}`); setTimeout(() => window.print(), 300);
  };
  $('#svg').onclick = () => { const blob = new Blob([fullSVG(P.pieces, d.name)], { type: 'image/svg+xml' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = d.name.replace(/\W+/g, '-') + '-pattern.svg'; a.click(); };
};
function directText(pc) {
  const k = pc.direct;
  if (k.kind === 'rect') return `${t('Draw on fabric')}: ${(k.w + k.sas[1] + k.sas[3]).toFixed(1)} × ${(k.h + k.sas[0] + k.sas[2]).toFixed(1)} cm ${t('(allowance included)')}`;
  return `${t('Draw on fabric with a tape measure pinned at one corner')}: ${t('waist radius')} ${(k.r - 1.5).toFixed(1)} cm, ${t('hem radius')} ${(k.r + k.L + 1.5).toFixed(1)} cm, ${t('angle')} ${k.deg}°`;
}

// ---------- SEWING SCHOOL ----------
routes.school = async () => {
  const done = await db.getKV('school', {});
  const n = LESSONS.filter(l => done[l.id]).length;
  view.innerHTML = `<div class="hero"><div><div class="eyebrow">${MACHINE.name}</div><h1>${t('Sewing school')}</h1></div>
    <div class="row"><span class="small muted" style="color:var(--gold)"><b>${n}/${LESSONS.length}</b> ${t('lessons done')}</span></div></div>
    <p class="muted" style="max-width:640px">${t('Short practice lessons on scraps before the first real garment. Do them in order; tick each one when it feels easy. Your printed manual is always the final word for your machine.')}</p>
    <div class="progress"><span style="width:${Math.round(100 * n / LESSONS.length)}%"></span></div>
    <div class="lessons">${LESSONS.map((l, i) => `<details class="lesson ${done[l.id] ? 'done' : ''}" ${!done[l.id] && LESSONS.findIndex(x => !done[x.id]) === i ? 'open' : ''}>
      <summary><span class="n">${done[l.id] ? '✓' : i + 1}</span><span class="tt"><b>${L(l.t)}</b><span class="small muted">${L(l.why)} · ${l.mins} min</span></span></summary>
      <ol>${l.steps.map(st => `<li>${L(st)}</li>`).join('')}</ol>
      ${l.tip ? `<div class="alert ok"><b>${t('Tip')}</b>${L(l.tip)}</div>` : ''}
      ${l.sheets ? `<button class="btn gold sm" id="sheets">⎙ ${t('Print practice sheets (4 × A4)')}</button>` : ''}
      <div class="row" style="margin-top:12px"><button class="btn ${done[l.id] ? 'ghost' : 'rose'} sm" data-done="${l.id}">${done[l.id] ? t('Mark as not done') : '✓ ' + t('I did it')}</button></div>
    </details>`).join('')}</div>
    <div class="print-only" id="printArea"></div>`;
  $$('[data-done]').forEach(b => b.onclick = async () => { const id = b.dataset.done; done[id] = !done[id]; await db.setKV('school', done); if (done[id]) toast(t('Well done!')); route(); });
  const sh = $('#sheets'); if (sh) sh.onclick = () => { const TL = new Proxy({}, { get: (_, k) => t(k) }); $('#printArea').innerHTML = practiceSheets(TL).map(pg => `<div class="ppage">${pg}</div>`).join(''); setTimeout(() => window.print(), 300); };
};

// ---------- FABRICS ----------
routes.fabrics = async () => {
  const fabrics = await db.all('fabrics');
  view.innerHTML = `<div class="hero"><div><div class="eyebrow">${t('Your fabric library')}</div><h1>${t('Fabrics')}</h1></div>
    <div class="row"><button class="btn ghost" id="chk">↻ ${t('Check stock')}</button><button class="btn rose" id="add">＋ ${t('Add fabric')}</button></div></div>
    <p class="small muted">${t('Save fabrics from Spotlight Townsville or any shop: paste the product link, or take a photo of the fabric and its label in store.')}</p>
    ${fabrics.length ? `<div class="grid">${fabrics.map(f => `<div class="card click" data-id="${f.id}"><div class="ph sq">${f.photo ? `<img src="${f.photo}" alt="">` : '<span class="ph-empty">❖</span>'}</div>
      ${f.stock === 'out' ? `<span class="badge out">${t('Out of stock')}</span>` : f.stock === 'in' ? `<span class="badge">${t('In stock')}</span>` : ''}
      <div class="meta"><b>${esc(f.name)}</b><span class="small muted">${esc(f.store || '')}${f.price ? ' · $' + esc(f.price) + '/m' : ''}${f.width ? ' · ' + f.width + ' cm' : ''}</span></div></div>`).join('')}</div>`
      : `<div class="empty"><div class="big">${t('No fabrics yet')}</div>${t('Add the first one you love.')}</div>`}`;
  $('#add').onclick = () => fabricForm();
  $$('[data-id]').forEach(c => c.onclick = async () => fabricForm(await db.get('fabrics', c.dataset.id)));
  $('#chk').onclick = async () => {
    const c = await ai.cfg(); if (!c.url) { toast(t('Stock checks need the AI helper (Settings). You can still mark items out of stock by hand.')); return; }
    let n = 0; for (const f of fabrics.filter(f => f.link)) { try { const r = await ai.product(f.link); f.stock = r.available === false ? 'out' : r.available === true ? 'in' : f.stock; if (r.price) f.price = r.price; f.checked = Date.now(); await db.put('fabrics', f); n++; } catch (e) { } }
    toast(`${n} ${t('checked')}`); route();
  };
};
function fabricForm(f) {
  const isNew = !f; f = f || { id: uid(), name: '', store: 'Spotlight Townsville', link: '', price: '', width: 140, composition: '', kind: 'woven', weight: 'medium', photo: null, stock: 'unknown' };
  modal(`<h2>${isNew ? t('Add fabric') : esc(f.name)}</h2>
    <label class="f">${t('Product link (optional)')}</label><div class="row"><input type="url" id="fl" value="${esc(f.link)}" placeholder="https://www.spotlightstores.com/…"><button type="button" class="btn sm" id="fetch">${t('Fetch')}</button></div>
    <label class="f">${t('Photo of fabric')}</label><div class="row"><div id="fph" style="width:72px;height:72px;border-radius:12px;background:#eee center/cover;${f.photo ? `background-image:url('${f.photo}')` : ''}"></div><label class="btn ghost sm">📷 ${t('Photo')}<input type="file" accept="image/*" hidden id="fpi"></label><label class="btn ghost sm">🏷 ${t('Read label')}<input type="file" accept="image/*" hidden id="flab"></label></div>
    <label class="f">${t('Name')}</label><input type="text" id="fn" value="${esc(f.name)}">
    <div class="row"><div style="flex:1"><label class="f">${t('Store')}</label><input type="text" id="fs" value="${esc(f.store)}"></div><div style="width:110px"><label class="f">${t('Price / m')}</label><input type="text" id="fpr" value="${esc(f.price)}"></div><div style="width:100px"><label class="f">${t('Width cm')}</label><input type="number" id="fw" value="${f.width}"></div></div>
    <label class="f">${t('Composition')}</label><input type="text" id="fc" value="${esc(f.composition)}" placeholder="100% cotton">
    <div class="row"><div style="flex:1"><label class="f">${t('Type')}</label><select id="fk">${['woven', 'knit'].map(k => `<option value="${k}" ${f.kind === k ? 'selected' : ''}>${t(k === 'woven' ? 'Woven (no stretch)' : 'Knit (stretchy)')}</option>`).join('')}</select></div>
      <div style="flex:1"><label class="f">${t('Weight')}</label><select id="fwg">${['light', 'medium', 'heavy', 'sheer'].map(k => `<option value="${k}" ${f.weight === k ? 'selected' : ''}>${t(k[0].toUpperCase() + k.slice(1))}</option>`).join('')}</select></div>
      <div style="flex:1"><label class="f">${t('Stock')}</label><select id="fst">${['unknown', 'in', 'out'].map(k => `<option value="${k}" ${f.stock === k ? 'selected' : ''}>${t({ unknown: 'Unknown', in: 'In stock', out: 'Out of stock' }[k])}</option>`).join('')}</select></div></div>
    <div class="row" style="margin-top:16px"><button type="button" class="btn rose" id="fsave">${t('Save')}</button>${!isNew ? `<button type="button" class="btn ghost" id="fuse">✦ ${t('Design with it')}</button><span class="spacer"></span><button type="button" class="btn ghost sm" id="fdel" style="color:var(--bad)">${t('Delete')}</button>` : ''}</div>`,
    (b, close) => {
      const val = () => Object.assign(f, { link: $('#fl', b).value.trim(), name: $('#fn', b).value.trim() || t('Untitled fabric'), store: $('#fs', b).value, price: $('#fpr', b).value, width: +$('#fw', b).value || 140, composition: $('#fc', b).value, kind: $('#fk', b).value, weight: $('#fwg', b).value, stock: $('#fst', b).value });
      $('#fpi', b).onchange = async e => { f.photo = await fileToDataURL(e.target.files[0], 900); $('#fph', b).style.backgroundImage = `url('${f.photo}')`; };
      $('#flab', b).onchange = async e => {
        const img = await fileToDataURL(e.target.files[0], 1200);
        if (!(await ai.cfg()).url) { toast(t('Reading labels needs the AI helper (Settings).')); return; }
        toast(t('Reading label…'));
        try { const r = await ai.label(img); for (const [k, id] of [['name', 'fn'], ['price', 'fpr'], ['width', 'fw'], ['composition', 'fc']]) if (r[k]) $('#' + id, b).value = r[k]; if (r.kind) $('#fk', b).value = r.kind; if (r.weight) $('#fwg', b).value = r.weight; } catch (err) { toast(err.message); }
      };
      $('#fetch', b).onclick = async () => {
        const url = $('#fl', b).value.trim(); if (!url) return;
        if (!(await ai.cfg()).url) { toast(t('Fetching links needs the AI helper (Settings). Fill in the details by hand for now.')); return; }
        toast(t('Fetching…'));
        try { const r = await ai.product(url); if (r.name) $('#fn', b).value = r.name; if (r.price) $('#fpr', b).value = r.price; if (r.width) $('#fw', b).value = r.width; if (r.composition) $('#fc', b).value = r.composition; if (r.image) { f.photo = r.image; $('#fph', b).style.backgroundImage = `url('${f.photo}')`; } if (r.available === false) $('#fst', b).value = 'out'; else if (r.available) $('#fst', b).value = 'in'; } catch (err) { toast(err.message); }
      };
      $('#fsave', b).onclick = async () => { val(); await db.put('fabrics', f); close(); route(); };
      $('#fuse', b) && ($('#fuse', b).onclick = async () => { val(); await db.put('fabrics', f); close(); createDesign('describe', { fabricId: f.id }); });
      $('#fdel', b) && ($('#fdel', b).onclick = async () => { close(); if (await confirmBox(t('Delete this fabric?'))) { await db.del('fabrics', f.id); route(); } });
    });
}

// ---------- BASE GALLERY ----------
routes.base = async () => {
  const items = await db.all('base');
  view.innerHTML = `<div class="hero"><div><div class="eyebrow">${t('Inspiration')}</div><h1>${t('Base gallery')}</h1></div>
    <label class="btn rose">＋ ${t('Upload images')}<input type="file" accept="image/*" multiple hidden id="up"></label></div>
    <p class="small muted">${t('Save pictures from your phone, iPad or computer. Use one as the starting point for a design, or see how it would look on you.')}</p>
    ${items.length ? `<div class="grid">${items.map(b => `<div class="card"><div class="ph"><img src="${b.photo}" alt=""></div>
      <div class="meta"><div class="row" style="gap:6px"><button class="btn sm rose" data-start="${b.id}">✦ ${t('Design from this')}</button><button class="btn sm ghost" data-on="${b.id}">✧ ${t('On me')}</button><button class="btn sm ghost" data-del="${b.id}" title="${t('Delete')}">✕</button></div></div></div>`).join('')}</div>`
      : `<div class="empty"><div class="big">${t('Collect what inspires you')}</div>${t('Screenshots from Pinterest, Instagram, shop windows…')}</div>`}`;
  $('#up').onchange = async e => { for (const file of e.target.files) await db.put('base', { id: uid(), photo: await fileToDataURL(file, 1400) }); route(); };
  $$('[data-del]').forEach(b => b.onclick = async () => { if (await confirmBox(t('Delete this image?'))) { await db.del('base', b.dataset.del); route(); } });
  $$('[data-start]').forEach(b => b.onclick = () => startFromBase(b.dataset.start));
  $$('[data-on]').forEach(b => b.onclick = () => baseOnMe(b.dataset.on));
};
async function startFromBase(id) {
  const c = await ai.cfg(), p = await profile();
  if (c.url) {
    toast(t('Reading the garment in the picture…'));
    try {
      const img = (await db.get('base', id)).photo;
      const r = await ai.spec('Copy the garment in this picture as closely as possible.', null, null, img);
      const spec = cleanSpec(r.spec || r, p.m);
      return createDesign(spec.type, { ...spec, sourceBase: id });
    } catch (e) { toast(e.message); }
  }
  createDesign('describe', { sourceBase: id });
}
async function baseOnMe(id) {
  const c = await ai.cfg(), p = await profile(), u = await ai.usage();
  if (!c.url) return toast(t('Needs the AI helper (Settings).'));
  if (!p.photo) return toast(t('Add a full-body photo in Me first.'));
  modal(`<h3>${t('See it on me')}</h3><p class="small muted">${t('This uses 1 realistic image')} (${u.n}/${u.limit} ${t('this month')}).</p><button type="button" class="btn gold" id="go">✧ ${t('Create')}</button><div id="res" style="margin-top:12px"></div>`, (b) => {
    $('#go', b).onclick = async () => {
      $('#go', b).disabled = true; $('#res', b).textContent = t('Creating… (about 20 s)');
      try { const g = (await db.get('base', id)).photo; const r = await ai.tryon(p.photo, g, 'auto'); $('#res', b).innerHTML = `<img src="${r.image}" style="width:100%;border-radius:14px">`; const it = await db.get('base', id); it.tryon = r.image; await db.put('base', it); }
      catch (e) { $('#res', b).textContent = e.message; $('#go', b).disabled = false; }
    };
  });
}

// ---------- CLOSET: collections + wardrobe ----------
routes.closet = async () => {
  const which = sessionStorage.getItem('closet') || 'collections';
  const [cols, designs, ward] = await Promise.all([db.all('collections'), db.all('designs'), db.all('wardrobe')]);
  const made = designs.filter(d => d.status === 'made');
  view.innerHTML = `<div class="hero"><div><div class="eyebrow">${t('Your world')}</div><h1>${t('Closet')}</h1></div></div>
    <div class="tabs2" style="max-width:420px"><button data-w="collections" class="${which === 'collections' ? 'on' : ''}">${t('Collections')}</button><button data-w="wardrobe" class="${which === 'wardrobe' ? 'on' : ''}">${t('Wardrobe')}</button></div><div id="cb"></div>`;
  $$('[data-w]').forEach(b => b.onclick = () => { sessionStorage.setItem('closet', b.dataset.w); route(); });
  const cb = $('#cb');
  if (which === 'collections') {
    cb.innerHTML = `<div class="row" style="margin-bottom:14px"><input type="text" id="cn" placeholder="${t('New collection, e.g. Summer collection')}" style="max-width:340px"><button class="btn rose" id="cadd">＋ ${t('Create')}</button></div>
      ${cols.length ? `<div class="grid wide">${cols.map(c => { const ds = designs.filter(d => (d.collections || []).includes(c.id)); return `<div class="card click" data-c="${c.id}"><div class="ph" style="aspect-ratio:16/10;display:grid;grid-template-columns:repeat(3,1fr);gap:2px">${ds.slice(0, 3).map(d => `<img src="${d.thumb}" style="height:100%">`).join('') || '<span class="ph-empty" style="grid-column:1/4">♡</span>'}</div><div class="meta"><b>${esc(c.name)}</b><span class="small muted">${ds.length} ${t('designs')}</span></div></div>`; }).join('')}</div>`
        : `<div class="empty"><div class="big">${t('Group your designs')}</div>${t('Create a collection like "Summer collection" and add designs to it from each design\'s Details tab.')}</div>`}`;
    $('#cadd').onclick = async () => { const n = $('#cn').value.trim(); if (!n) return; await db.put('collections', { id: uid(), name: n }); route(); };
    $$('[data-c]').forEach(c => c.onclick = () => location.hash = '#/collection/' + c.dataset.c);
  } else {
    cb.innerHTML = `<div class="row" style="margin-bottom:14px"><label class="btn rose">＋ ${t('Add clothes I own')}<input type="file" accept="image/*" multiple hidden id="wup"></label><span class="small muted">${t('Designs marked Made appear here automatically.')}</span></div>
      <div class="grid">${made.map(d => `<div class="card click" data-open="${d.id}"><div class="ph"><img src="${d.madePhoto || d.thumb}"></div><span class="badge made">✓ ${t('Made by me')}</span><div class="meta"><b>${esc(d.name)}</b></div></div>`).join('')}
      ${ward.map(w => `<div class="card"><div class="ph"><img src="${w.photo}"></div><div class="meta"><div class="row"><input type="text" value="${esc(w.name || '')}" data-wn="${w.id}" placeholder="${t('Name')}" style="padding:6px 10px"><button class="btn sm ghost" data-wd="${w.id}">✕</button></div></div></div>`).join('')}</div>
      ${!made.length && !ward.length ? `<div class="empty"><div class="big">${t('Your real closet')}</div>${t('Add photos of clothes you own to plan outfits around them.')}</div>` : ''}`;
    $('#wup').onchange = async e => { for (const f of e.target.files) await db.put('wardrobe', { id: uid(), photo: await fileToDataURL(f, 1000), name: '' }); route(); };
    $$('[data-wn]').forEach(i => i.onchange = async () => { const w = await db.get('wardrobe', i.dataset.wn); w.name = i.value; await db.put('wardrobe', w); });
    $$('[data-wd]').forEach(b => b.onclick = async () => { if (await confirmBox(t('Remove from wardrobe?'))) { await db.del('wardrobe', b.dataset.wd); route(); } });
    $$('[data-open]').forEach(c => c.onclick = () => location.hash = '#/design/' + c.dataset.open);
  }
};
routes.collection = async (id) => {
  const c = await db.get('collections', id); if (!c) { location.hash = '#/closet'; return; }
  const ds = (await db.all('designs')).filter(d => (d.collections || []).includes(id));
  view.innerHTML = `<div class="hero"><div><div class="eyebrow"><a href="#/closet">← ${t('Collections')}</a></div><h1>${esc(c.name)}</h1></div><div class="row"><button class="btn ghost sm" id="ren">${t('Rename')}</button><button class="btn ghost sm" id="del" style="color:var(--bad)">${t('Delete')}</button></div></div>
    ${ds.length ? `<div class="grid">${ds.map(designCard).join('')}</div>` : `<div class="empty">${t('Add designs to this collection from their Details tab.')}</div>`}`;
  $$('[data-open]').forEach(x => x.onclick = () => location.hash = '#/design/' + x.dataset.open);
  $('#ren').onclick = () => modal(`<label class="f">${t('Name')}</label><input type="text" id="rn" value="${esc(c.name)}"><button type="button" class="btn rose" id="ok" style="margin-top:10px">${t('Save')}</button>`, (b, close) => $('#ok', b).onclick = async () => { c.name = $('#rn', b).value || c.name; await db.put('collections', c); close(); route(); });
  $('#del').onclick = async () => { if (await confirmBox(t('Delete this collection? Designs stay.'))) { await db.del('collections', id); location.hash = '#/closet'; } };
};

// ---------- ME ----------
routes.me = async () => {
  const p = await profile();
  view.innerHTML = `<div class="hero"><div><div class="eyebrow">${t('Your avatar')}</div><h1>${t('Me')}</h1></div></div>
    <div class="studio"><div id="stageSlot"></div><div class="panel">
      <p class="small muted">${t('Measure in centimetres, over underwear, with the tape snug but not tight. Update once a month.')} ${t('Numbers follow the Points of Measure guide.')}</p>
      ${!p.m.crossFrontOk ? `<div class="alert warn small">${t('Cross front (6) looks like a measurement around the body. It should be the width across the chest, armhole to armhole (about 28–34 cm). The app is estimating it for now.')}</div>` : ''}
      ${!p.m.bustPointOk ? `<div class="alert warn small">${t('Bust point length (15) looks short: it should reach from the side of the neck down to the bust point, usually a bit more than the armhole depth (8). The app is estimating it for now.')}</div>` : ''}
      <div class="row" style="margin:6px 0 10px;gap:8px"><div class="seg" id="viewMode"><button data-vm="holo" class="on">◈ ${t('Hologram')}</button><button data-vm="skin">${t('Skin')}</button></div>
        <button class="btn ghost sm" id="editRib">✎ ${t('Edit on the body')}</button><span class="spacer"></span><button class="btn ghost sm" id="defM" title="${t('Load Deyci\'s measurements')}">↺ ${t('Default')}</button></div>
      <p class="small muted">${t('Two ways to change a number: type it or use the arrows, or press Edit on the body (hologram) and drag a red ribbon. Sideways = wider or narrower; up and down = longer or shorter.')}</p>
      <div class="meas">${MEASURES.map(([k, label, , tip, n]) => `<div class="mcell" data-mc="${k}"><label class="f">${n ? n + ' · ' : ''}${t(label)}</label><div class="stepper"><button type="button" data-step="-0.5" aria-label="−">▼</button><input type="number" step="0.5" inputmode="decimal" data-m="${k}" value="${p.m[k]}"><button type="button" data-step="0.5" aria-label="+">▲</button></div><div class="tip">${t(tip)}</div></div>`).join('')}</div>
      <label class="f">${t('Skin tone')}</label><div class="row">${['#F3D3BD', '#E8C4A8', '#E2B896', '#C99A74', '#A87652', '#7A5038'].map(c => `<button class="sw-skin" data-skin="${c}" style="width:34px;height:34px;border-radius:50%;border:2px solid ${p.skin === c ? 'var(--gold)' : 'transparent'};background:${c};cursor:pointer"></button>`).join('')}</div>
      <label class="f">${t('Avatar style')}</label><div class="seg">${['basic', 'semi', 'real'].map(k => `<button data-look="${k}" class="${p.look === k ? 'on' : ''}">${t({ basic: 'Basic', semi: 'Semi-realistic', real: 'Realistic' }[k])}</button>`).join('')}</div>
      <div id="lookBox"></div>
      <label class="f">${t('Hair')}</label><div class="seg" id="hs">${['long', 'wavy', 'bob', 'bun', 'none'].map(h => `<button data-hs="${h}" class="${p.hair.style === h ? 'on' : ''}">${t({ long: 'Long', wavy: 'Long wavy', bob: 'Bob', bun: 'Bun', none: 'No hair' }[h])}</button>`).join('')}</div>
      <div class="row" style="margin-top:8px">${['#1E1511', '#2B1D16', '#4A3022', '#6B4630', '#9A6B45', '#C49A6C'].map(c => `<button data-hc="${c}" style="width:30px;height:30px;border-radius:50%;border:2px solid ${p.hair.color === c ? 'var(--gold)' : 'transparent'};background:${c};cursor:pointer"></button>`).join('')}</div>
      <label class="f">${t('Full-body photo (for the realistic view)')}</label>
      <div class="row">${p.photo ? `<img src="${p.photo}" style="width:70px;border-radius:10px">` : ''}<label class="btn ghost sm">📷 ${p.photo ? t('Replace') : t('Add photo')}<input type="file" accept="image/*" hidden id="ph"></label><span class="small muted">${t('Standing straight, front view, fitted clothes, plain background.')}</span></div>
      <div class="row" style="margin-top:16px"><button class="btn rose" id="save">${t('Save measurements')}</button></div>
      <hr class="gold"><div class="eyebrow">${t('History')}</div>
      ${p.history.length ? `<table class="small" style="width:100%;margin-top:8px;border-collapse:collapse"><tr class="muted"><td>${t('Date')}</td><td>${t('Bust')}</td><td>${t('Waist')}</td><td>${t('Hip')}</td></tr>${p.history.slice().reverse().map(h => `<tr><td>${new Date(h.date).toLocaleDateString()}</td><td>${h.m.bust}</td><td>${h.m.waist}</td><td>${h.m.hip}</td></tr>`).join('')}</table>` : `<div class="small muted">${t('Saved measurements will appear here month by month.')}</div>`}
    </div></div>`;
  const s = mountStage($('#stageSlot'), p.name);
  s.setHolo(true);
  const mark = key => { $$('.mcell').forEach(c => c.classList.toggle('sel', c.dataset.mc === key)); };
  s.measure = new MeasureTool(s, {
    label: t,
    onChange: (key, v) => { const i = $(`[data-m="${key}"]`); if (i) { i.value = v; } mark(key); live(); },
    onSelect: key => mark(key) // highlight only: moving the page would pull the ribbon away from her finger
  });
  s.measure.showAll = true;
  let editing = false;
  const ribbons = () => { s.measure?.setEnabled(s.holo && editing); const b = $('#editRib'); if (b) { b.style.display = s.holo ? '' : 'none'; b.classList.toggle('rose', editing); b.classList.toggle('ghost', !editing); } };
  ribbons();
  $('#editRib').onclick = () => { editing = !editing; ribbons(); };
  $('#defM').onclick = () => { const d = defaultMeasures(); $$('[data-m]').forEach(i => { if (d[i.dataset.m] != null) i.value = d[i.dataset.m]; }); live(); toast(t('Deyci\'s measurements loaded. Press Save to keep them.')); };
  const hasGLB = !!(await avatarGLB());
  const meLook = () => s.holo ? 'basic' : p.look; // the hologram is the lifelike body shaped to her numbers
  await showBody(s, p, p.m, meLook()); await s.setGarment(null);
  const live = () => { const m = { ...p.m }; $$('[data-m]').forEach(i => m[i.dataset.m] = +i.value || m[i.dataset.m]); const dm = withDerived(m); clearTimeout(live.t); live.t = setTimeout(() => showBody(s, p, dm, meLook()), 250); return dm; };
  $$('[data-m]').forEach(i => { i.oninput = live; i.onfocus = () => { s.measure?.select(i.dataset.m); mark(i.dataset.m); }; });
  $$('.mcell').forEach(c => c.onmouseenter = () => s.measure?.select(c.dataset.mc));
  $$('[data-step]').forEach(b => {
    const inp = b.parentNode.querySelector('input');
    const bump = () => { inp.value = Math.max(0, Math.round(((+inp.value || 0) + +b.dataset.step) * 2) / 2); s.measure?.select(inp.dataset.m); mark(inp.dataset.m); live(); };
    let tmr, rep;
    const stop = () => { clearTimeout(tmr); clearInterval(rep); };
    b.onpointerdown = e => { e.preventDefault(); bump(); tmr = setTimeout(() => { rep = setInterval(bump, 90); }, 420); };
    b.onpointerup = b.onpointerleave = b.onpointercancel = stop;
  });
  $$('[data-vm]').forEach(b => b.onclick = () => { $$('[data-vm]').forEach(x => x.classList.toggle('on', x === b)); s.setHolo(b.dataset.vm === 'holo'); ribbons(); live(); });
  $$('[data-skin]').forEach(b => b.onclick = () => { p.skin = b.dataset.skin; $$('[data-skin]').forEach(x => x.style.borderColor = x === b ? 'var(--gold)' : 'transparent'); live(); });
  const lookBox = async () => {
    const box = $('#lookBox'); if (!box) return;
    if (p.look === 'semi') box.innerHTML = `<label class="f">${t('Eye colour')}</label><div class="row">${['#3B2416', '#5A3A22', '#7A5230', '#4F6B3A', '#3E6A8A', '#6B6B6B'].map(c => `<button data-eye="${c}" style="width:30px;height:30px;border-radius:50%;border:2px solid ${p.eyes === c ? 'var(--gold)' : 'transparent'};background:${c};cursor:pointer"></button>`).join('')}</div>`;
    else if (p.look === 'real') {
      const has = await db.getKV('avatarGLB', null);
      box.innerHTML = `<div class="alert ok small"><b>${t('Your realistic 3D avatar')}</b>${t('Made from your photo with MetaPerson Creator (your first avatar is free). It stays only on this device: it is never uploaded to the app or GitHub.')}
        <ol style="margin:6px 0 0;padding-left:18px"><li>${t('Open MetaPerson Creator and create an avatar from a selfie (front, good light, no sunglasses).')}</li><li>${t('Adjust the body to your measurements and export as GLB.')}</li><li>${t('Upload the .glb file here.')}</li></ol>
        <div class="row" style="margin-top:8px"><a class="btn sm ghost" href="https://avatarsdk.com/metaperson-creator/" target="_blank" rel="noopener">MetaPerson Creator ↗</a><label class="btn sm rose">⇧ ${has ? t('Replace .glb') : t('Upload .glb')}<input type="file" accept=".glb,model/gltf-binary" hidden id="glb"></label>${has ? `<button class="btn sm ghost" id="glbDel">${t('Remove')}</button>` : ''}</div>
        ${has ? '' : `<div class="small muted" style="margin-top:6px">${t('Now showing the avatar that comes with the app. Upload a new .glb only to replace it on this device.')}</div>`}</div>`;
      $('#glb', box).onchange = async e => { const f = e.target.files[0]; if (!f) return; await db.setKV('avatarGLB', new Blob([await f.arrayBuffer()], { type: 'model/gltf-binary' })); await db.setKV('profile', p); toast(t('Avatar saved on this device')); lookBox(); live(); };
      $('#glbDel', box) && ($('#glbDel', box).onclick = async () => { await db.setKV('avatarGLB', null); lookBox(); live(); });
    } else box.innerHTML = '';
    $$('[data-eye]', box).forEach(b => b.onclick = () => { p.eyes = b.dataset.eye; $$('[data-eye]', box).forEach(x => x.style.borderColor = x === b ? 'var(--gold)' : 'transparent'); live(); });
  };
  lookBox();
  $$('[data-look]').forEach(b => b.onclick = async () => { p.look = b.dataset.look; $$('[data-look]').forEach(x => x.classList.toggle('on', x === b)); await db.setKV('profile', { ...p, m: p.m }); lookBox(); live(); });
  $$('[data-hs]').forEach(b => b.onclick = () => { p.hair.style = b.dataset.hs; $$('[data-hs]').forEach(x => x.classList.toggle('on', x === b)); live(); });
  $$('[data-hc]').forEach(b => b.onclick = () => { p.hair.color = b.dataset.hc; $$('[data-hc]').forEach(x => x.style.borderColor = x === b ? 'var(--gold)' : 'transparent'); live(); });
  $('#ph').onchange = async e => { p.photo = await fileToDataURL(e.target.files[0], 1200); await db.setKV('profile', p); route(); };
  $('#save').onclick = async () => { p.m = live(); p.history.push({ date: Date.now(), m: { ...p.m } }); await db.setKV('profile', p); toast(t('Saved. Your avatar is up to date.')); route(); };
};

// ---------- SETTINGS ----------
routes.settings = async () => {
  const c = await ai.cfg(), u = await ai.usage();
  view.innerHTML = `<div class="hero"><div><div class="eyebrow">Atelier</div><h1>${t('Settings')}</h1></div></div>
    <div class="grid wide">
    <div class="panel"><h3>${t('AI helper')}</h3><p class="small muted">${t('Optional. Connects the app to Claude (designs from text and photos, label reading, stock checks) and to the realistic try-on. Without it everything else works offline.')}</p>
      <label class="f">${t('Helper URL')}</label><input type="url" id="au" value="${esc(c.url)}" placeholder="https://atelier-helper.<name>.workers.dev">
      <label class="f">${t('Passcode')}</label><input type="text" id="ap" value="${esc(c.pass)}">
      <label class="f">${t('Realistic images per month')}</label><input type="number" id="al" value="${c.limit || 20}" min="0" max="200">
      <div class="small muted" style="margin-top:6px">${t('Used this month')}: ${u.n}/${u.limit}</div>
      <div class="row" style="margin-top:12px"><button class="btn rose" id="asave">${t('Save')}</button><button class="btn ghost" id="atest">${t('Test')}</button></div></div>
    <div class="panel"><h3>${t('Backup')}</h3><p class="small muted">${t('Everything is stored on this device. Export a backup to move your designs to another device (iPad, PC) or keep them safe.')}</p>
      <div class="row"><button class="btn ghost" id="exp">⇩ ${t('Export backup')}</button><label class="btn ghost">⇧ ${t('Import backup')}<input type="file" accept="application/json" hidden id="imp"></label></div></div>
    <div class="panel"><h3>${t('Install the app')}</h3><p class="small">${t('iPhone / iPad: open in Safari, tap Share, then "Add to Home Screen". Android / PC: use the browser menu, "Install app".')}</p></div>
    </div>`;
  $('#asave').onclick = async () => { await ai.save({ url: $('#au').value.trim(), pass: $('#ap').value.trim(), limit: +$('#al').value || 0 }); toast(t('Saved')); };
  $('#atest').onclick = async () => { await ai.save({ url: $('#au').value.trim(), pass: $('#ap').value.trim(), limit: +$('#al').value || 0 }); try { const r = await fetch($('#au').value.trim().replace(/\/$/, '') + '/ping', { headers: { 'x-atelier-pass': $('#ap').value.trim() } }); toast(r.ok ? t('Connected ✓') : t('Wrong passcode or URL')); } catch (e) { toast(t('Could not reach the helper')); } };
  $('#exp').onclick = async () => { const data = await db.exportAll(); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' })); a.download = `atelier-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click(); };
  $('#imp').onchange = async e => { try { await db.importAll(JSON.parse(await e.target.files[0].text())); toast(t('Backup imported')); } catch (err) { toast(err.message); } };
};

// ---------- start ----------
applyStatic();
route();
if ('serviceWorker' in navigator) {
  // Always look for a new version; when one takes over, reload once so the page matches it.
  const hadSW = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(r => r.update()).catch(() => { });
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadSW && !sessionStorage.getItem('swReloaded')) { sessionStorage.setItem('swReloaded', '1'); location.reload(); } });
}
