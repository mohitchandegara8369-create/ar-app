// Room Planner: place objects inside a 3D house, then view the furnished house in AR.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { categories, objects } from './catalog.js';
import { houses } from './houses.js';
import { listUploads, saveUpload, deleteUpload, makeRecord, loadUpload, UNIT_NAMES } from './uploads.js';

const $ = (id) => document.getElementById(id);
const catalog = Object.fromEntries(objects.map(o => [o.id, o]));
const uploads = {};   // your uploaded houses and objects, by id
const SNAP = 0.05;          // move objects in 5 cm steps
const SAVE_KEY = 'planner-v1:';

// ---------- renderer, scene, camera ----------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.localClippingEnabled = true;   // used to cut uploaded houses at 1 m for 'Walls: Low'
$('view').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xe9eaee);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.6;

const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 300);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.47;
controls.minDistance = 2; controls.maxDistance = 70;

scene.add(new THREE.HemisphereLight(0xffffff, 0xb0a89a, 1.2));
const sun = new THREE.DirectionalLight(0xffffff, 1.6);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0005;
scene.add(sun, sun.target);

const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ color: 0xdfe1e6, roughness: 1 }));
ground.rotation.x = -Math.PI / 2; ground.position.y = -0.02; ground.receiveShadow = true;
scene.add(ground);

// ---------- textures for floors ----------
function canvasTex(size, draw) {
  const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}
function rnd(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }
const planks = (base, line, seed) => canvasTex(512, (g, s) => {
  const R = rnd(seed); const rows = 8, h = s / rows;
  for (let r = 0; r < rows; r++) {
    let x = -R() * 200;
    while (x < s) {
      const len = 160 + R() * 200, l = 40 + R() * 14;
      g.fillStyle = `hsl(${base[0]},${base[1]}%,${l * base[2]}%)`; g.fillRect(x, r * h, len, h);
      g.strokeStyle = line; g.lineWidth = 2; g.strokeRect(x, r * h, len, h); x += len;
    }
  }
});
const FLOOR = {
  wood: { tex: planks([30, 45, 1], '#3b2614', 3), tile: 2 },
  wood2: { tex: planks([25, 25, 1.3], '#5a4636', 8), tile: 2 },
  tile: { tex: canvasTex(256, (g, s) => { g.fillStyle = '#dcdfe3'; g.fillRect(0, 0, s, s); g.strokeStyle = '#9aa1ab'; g.lineWidth = 4; for (let i = 0; i <= s; i += s / 4) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, s); g.moveTo(0, i); g.lineTo(s, i); g.stroke(); } }), tile: 1.2 },
  carpet: { tex: canvasTex(256, (g, s) => { const R = rnd(5); g.fillStyle = '#5b6b8c'; g.fillRect(0, 0, s, s); for (let i = 0; i < 5000; i++) { g.fillStyle = R() > 0.5 ? 'rgba(255,255,255,.06)' : 'rgba(0,0,0,.08)'; g.fillRect(R() * s, R() * s, 2, 2); } }), tile: 1.5 },
  grass: { tex: canvasTex(256, (g, s) => { const R = rnd(9); g.fillStyle = '#5c9a3c'; g.fillRect(0, 0, s, s); for (let i = 0; i < 4000; i++) { g.fillStyle = `hsl(${85 + R() * 30},${40 + R() * 25}%,${28 + R() * 20}%)`; g.fillRect(R() * s, R() * s, 1.5, 4); } }), tile: 2 },
};
const floorMats = Object.fromEntries(Object.entries(FLOOR).map(([k, v]) => [k, new THREE.MeshStandardMaterial({ map: v.tex, roughness: 0.85 })]));

function labelMesh(text, sub) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 160;
  const g = c.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = 'bold 52px system-ui, sans-serif'; g.lineWidth = 8; g.strokeStyle = 'rgba(255,255,255,.85)'; g.fillStyle = '#1f2937';
  g.strokeText(text, 256, 60); g.fillText(text, 256, 60);
  g.font = '38px system-ui, sans-serif'; g.strokeText(sub, 256, 118); g.fillText(sub, 256, 118);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.5), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.renderOrder = 1; m.userData.isLabel = true;
  return m;
}

// ---------- build a house from its plan ----------
const wallSide = new THREE.MeshStandardMaterial({ color: 0xf3f1ec, roughness: 0.9 });
const wallTop = new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.9 });
const fenceMat = new THREE.MeshStandardMaterial({ color: 0x8b6a47, roughness: 0.9 });
const glassMat = new THREE.MeshStandardMaterial({ color: 0x9fd3ff, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.35 });

function buildHouse(house, wallH) {
  const g = new THREE.Group(); g.name = house.name;
  let W = 0, D = 0;
  for (const [name, x, z, w, d, type] of house.rooms) {
    const geo = new THREE.PlaneGeometry(w, d);
    const uv = geo.attributes.uv, tile = FLOOR[type].tile;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / tile, uv.getY(i) * d / tile);
    const f = new THREE.Mesh(geo, floorMats[type]);
    f.rotation.x = -Math.PI / 2; f.position.set(x + w / 2, 0.001, z + d / 2); f.receiveShadow = true; g.add(f);
    const lbl = labelMesh(name, `${w} × ${d} m`); lbl.position.set(x + w / 2, 0.01, z + d / 2); g.add(lbl);
    W = Math.max(W, x + w); D = Math.max(D, z + d);
  }
  for (const wall of house.walls) g.add(buildWall(wall, wallH));
  g.userData.size = [W, D];
  return g;
}

function buildWall({ from, to, kind, open = [] }, wallH) {
  const fence = kind === 'fence';
  const t = fence ? 0.06 : kind === 'ext' ? 0.2 : 0.1;
  const H = fence ? Math.min(1.0, wallH) : wallH;
  const mats = fence ? fenceMat : [wallSide, wallSide, wallTop, wallSide, wallSide, wallSide];
  const dx = to[0] - from[0], dz = to[1] - from[1], L = Math.hypot(dx, dz);
  const g = new THREE.Group();
  g.position.set(from[0], 0, from[1]); g.rotation.y = -Math.atan2(dz, dx);
  const piece = (a, b, y0, y1, m = mats, th = t) => {
    y1 = Math.min(y1, H); if (b - a < 0.005 || y1 - y0 < 0.005) return;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(b - a, y1 - y0, th), m);
    mesh.position.set((a + b) / 2, (y0 + y1) / 2, 0); mesh.castShadow = mesh.receiveShadow = true; g.add(mesh);
  };
  const ops = [...open].sort((p, q) => p.at - q.at);
  let pos = -t / 2;                                    // extend ends to close corners
  for (const o of ops) {
    const a = o.at - o.w / 2, b = o.at + o.w / 2;
    piece(pos, a, 0, H);
    if (o.type === 'door') piece(a, b, 2.1, H);
    if (o.type === 'window') { piece(a, b, 0, 0.9); piece(a, b, 2.1, H); piece(a, b, 0.9, 2.1, glassMat, 0.02); }
    if (o.type === 'high') { piece(a, b, 0, 1.5); piece(a, b, 2.1, H); piece(a, b, 1.5, 2.1, glassMat, 0.02); }
    if (o.type === 'glass') { piece(a, b, 2.1, H); piece(a, b, 0, 2.1, glassMat, 0.02); }
    pos = b;
  }
  piece(pos, L + t / 2, 0, H);
  return g;
}

// ---------- load object models ----------
const loader = new GLTFLoader();
const modelCache = {};
function loadModel(id) {
  if (!modelCache[id] && catalog[id].upload) modelCache[id] = loadUpload(catalog[id].upload);
  if (!modelCache[id]) modelCache[id] = loader.loadAsync(catalog[id].file).then(gltf => {
    const model = gltf.scene; model.scale.setScalar(catalog[id].scale || 1);
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model), c = box.getCenter(new THREE.Vector3());
    model.position.set(-c.x, -box.min.y, -c.z);       // stand on the floor, centered
    model.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
    const wrap = new THREE.Group(); wrap.add(model); return wrap;
  });
  return modelCache[id];
}

// ---------- state ----------
let house, houseGroup, wallsHigh = true;
const itemsGroup = new THREE.Group(); scene.add(itemsGroup);
let placed = [];         // { id, obj }
let selected = null;
const entryOf = new WeakMap();   // 3D object -> placed entry
const selBox = new THREE.BoxHelper(undefined, 0x2563eb); selBox.visible = false; scene.add(selBox);

async function addItem(id, x, z, rotDeg = 0, select = false) {
  const template = await loadModel(id);
  const obj = template.clone(true);
  obj.position.set(x, 0, z); obj.rotation.y = THREE.MathUtils.degToRad(rotDeg);
  const entry = { id, obj }; entryOf.set(obj, entry);
  itemsGroup.add(obj); placed.push(entry);
  if (select) selectItem(entry);
  return entry;
}

function selectItem(entry) {
  selected = entry;
  $('tools').style.display = entry ? 'flex' : 'none';
  selBox.visible = !!entry;
  $('objFix').style.display = entry && catalog[entry.id].upload ? '' : 'none';
  if (entry) { $('selName').textContent = catalog[entry.id].icon + ' ' + catalog[entry.id].name; selBox.setFromObject(entry.obj); }
}

function save() {
  const data = placed.map(e => [e.id, +e.obj.position.x.toFixed(2), +e.obj.position.z.toFixed(2), Math.round(THREE.MathUtils.radToDeg(e.obj.rotation.y))]);
  localStorage.setItem(SAVE_KEY + house.id, JSON.stringify(data));
}

async function loadHouse(id, useDefaults = false) {
  $('loading').style.display = 'flex';
  const rec = uploads[id];
  house = rec && rec.kind === 'house' ? { id, name: rec.name, furniture: [], upload: rec } : houses.find(h => h.id === id) || houses[0];
  localStorage.setItem(SAVE_KEY + 'last', house.id);
  $('houseSel').value = house.id;
  $('houseFix').style.display = house.upload ? '' : 'none';
  if (houseGroup) scene.remove(houseGroup);
  try { houseGroup = await makeHouseGroup(); }
  catch (err) { alert('Could not open this house file: ' + err.message); house = houses[0]; houseGroup = await makeHouseGroup(); }
  scene.add(houseGroup);
  selectItem(null); itemsGroup.clear(); placed = [];
  let layout = house.furniture;
  const saved = !useDefaults && localStorage.getItem(SAVE_KEY + house.id);
  if (saved) try { layout = JSON.parse(saved); } catch {}
  await Promise.all(layout.filter(([oid]) => catalog[oid]).map(([oid, x, z, r]) => addItem(oid, x, z, r)));
  const [W, D] = houseGroup.userData.size, span = Math.max(W, D);
  controls.target.set(W / 2, 0, D / 2);
  fitCamera();
  sun.position.set(W / 2 + 8, 20, D / 2 + 6); sun.target.position.set(W / 2, 0, D / 2);
  const sc = sun.shadow.camera; sc.left = sc.bottom = -span * 0.8; sc.right = sc.top = span * 0.8; sc.near = 1; sc.far = 60; sc.updateProjectionMatrix();
  $('loading').style.display = 'none';
}

async function makeHouseGroup() {
  if (!house.upload) return buildHouse(house, wallsHigh ? 2.7 : 1.0);
  const g = await loadUpload(house.upload); applyClip(g); return g;
}
// uploaded houses can't be rebuilt with low walls, so cut them at 1 m instead
const clipPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1.0);
function applyClip(g) {
  g.traverse(o => { if (o.isMesh) for (const m of [].concat(o.material)) { m.clippingPlanes = wallsHigh ? null : [clipPlane]; m.needsUpdate = true; } });
}
async function rebuildWalls() {
  if (house.upload) { applyClip(houseGroup); return; }
  scene.remove(houseGroup);
  houseGroup = await makeHouseGroup(); scene.add(houseGroup);
}

// frame the whole house, whatever the screen shape (phones are tall and narrow)
function fitCamera() {
  const [W, D] = houseGroup.userData.size;
  const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), tanH = tanV * camera.aspect;
  const dist = Math.max((W / 2) / tanH, (D / 2) / tanV) * 1.15 + 2;
  const el = THREE.MathUtils.degToRad(58);
  camera.position.set(W / 2, Math.sin(el) * dist, D / 2 + Math.cos(el) * dist);
  controls.update();
}

// ---------- touch / mouse: drag objects, otherwise orbit ----------
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
let drag = null, down = null;
function setRay(e) {
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
}
function floorPoint(e) { setRay(e); return ray.ray.intersectPlane(floorPlane, new THREE.Vector3()); }
function clampToHouse(v) {
  const [W, D] = houseGroup.userData.size;
  v.x = THREE.MathUtils.clamp(v.x, -1, W + 1); v.z = THREE.MathUtils.clamp(v.z, -1, D + 1); return v;
}

renderer.domElement.addEventListener('pointerdown', (e) => {
  down = { x: e.clientX, y: e.clientY, t: performance.now() };
  if (!e.isPrimary || drag) return;
  setRay(e);
  const hit = ray.intersectObjects(itemsGroup.children, true)[0];
  if (!hit) return;
  let o = hit.object; while (o && !entryOf.has(o)) o = o.parent;
  if (!o) return;
  e.stopImmediatePropagation();              // don't let the camera rotate
  selectItem(entryOf.get(o));
  const p = floorPoint(e) || o.position.clone();
  drag = { entry: entryOf.get(o), off: o.position.clone().sub(p), id: e.pointerId };
  renderer.domElement.setPointerCapture(e.pointerId);
  $('hint').style.display = 'none';
}, { capture: true });

renderer.domElement.addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  const p = floorPoint(e); if (!p) return;
  p.add(drag.off); clampToHouse(p);
  drag.entry.obj.position.set(Math.round(p.x / SNAP) * SNAP, 0, Math.round(p.z / SNAP) * SNAP);
  selBox.setFromObject(drag.entry.obj);
});

const endDrag = (e) => {
  if (drag && e.pointerId === drag.id) { drag = null; save(); return; }
  // a quick tap on empty space clears the selection
  if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 6 && performance.now() - down.t < 400) {
    setRay(e); if (!ray.intersectObjects(itemsGroup.children, true).length) selectItem(null);
  }
};
renderer.domElement.addEventListener('pointerup', endDrag);
renderer.domElement.addEventListener('pointercancel', (e) => { if (drag && e.pointerId === drag.id) { drag = null; save(); } });

// put a new object on the nearest spot (inside the house) where it doesn't overlap anything
function moveToFreeSpot(entry) {
  const obj = entry.obj, start = obj.position.clone(), [W, D] = houseGroup.userData.size;
  const others = placed.filter(e => e !== entry).map(e => new THREE.Box3().setFromObject(e.obj));
  const fits = () => {
    const b = new THREE.Box3().setFromObject(obj);
    if (b.min.x < 0 || b.min.z < 0 || b.max.x > W || b.max.z > D) return false;
    b.expandByScalar(-0.02);
    return !others.some(o => o.intersectsBox(b));
  };
  for (let r = 0; r <= Math.max(W, D); r += 0.25) {
    const steps = r === 0 ? 1 : Math.ceil(2 * Math.PI * r / 0.25);
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      obj.position.set(Math.round((start.x + Math.cos(a) * r) / SNAP) * SNAP, 0, Math.round((start.z + Math.sin(a) * r) / SNAP) * SNAP);
      obj.updateMatrixWorld(true);
      if (fits()) return;
    }
  }
  obj.position.copy(start);   // no free spot: leave it where the camera looks
}

// ---------- buttons ----------
const pal = $('palette');
let currentCat = categories[0].id;
function renderPalette() {
  // category tabs (plus "My uploads" once you have uploaded an object)
  const cats = [...categories];
  if (Object.values(catalog).some(o => o.upload)) cats.push({ id: 'mine', name: 'My uploads', icon: '📁' });
  if (!cats.some(c => c.id === currentCat)) currentCat = categories[0].id;
  $('catBar').innerHTML = '';
  for (const c of cats) {
    const b = document.createElement('button'); b.className = 'cat' + (c.id === currentCat ? ' active' : '');
    b.textContent = c.icon + ' ' + c.name;
    b.onclick = () => { currentCat = c.id; renderPalette(); pal.scrollLeft = 0; };
    $('catBar').appendChild(b);
  }
  pal.innerHTML = '';
  const up = document.createElement('button'); up.className = 'pal upload';
  up.innerHTML = '<span>➕</span>Upload'; up.onclick = () => { $('upPanel').style.display = 'flex'; };
  pal.appendChild(up);
  for (const o of Object.values(catalog)) if ((o.upload ? 'mine' : o.cat) === currentCat) addPaletteButton(o);
}
function addPaletteButton(o) {
  const b = document.createElement('button'); b.className = 'pal';
  b.innerHTML = `<span>${o.icon}</span>${o.name}`;
  b.onclick = async () => {
    // drop the new object where the camera is looking
    const p = floorPoint({ clientX: innerWidth / 2, clientY: innerHeight / 2 }) || controls.target.clone();
    clampToHouse(p);
    const entry = await addItem(o.id, Math.round(p.x / SNAP) * SNAP, Math.round(p.z / SNAP) * SNAP, 0, false);
    moveToFreeSpot(entry); selectItem(entry);
    save(); $('hint').style.display = 'none';
  };
  pal.appendChild(b);
}
$('rotBtn').onclick = () => { if (!selected) return; selected.obj.rotation.y += Math.PI / 4; selBox.setFromObject(selected.obj); save(); };
$('dupBtn').onclick = async () => {
  if (!selected) return; const s = selected.obj;
  await addItem(selected.id, s.position.x + 0.5, s.position.z + 0.5, THREE.MathUtils.radToDeg(s.rotation.y), true); save();
};
$('delBtn').onclick = () => {
  if (!selected) return; itemsGroup.remove(selected.obj); placed = placed.filter(e => e !== selected); selectItem(null); save();
};
$('wallsBtn').onclick = () => { wallsHigh = !wallsHigh; $('wallsBtn').textContent = 'Walls: ' + (wallsHigh ? 'High' : 'Low'); rebuildWalls(); };
$('resetBtn').onclick = () => { if (confirm('Reset this house to its starting furniture?')) { localStorage.removeItem(SAVE_KEY + house.id); loadHouse(house.id, true); } };
const sel = $('houseSel');
function renderHouseOptions() {
  sel.innerHTML = '';
  for (const h of houses) sel.add(new Option(h.name, h.id));
  for (const r of Object.values(uploads)) if (r.kind === 'house') sel.add(new Option('📁 ' + r.name, r.id));
  if (house) sel.value = house.id;
}
sel.onchange = () => loadHouse(sel.value);

// ---------- uploading your own files ----------
function registerUpload(rec) {
  uploads[rec.id] = rec;
  if (rec.kind === 'object') catalog[rec.id] = { id: rec.id, name: rec.name, icon: '📦', upload: rec };
}
async function handleUpload(kind, files) {
  $('upPanel').style.display = 'none';
  if (!files.length) return;
  let rec;
  try { rec = makeRecord(kind, files); } catch (err) { alert(err.message); return; }
  $('loading').textContent = 'Opening your file…'; $('loading').style.display = 'flex';
  try {
    const test = await loadUpload(rec);              // make sure it opens before keeping it
    let meshes = 0; test.traverse(o => { if (o.isMesh) meshes++; });
    if (!meshes) throw new Error('the file has no 3D shapes in it');
  } catch (err) {
    $('loading').style.display = 'none'; $('loading').textContent = 'Loading house…';
    alert('Could not open this file: ' + err.message); return;
  }
  try { await saveUpload(rec); } catch { alert('Note: this browser could not save the file, so it will be gone after you close the page.'); }
  registerUpload(rec);
  $('loading').style.display = 'none'; $('loading').textContent = 'Loading house…';
  if (kind === 'house') { renderHouseOptions(); await loadHouse(rec.id); }
  else {
    currentCat = 'mine'; renderPalette();
    const p = controls.target.clone();
    const entry = await addItem(rec.id, p.x, p.z, 0, false); moveToFreeSpot(entry); selectItem(entry); save();
  }
  openFix(rec);   // show the detected size so it can be corrected
}
$('upHouse').onchange = (e) => { handleUpload('house', e.target.files); e.target.value = ''; };
$('upObj').onchange = (e) => { handleUpload('object', e.target.files); e.target.value = ''; };
$('upClose').onclick = () => { $('upPanel').style.display = 'none'; };

// settings for an uploaded file: units and orientation
let fixRec = null;
async function openFix(rec) {
  fixRec = rec;
  const g = rec.kind === 'house' ? houseGroup : await loadModel(rec.id);
  const { unit, zUp, size } = g.userData.info;
  $('fixTitle').textContent = (rec.kind === 'house' ? '🏠 ' : '📦 ') + rec.name;
  $('fixSize').innerHTML = `Size now: <b>${size.map(v => v.toFixed(2)).join(' × ')} m</b> (width × height × depth).<br>` +
    `Does that look right? If not, change the units below.`;
  $('fixUnit').value = rec.unit; $('fixUnit').options[0].text = `Auto (${UNIT_NAMES[unit]})`;
  $('fixUp').value = String(rec.zUp); $('fixUp').options[0].text = `Auto (${zUp ? 'stood up' : 'as is'})`;
  $('fixPanel').style.display = 'flex';
}
async function applyFix() {
  const rec = fixRec;
  rec.unit = $('fixUnit').value;
  rec.zUp = $('fixUp').value === 'auto' ? 'auto' : $('fixUp').value === 'true';
  await saveUpload(rec).catch(() => {});
  if (rec.kind === 'house') await loadHouse(rec.id);
  else {
    delete modelCache[rec.id];
    for (const e of placed.filter(e => e.id === rec.id)) {
      const { x, z } = e.obj.position, r = THREE.MathUtils.radToDeg(e.obj.rotation.y);
      itemsGroup.remove(e.obj); placed = placed.filter(q => q !== e); await addItem(rec.id, x, z, r);
    }
    selectItem(null); save();
  }
  openFix(rec);
}
$('fixUnit').onchange = applyFix;
$('fixUp').onchange = applyFix;
$('fixDone').onclick = () => { $('fixPanel').style.display = 'none'; };
$('fixDel').onclick = async () => {
  const rec = fixRec;
  if (!confirm(`Delete "${rec.name}" from this device?`)) return;
  await deleteUpload(rec.id).catch(() => {});
  delete uploads[rec.id]; $('fixPanel').style.display = 'none';
  if (rec.kind === 'house') { localStorage.removeItem(SAVE_KEY + rec.id); renderHouseOptions(); await loadHouse(houses[0].id); }
  else {
    delete catalog[rec.id]; delete modelCache[rec.id];
    for (const e of placed.filter(e => e.id === rec.id)) itemsGroup.remove(e.obj);
    placed = placed.filter(e => e.id !== rec.id); selectItem(null); save(); renderPalette();
  }
};
$('houseFix').onclick = () => house.upload && openFix(house.upload);
$('objFix').onclick = () => selected && catalog[selected.id].upload && openFix(catalog[selected.id].upload);

// ---------- AR: export the furnished house as one 3D model ----------
const exporter = new GLTFExporter();
let arUrl = null;
async function buildArModel() {
  const [W, D] = houseGroup.userData.size, s = +$('arScale').value;
  const root = new THREE.Group();
  const inner = new THREE.Group(); inner.position.set(-W / 2, 0, -D / 2);
  inner.add(houseGroup.clone(true), itemsGroup.clone(true));
  inner.traverse(o => { if (o.userData.isLabel) o.visible = false; });   // hide room labels in AR
  root.add(inner); root.scale.setScalar(s);
  const glb = await exporter.parseAsync(root, { binary: true, onlyVisible: true, maxTextureSize: 1024 });
  if (arUrl) URL.revokeObjectURL(arUrl);
  arUrl = URL.createObjectURL(new Blob([glb], { type: 'model/gltf-binary' }));
  $('arViewer').src = arUrl;
}
$('arBtn').onclick = async () => {
  selectItem(null);
  $('loading').textContent = 'Preparing AR…'; $('loading').style.display = 'flex';
  try { await buildArModel(); $('arPanel').style.display = 'flex'; }
  catch (err) { alert('Could not prepare AR: ' + err.message); }
  $('loading').style.display = 'none'; $('loading').textContent = 'Loading house…';
};
$('arScale').onchange = () => buildArModel();
$('arClose').onclick = () => { $('arPanel').style.display = 'none'; };
$('arViewer').addEventListener('load', () => { $('noAr').style.display = $('arViewer').canActivateAR ? 'none' : 'inline'; });

// ---------- render loop ----------
function resize() {
  renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();
renderer.setAnimationLoop(() => { controls.update(); renderer.render(scene, camera); });

// start: load your saved uploads, then the last house you used
(async () => {
  for (const rec of await listUploads()) registerUpload(rec);
  renderPalette(); renderHouseOptions();
  const start = new URLSearchParams(location.search).get('house') || localStorage.getItem(SAVE_KEY + 'last') || houses[0].id;
  await loadHouse(start);
})();
window.__planner = {  // for testing
  get placed() { return placed; }, get house() { return house; }, get houseGroup() { return houseGroup; }, loadHouse, buildArModel,
  screenOf(o) { const b = new THREE.Box3().setFromObject(o), v = b.getCenter(new THREE.Vector3()); v.y = b.max.y * 0.6; v.project(camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; },
};
