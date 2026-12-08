// Your own uploaded houses and objects (.obj + .mtl + textures, .glb, .gltf).
// Files are kept on this phone/computer (IndexedDB), never sent anywhere.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { MTLLoader } from 'three/addons/loaders/MTLLoader.js';

// ---------- storage ----------
const DB = 'ar-planner', STORE = 'uploads';
function db() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' });
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
async function tx(mode, fn) {
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction(STORE, mode), req = fn(t.objectStore(STORE));
    t.oncomplete = () => res(req?.result); t.onerror = () => rej(t.error);
  });
}
export const listUploads = () => tx('readonly', s => s.getAll()).catch(() => []);
export const saveUpload = (rec) => tx('readwrite', s => s.put(rec));
export const deleteUpload = (id) => tx('readwrite', s => s.delete(id));

export const UNITS = { m: 1, cm: 0.01, mm: 0.001, in: 0.0254, ft: 0.3048 };
export const UNIT_NAMES = { m: 'meters', cm: 'centimeters', mm: 'millimeters', in: 'inches', ft: 'feet' };
const MODEL_EXT = /\.(obj|glb|gltf)$/i;

// make a record from the files the person picked
export function makeRecord(kind, fileList) {
  const files = [...fileList];
  const main = files.find(f => MODEL_EXT.test(f.name));
  if (!main) throw new Error('Please choose a .obj, .glb or .gltf file.');
  return {
    id: (kind === 'house' ? 'up-house-' : 'up-obj-') + Date.now().toString(36),
    kind, name: main.name.replace(MODEL_EXT, ''), main: main.name,
    files: files.map(f => ({ name: f.name, blob: f })),
    unit: 'auto', zUp: 'auto', created: Date.now(),
  };
}

// ---------- loading ----------
function toStandard(m) {
  if (m.isMeshStandardMaterial) return m;
  const s = new THREE.MeshStandardMaterial({
    name: m.name, color: m.color ? m.color.clone() : 0xcccccc, map: m.map || null,
    transparent: m.transparent || m.opacity < 1, opacity: m.opacity ?? 1, side: m.side,
    roughness: 0.8, metalness: 0, vertexColors: m.vertexColors,
  });
  if (s.map) s.map.colorSpace = THREE.SRGBColorSpace;
  return s;
}

// read the raw model (in its own units and orientation)
async function readRaw(rec) {
  const urls = {};
  for (const f of rec.files) urls[f.name.toLowerCase()] = URL.createObjectURL(f.blob);
  const manager = new THREE.LoadingManager();
  // the model refers to its textures by file name: point those names at the uploaded files
  manager.setURLModifier(u => urls[decodeURIComponent(u.split(/[\\/]/).pop()).toLowerCase()] || u);
  try {
    const mainUrl = urls[rec.main.toLowerCase()];
    if (/\.obj$/i.test(rec.main)) {
      const loader = new OBJLoader(manager);
      const mtl = rec.files.find(f => /\.mtl$/i.test(f.name));
      if (mtl) {
        const mats = new MTLLoader(manager).parse(await mtl.blob.text(), '');
        mats.preload(); loader.setMaterials(mats);
      }
      const obj = loader.parse(await rec.files.find(f => f.name === rec.main).blob.text());
      await new Promise(r => { if (manager.itemsLoaded >= manager.itemsTotal) r(); else manager.onLoad = r; setTimeout(r, 8000); });
      return obj;
    }
    const gltf = await new GLTFLoader(manager).loadAsync(mainUrl);
    return gltf.scene;
  } finally {
    setTimeout(() => Object.values(urls).forEach(URL.revokeObjectURL), 15000);
  }
}

// guess the units from the size: a house is roughly 4–60 m wide, an object 0.05–8 m
export function guessUnit(kind, maxSize) {
  if (kind === 'house') return maxSize > 2000 ? 'mm' : maxSize > 200 ? 'cm' : 'm';
  return maxSize > 400 ? 'mm' : maxSize > 12 ? 'cm' : 'm';
}
// guess if the model is lying on its side (Z axis up, common in CAD / SketchUp exports)
function guessZUp(kind, size) {
  if (kind !== 'house') return false;
  return size.y > Math.min(size.x, size.z) * 1.2 && size.z < size.y * 0.5;
}

// load an uploaded model at real size, standing up.
// house: corner at (0,0,0), returns size [W, D]. object: centered, standing on y = 0.
export async function loadUpload(rec) {
  const raw = await readRaw(rec);
  raw.traverse(o => {
    if (!o.isMesh) return;
    o.material = Array.isArray(o.material) ? o.material.map(toStandard) : toStandard(o.material);
    o.castShadow = o.receiveShadow = true;
  });
  const rawSize = new THREE.Box3().setFromObject(raw).getSize(new THREE.Vector3());
  const unit = rec.unit === 'auto' ? guessUnit(rec.kind, Math.max(rawSize.x, rawSize.y, rawSize.z)) : rec.unit;
  const zUp = rec.zUp === 'auto' ? guessZUp(rec.kind, rawSize) : rec.zUp;
  const inner = new THREE.Group(); inner.add(raw);
  inner.scale.setScalar(UNITS[unit]);
  if (zUp) inner.rotation.x = -Math.PI / 2;
  inner.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(inner), size = box.getSize(new THREE.Vector3());
  if (rec.kind === 'house') inner.position.set(-box.min.x, -box.min.y, -box.min.z);
  else { const c = box.getCenter(new THREE.Vector3()); inner.position.set(-c.x, -box.min.y, -c.z); }
  const g = new THREE.Group(); g.add(inner); g.name = rec.name;
  g.userData.size = [size.x, size.z];
  g.userData.info = { unit, zUp, size: [size.x, size.y, size.z] };
  return g;
}
