// Local-first storage in IndexedDB. Everything stays on this device.
const DB_NAME = 'deyci-atelier';
const STORES = ['fabrics', 'base', 'designs', 'collections', 'wardrobe', 'kv'];
let dbp;

function open() {
  if (dbp) return dbp;
  dbp = new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => {
      for (const s of STORES) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s, { keyPath: 'id' });
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}

function tx(store, mode, fn) {
  return open().then(db => new Promise((res, rej) => {
    const t = db.transaction(store, mode);
    const s = t.objectStore(store);
    const out = fn(s);
    t.oncomplete = () => res(out && 'result' in out ? out.result : out);
    t.onerror = () => rej(t.error);
  }));
}

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export const db = {
  all: (store) => tx(store, 'readonly', s => s.getAll()).then(a => (a || []).sort((x, y) => (y.updated || 0) - (x.updated || 0))),
  get: (store, id) => tx(store, 'readonly', s => s.get(id)),
  put: (store, obj) => { obj.updated = Date.now(); if (!obj.created) obj.created = obj.updated; return tx(store, 'readwrite', s => s.put(obj)).then(() => obj); },
  del: (store, id) => tx(store, 'readwrite', s => s.delete(id)),
  async getKV(key, def) { const r = await this.get('kv', key); return r ? r.value : def; },
  setKV(key, value) { return tx('kv', 'readwrite', s => s.put({ id: key, value })); },
  async exportAll() {
    const out = { app: 'deyci-atelier', version: 1, exported: new Date().toISOString() };
    for (const s of STORES) out[s] = await tx(s, 'readonly', st => st.getAll());
    out.kv = (out.kv || []).filter(r => !(r.value instanceof Blob)); // her 3D avatar file stays on this device
    return out;
  },
  async importAll(data) {
    if (!data || data.app !== 'deyci-atelier') throw new Error('Not an Atelier backup');
    for (const s of STORES) if (Array.isArray(data[s])) for (const o of data[s]) await tx(s, 'readwrite', st => st.put(o));
  }
};

// Shrink a photo so storage stays small. Returns a JPEG data URL.
export function fileToDataURL(file, max = 1400, q = 0.86) {
  return new Promise((res, rej) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      res(c.toDataURL('image/jpeg', q));
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('Could not read image')); };
    img.src = url;
  });
}
