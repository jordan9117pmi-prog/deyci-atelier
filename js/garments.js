// Garment specs: the single source of truth for 3D, patterns and workshop steps.

// Numbered like the Points of Measure (POM) guide, plus height and underbust.
export const MEASURES = [
  // key, label, default (cm) = Deyci's own measurements, tip, POM number
  ['bust', 'Bust', 79, 'Around the fullest part through the bust points, tape level.', 1],
  ['waist', 'Waist', 63, 'Around the smallest part of the waist.', 2],
  ['hip', 'Hip', 92, 'Around the fullest part of hip and bottom.', 3],
  ['neck', 'Neck', 34, 'Around the base of the neck.', 4],
  ['ankle', 'Ankle', 21, 'Just above the ankle bone.', 5],
  ['crossFront', 'Cross front', 30, 'Across the upper chest, armhole to armhole (a width, not around).', 6],
  ['backLength', 'Centre back length', 35, 'From the top vertebra at shoulder level down to the waist.', 7],
  ['armholeDepth', 'Armhole depth', 20.5, 'From the top vertebra down to 2.5 cm below the armpit.', 8],
  ['crossBack', 'Cross back', 30, 'Across the shoulder blades, armhole to armhole.', 9],
  ['shoulder', 'Cross shoulder', 32, 'Shoulder tip to shoulder tip over the top vertebra.', 10],
  ['armLength', 'Arm length', 58, 'Hand on hip: shoulder tip, over the elbow, to the wrist bone.', 11],
  ['upperArm', 'Bicep', 26, 'Fullest part of the upper arm.', 12],
  ['wrist', 'Wrist', 15, 'Just below the wrist bone.', 13],
  ['shoulderLength', 'Shoulder length', 13, 'Side of the neck to the shoulder tip.', 14],
  ['bustPointLength', 'Bust point length', 21.5, 'Side of the neck down to the bust point.', 15],
  ['apex', 'Bust point width', 16, 'Between the two bust points.', 16],
  ['pantLength', 'Waist to ankle', 91, 'From the waist down the side to the ankle.', 17],
  ['waistToKnee', 'Waist to knee', 51, 'From the waist down the side to the knee.', 18],
  ['crotchLength', 'Crotch length', 60, 'Centre front waist, between the legs, to centre back waist.', 19],
  ['hipDepth', 'Hip depth', 25, 'From the waist straight down to the fullest hip.', 20],
  ['crotchDepth', 'Crotch depth', 24, 'Seated: from the waist straight down to the chair.', 21],
  ['height', 'Height', 159, 'Barefoot, against a wall.', 0],
  ['underbust', 'Underbust', 70, 'Around the ribcage just under the bust.', 0],
  ['thigh', 'Thigh', 56, 'Around the fullest part of one upper leg.', 0],
  ['calf', 'Calf', 35, 'Around the fullest part of one lower leg.', 0]
];

export function defaultMeasures() {
  const m = {}; for (const [k, , d] of MEASURES) m[k] = d; return withDerived(m);
}

// Fill gaps from older profiles and compute values the 3D and patterns need.
export function withDerived(raw) {
  const m = {};
  for (const [k, , d] of MEASURES) m[k] = +raw?.[k] > 0 ? +raw[k] : d;
  if (!(+raw?.thigh > 0)) m.thigh = Math.round(m.hip * 0.57 * 2) / 2; // estimates until she measures them
  if (!(+raw?.calf > 0)) m.calf = Math.round(m.hip * 0.37 * 2) / 2;
  m.waistToFloor = m.pantLength + Math.max(5, m.height * 0.045);
  // sanity: a cross front measured all the way around, or a bust point above the armpit, falls back to an estimate
  m.crossFrontOk = m.crossFront > 15 && m.crossFront < m.bust * 0.55;
  m.bustPointOk = m.bustPointLength > m.armholeDepth * 0.9 && m.bustPointLength < m.backLength;
  return m;
}

export const SKIRT_STYLES = ['pencil', 'straight', 'aline', 'gathered', 'half', 'circle'];
export const LENGTHS = ['mini', 'above knee', 'knee', 'midi', 'maxi'];

export function lengthFor(preset, m) {
  const k = m.waistToKnee, f = m.waistToFloor;
  return Math.round({ 'mini': k - 17, 'above knee': k - 7, 'knee': k + 2, 'midi': (k + f) / 2 + 4, 'maxi': f - 4 }[preset] || k);
}

export function newSpec(type = 'skirt', m = defaultMeasures()) {
  return {
    type, name: type === 'dress' ? 'New dress' : 'New skirt',
    skirtStyle: type === 'dress' ? 'aline' : 'aline',
    length: lengthFor('knee', m),
    waistEase: 2,
    closure: 'zip',
    waistline: 'natural',
    neckline: 'round', neckDepth: 9,
    sleeves: 'sleeveless',
    band: { on: false, color: '#B8975A', width: 6 },
    belt: { on: false, color: '#2E2A28' },
    pockets: false,
    finish: 'plain', fringe: { on: false, length: 25 }, slit: 0,
    fabricId: null, color: '#D8B4AE', scale: 25,
    notes: '', status: 'draft', collections: []
  };
}

const has = (s, ...w) => w.some(x => s.includes(x));

// Offline understanding of a description (EN + ES). Claude does this better when AI is set up.
export function parseDescription(text, m, base) {
  const s = ' ' + (text || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '') + ' ';
  const spec = base ? { ...base } : newSpec('skirt', m);
  if (has(s, 'dress', 'vestido')) spec.type = 'dress';
  else if (has(s, 'skirt', 'falda')) spec.type = 'skirt';
  if (has(s, 'pencil', 'tubo', 'lapiz', 'ajustada')) spec.skirtStyle = 'pencil';
  else if (has(s, 'straight', 'recta')) spec.skirtStyle = 'straight';
  else if (has(s, 'half circle', 'half-circle', 'media circular', 'medio circulo', 'medio vuelo')) spec.skirtStyle = 'half';
  else if (has(s, 'circle', 'circular', 'mucho vuelo', 'vuelo completo', 'twirl')) spec.skirtStyle = 'circle';
  else if (has(s, 'gather', 'frunc', 'dirndl', 'boho', 'tiered')) spec.skirtStyle = 'gathered';
  else if (has(s, 'a-line', 'a line', 'linea a', 'evase', 'acampanad', 'flared')) spec.skirtStyle = 'aline';
  else if (has(s, 'shift', 'recto suelto')) { spec.skirtStyle = 'straight'; spec.waistline = 'none'; }
  const sl = s.replace(/mangas? cortas?|short sleeves?|mangas? largas?|long sleeves?/g, ' ');
  for (const [p, words] of [['midi', ['midi', 'media pierna', 'pantorrilla', 'tea length']], ['maxi', ['maxi', ' long ', ' larga', ' largo', 'al piso', 'tobillo', 'floor']], ['mini', [' mini', 'muy corta', 'muy corto']], ['above knee', ['above knee', 'arriba de la rodilla', 'sobre la rodilla', ' corta', ' corto', ' short ']], ['knee', ['knee', 'rodilla']]])
    if (has(sl, ...words)) { spec.length = lengthFor(p, m); break; }
  const cm = s.match(/(\d{2,3})\s*cm/); if (cm) spec.length = +cm[1];
  if (has(s, 'v-neck', 'v neck', 'cuello en v', 'escote en v', 'cuello v')) spec.neckline = 'v';
  else if (has(s, 'square', 'cuadrado')) spec.neckline = 'square';
  else if (has(s, 'round', 'redondo')) spec.neckline = 'round';
  if (has(s, 'deep', 'profundo', 'pronunciado')) spec.neckDepth = 16;
  if (has(s, 'strap', 'tirante', 'spaghetti')) spec.sleeves = 'straps';
  else if (has(s, 'short sleeve', 'manga corta', 'mangas cortas')) spec.sleeves = 'short';
  else if (has(s, 'cap sleeve', 'manga japonesa', 'manguita', 'cap ')) spec.sleeves = 'cap';
  else if (has(s, 'sleeveless', 'sin manga')) spec.sleeves = 'sleeveless';
  if (has(s, 'empire', 'imperio', 'debajo del busto')) spec.waistline = 'empire';
  if (has(s, 'elastic', 'elastico', 'resorte')) spec.closure = 'elastic';
  else if (has(s, 'shirr', 'smock', 'nido de abeja')) spec.closure = 'shirring';
  else if (has(s, 'button', 'boton')) spec.closure = 'buttons';
  else if (has(s, 'zip', 'cremallera', 'cierre', 'zipper')) spec.closure = 'zip';
  if (has(s, 'pocket', 'bolsillo')) spec.pockets = true;
  if (has(s, 'fringe', 'fleco', 'tassel')) spec.fringe = { on: true, length: has(s, 'long fringe', 'flecos largos') ? 35 : 25 };
  if (has(s, 'suede', 'gamuza', ' ante ', 'leather', 'cuero')) { spec.finish = 'suede'; if (!base) spec.color = '#8A5A34'; }
  if (has(s, 'slit', 'abertura', 'raja')) spec.slit = 20;
  if (has(s, 'belt', 'sash', 'cinturon', 'lazo', 'faja', 'bow', 'moño', 'mono')) spec.belt = { ...spec.belt, on: true, bow: has(s, 'bow', 'moño', 'mono', 'lazo', 'sash') };
  if (has(s, 'band', 'stripe', 'strip', 'franja', 'ribete', 'trim', 'banda', 'tira')) spec.band = { ...spec.band, on: true };
  if (spec.type === 'dress' && spec.name === 'New skirt') spec.name = 'New dress';
  if (spec.type === 'skirt' && spec.name === 'New dress') spec.name = 'New skirt';
  return spec;
}

// JSON schema Claude must fill (used by the AI helper).
export const SPEC_FIELDS = `{"type":"skirt|dress","name":"short pretty name","skirtStyle":"pencil|straight|aline|gathered|half|circle","length":"cm from waist to hem","closure":"zip|elastic|buttons|shirring","waistline":"natural|empire|none (none = shift dress)","neckline":"round|v|square","neckDepth":"cm 4-20","sleeves":"straps|sleeveless|cap|short","band":{"on":true,"color":"#hex","width":"cm"},"belt":{"on":false,"color":"#hex","bow":false},"pockets":false,"finish":"plain|suede (suede = faux suede or leather look)","fringe":{"on":false,"length":"cm of fringe hanging at the bottom, part of the total length"},"slit":"cm of side slit up from the hem, 0 if none","color":"#hex main colour if no fabric","notes":"one sentence"}`;

export function cleanSpec(raw, m, base) {
  const s = { ...(base || newSpec(raw.type === 'dress' ? 'dress' : 'skirt', m)) };
  const pick = (v, list, d) => list.includes(v) ? v : d;
  s.type = pick(raw.type, ['skirt', 'dress'], s.type);
  if (raw.name) s.name = String(raw.name).slice(0, 40);
  s.skirtStyle = pick(raw.skirtStyle, SKIRT_STYLES, s.skirtStyle);
  if (+raw.length) s.length = Math.max(25, Math.min(m.waistToFloor, +raw.length));
  s.closure = pick(raw.closure, ['zip', 'elastic', 'buttons', 'shirring'], s.closure);
  s.waistline = pick(raw.waistline, ['natural', 'empire', 'none'], s.waistline);
  s.neckline = pick(raw.neckline, ['round', 'v', 'square'], s.neckline);
  if (+raw.neckDepth) s.neckDepth = Math.max(3, Math.min(22, +raw.neckDepth));
  s.sleeves = pick(raw.sleeves, ['straps', 'sleeveless', 'cap', 'short'], s.sleeves);
  const hex = v => /^#[0-9a-f]{6}$/i.test(v || '') ? v : null;
  if (raw.band) s.band = { on: !!raw.band.on, color: hex(raw.band.color) || s.band.color, width: Math.max(2, Math.min(20, +raw.band.width || s.band.width)) };
  s.finish = pick(raw.finish, ['plain', 'suede'], s.finish || 'plain');
  if (raw.fringe) s.fringe = { on: !!raw.fringe.on, length: Math.max(5, Math.min(60, +raw.fringe.length || 25)) };
  if (raw.slit !== undefined) s.slit = Math.max(0, Math.min(40, +raw.slit || 0));
  if (raw.belt) s.belt = { on: !!raw.belt.on, color: hex(raw.belt.color) || s.belt.color, bow: !!raw.belt.bow };
  if (typeof raw.pockets === 'boolean') s.pockets = raw.pockets;
  if (hex(raw.color)) s.color = raw.color;
  if (raw.notes) s.notes = String(raw.notes).slice(0, 300);
  return s;
}

export function difficulty(spec) {
  let d = 1;
  if (spec.type === 'dress') d += 1.5;
  if (['pencil', 'straight'].includes(spec.skirtStyle)) d += 0.5;
  if (spec.skirtStyle === 'circle') d += 0.5;
  if (spec.closure === 'zip') d += 0.5;
  if (spec.closure === 'buttons') d += 1;
  if (spec.sleeves === 'short' || spec.sleeves === 'cap') d += 1;
  if (spec.pockets) d += 0.5;
  return Math.min(5, Math.round(d));
}
