// AR Room: place MANY objects in your room through the camera (WebXR: Chrome on Android).
// The object list stays on screen during AR, so you can keep adding objects without leaving.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export async function arRoomSupported() {
  try { return !!(navigator.xr && await navigator.xr.isSessionSupported('immersive-ar')); } catch { return false; }
}

const CSS = `
#arRoom { position: fixed; inset: 0; display: none; z-index: 1000; font-family: system-ui, sans-serif; pointer-events: none; }
#arRoom * { box-sizing: border-box; }
#arRoom .ui { pointer-events: auto; }
#arTop { position: absolute; top: 0; left: 0; right: 0; display: flex; gap: 8px; align-items: center; padding: 12px; }
#arTop button, #arSel button, #arBottom button { font: inherit; border: 0; border-radius: 12px; cursor: pointer; }
#arExit { background: rgba(0,0,0,.65); color: #fff; padding: 10px 14px; font-size: 15px; font-weight: 600; }
#arCount { margin-left: auto; background: rgba(0,0,0,.55); color: #fff; padding: 8px 12px; border-radius: 12px; font-size: 13px; }
#arMsg { position: absolute; top: 64px; left: 50%; transform: translateX(-50%); background: rgba(0,0,0,.6); color: #fff;
  padding: 8px 14px; border-radius: 18px; font-size: 14px; text-align: center; width: max-content; max-width: 92vw; }
#arSel { position: absolute; left: 8px; right: 8px; bottom: 168px; display: none; gap: 6px; justify-content: center; align-items: center;
  background: rgba(255,255,255,.95); padding: 8px; border-radius: 14px; }
#arSel .nm { font-weight: 600; font-size: 13px; flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding-left: 4px; }
#arSel button { background: #374151; color: #fff; padding: 9px 10px; font-size: 14px; font-weight: 600; white-space: nowrap; }
#arSel button.red { background: #dc2626; }
#arBottom { position: absolute; left: 0; right: 0; bottom: 0; background: rgba(255,255,255,.95); padding-bottom: 8px; }
#arCats { display: flex; gap: 6px; overflow-x: auto; padding: 8px 10px 0; }
#arCats button { flex: 0 0 auto; padding: 6px 11px; border-radius: 16px; background: #e2e5ea; color: #333; font-size: 13px; }
#arCats button.on { background: #1f2937; color: #fff; font-weight: 600; }
#arList { display: flex; gap: 8px; overflow-x: auto; padding: 8px 10px 0; }
#arList button { flex: 0 0 auto; width: 76px; padding: 6px 4px; border: 2px solid #ddd; background: #fff; font-size: 11px; color: #222;
  display: flex; flex-direction: column; align-items: center; gap: 2px; }
#arList button span { font-size: 24px; }
#arList button.on { border-color: #2563eb; background: #eff6ff; }
`;

export function createARRoom({ objects, categories }) {
  // ---------- page elements ----------
  const style = document.createElement('style'); style.textContent = CSS; document.head.appendChild(style);
  const root = document.createElement('div'); root.id = 'arRoom';
  root.innerHTML = `
    <div id="arTop"><button id="arExit" class="ui">✕ Exit AR</button><span id="arCount">0 objects</span></div>
    <div id="arMsg">Move your phone slowly to find the floor</div>
    <div id="arSel" class="ui"><span class="nm" id="arSelName"></span>
      <button id="arMove">✥ Move</button><button id="arRotL">⟲</button><button id="arRotR">⟳</button><button id="arDel" class="red">🗑</button></div>
    <div id="arBottom" class="ui"><div id="arCats"></div><div id="arList"></div></div>`;
  document.body.appendChild(root);
  const $ = (id) => root.querySelector('#' + id);
  // taps on the buttons must not also count as taps in the AR scene
  root.querySelectorAll('.ui').forEach(el => el.addEventListener('beforexrselect', e => e.preventDefault()));

  // ---------- 3D ----------
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(window.devicePixelRatio);
  renderer.xr.enabled = true;
  renderer.domElement.style.display = 'none';
  document.body.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(70, 1, 0.01, 50);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8070, 2.2));
  const sun = new THREE.DirectionalLight(0xffffff, 1.4); sun.position.set(1, 3, 2); scene.add(sun);

  // ring that shows where the object will go
  const reticle = new THREE.Mesh(new THREE.RingGeometry(0.1, 0.13, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  reticle.matrixAutoUpdate = false; reticle.visible = false; scene.add(reticle);

  // soft shadow under each object so it looks like it stands on the floor
  const shadowTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 10, 64, 64, 64); gr.addColorStop(0, 'rgba(0,0,0,.45)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
  })();

  const loader = new GLTFLoader(), cache = {};
  function loadModel(o) {
    if (!cache[o.id]) cache[o.id] = loader.loadAsync(o.file).then(gltf => {
      const model = gltf.scene, box = new THREE.Box3().setFromObject(model);
      const c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
      model.position.set(-c.x, -box.min.y, -c.z);          // stand on the floor, centered
      const wrap = new THREE.Group(); wrap.add(model);
      const sh = new THREE.Mesh(new THREE.PlaneGeometry(size.x * 1.3, size.z * 1.3).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
      sh.position.y = 0.002; wrap.add(sh);
      return wrap;
    });
    return cache[o.id];
  }

  // ---------- state ----------
  let session = null, hitSource = null, refSpace = null;
  let pendingObj = null, preview = null;     // object chosen from the list, following the ring
  let moving = null;                         // placed object being moved
  let selected = null;
  const placed = [];                         // { obj, info }
  const byObj = new Map();
  let currentCat = categories[0].id;

  const msg = (t) => { $('arMsg').textContent = t; $('arMsg').style.display = t ? '' : 'none'; };
  const updateCount = () => { $('arCount').textContent = placed.length + (placed.length === 1 ? ' object' : ' objects'); };
  function helpText() {
    if (!reticle.visible) return msg('Move your phone slowly to find the floor');
    if (moving) return msg('Tap the screen to drop ' + byObj.get(moving).info.name);
    if (pendingObj) return msg('Tap the screen to place the ' + pendingObj.name);
    msg(placed.length ? 'Pick another object below, or tap a placed object to change it' : 'Pick an object below');
  }

  function renderList() {
    $('arCats').innerHTML = ''; $('arList').innerHTML = '';
    for (const c of categories) {
      const b = document.createElement('button'); b.textContent = c.icon + ' ' + c.name; if (c.id === currentCat) b.className = 'on';
      b.onclick = () => { currentCat = c.id; renderList(); $('arList').scrollLeft = 0; };
      $('arCats').appendChild(b);
    }
    for (const o of objects.filter(o => o.cat === currentCat)) {
      const b = document.createElement('button'); b.innerHTML = `<span>${o.icon}</span>${o.name}`;
      if (pendingObj && pendingObj.id === o.id) b.className = 'on';
      b.onclick = () => choose(o);
      $('arList').appendChild(b);
    }
  }

  async function choose(o) {
    select(null); moving = null;
    pendingObj = o; renderList();
    msg('Loading ' + o.name + '…');
    const tpl = await loadModel(o);
    if (pendingObj !== o) return;                       // picked something else meanwhile
    if (preview) scene.remove(preview);
    preview = tpl.clone(true);
    preview.traverse(m => { if (m.isMesh && m.material) { m.material = m.material.clone(); m.material.transparent = true; m.material.opacity *= 0.6; } });
    scene.add(preview); helpText();
  }

  function select(obj) {
    selected = obj;
    $('arSel').style.display = obj ? 'flex' : 'none';
    if (obj) { const { info } = byObj.get(obj); $('arSelName').textContent = info.icon + ' ' + info.name; }
  }

  // tap on the camera view (not on a button)
  async function onSelect(e) {
    if (moving) { moving = null; helpText(); return; }
    if (pendingObj && preview && reticle.visible) {
      const tpl = await loadModel(pendingObj);
      const obj = tpl.clone(true);
      obj.position.copy(preview.position); obj.quaternion.copy(preview.quaternion);
      scene.add(obj); placed.push({ obj, info: pendingObj }); byObj.set(obj, { obj, info: pendingObj });
      scene.remove(preview); preview = null; pendingObj = null;
      renderList(); updateCount(); select(obj); helpText();
      return;
    }
    // otherwise: did the tap hit a placed object?
    const pose = e.frame.getPose(e.inputSource.targetRaySpace, refSpace);
    if (!pose) return;
    const m = new THREE.Matrix4().fromArray(pose.transform.matrix);
    const ray = new THREE.Raycaster();
    ray.ray.origin.setFromMatrixPosition(m);
    ray.ray.direction.set(0, 0, -1).transformDirection(m);
    const hit = ray.intersectObjects(placed.map(p => p.obj), true)[0];
    let o = hit && hit.object; while (o && !byObj.has(o)) o = o.parent;
    select(o || null);
  }

  $('arMove').onclick = () => { if (selected) { moving = selected; helpText(); } };
  $('arRotL').onclick = () => { if (selected) selected.rotateY(Math.PI / 8); };
  $('arRotR').onclick = () => { if (selected) selected.rotateY(-Math.PI / 8); };
  $('arDel').onclick = () => {
    if (!selected) return;
    scene.remove(selected); placed.splice(placed.findIndex(p => p.obj === selected), 1); byObj.delete(selected);
    select(null); updateCount(); helpText();
  };
  $('arExit').onclick = () => session && session.end();

  // ---------- every frame ----------
  const yaw = new THREE.Euler(), camPos = new THREE.Vector3();
  let sawFloor = false;
  renderer.setAnimationLoop((t, frame) => {
    if (!frame) return;
    if (hitSource) {
      const hits = frame.getHitTestResults(hitSource);
      const pose = hits.length && hits[0].getPose(refSpace);
      reticle.visible = !!pose;
      if (pose) reticle.matrix.fromArray(pose.transform.matrix);
      const follow = preview || moving;
      if (follow && pose) {
        follow.visible = true;
        follow.position.setFromMatrixPosition(reticle.matrix);
        if (follow === preview) {                            // face the person
          camera.getWorldPosition(camPos);
          yaw.set(0, Math.atan2(camPos.x - follow.position.x, camPos.z - follow.position.z), 0);
          follow.quaternion.setFromEuler(yaw);
        }
      } else if (preview) preview.visible = false;
      if (reticle.visible !== sawFloor) { sawFloor = reticle.visible; helpText(); }
    }
    renderer.render(scene, camera);
  });

  // ---------- start / stop ----------
  async function start(firstObject) {
    if (firstObject) currentCat = firstObject.cat;
    renderList();
    root.style.display = 'block';
    try {
      session = await navigator.xr.requestSession('immersive-ar', {
        requiredFeatures: ['hit-test'], optionalFeatures: ['dom-overlay'], domOverlay: { root },
      });
    } catch (err) { root.style.display = 'none'; throw err; }
    renderer.xr.setReferenceSpaceType('local');
    await renderer.xr.setSession(session);
    refSpace = renderer.xr.getReferenceSpace();
    const viewer = await session.requestReferenceSpace('viewer');
    hitSource = await session.requestHitTestSource({ space: viewer });
    session.addEventListener('select', onSelect);
    session.addEventListener('end', () => {
      hitSource = null; session = null; root.style.display = 'none';
      if (preview) { scene.remove(preview); preview = null; } pendingObj = null; moving = null; select(null);
      // positions belong to this AR session's map of the room, so start fresh next time
      for (const p of placed) scene.remove(p.obj); placed.length = 0; byObj.clear(); updateCount(); sawFloor = false;
    });
    if (firstObject) { currentCat = firstObject.cat; choose(firstObject); } else helpText();
  }

  return {
    start, get placed() { return placed; },
    // for automated tests (no camera): pretend the floor is found and taps happen
    _test: { choose, tap: () => onSelect({}), floor: (v) => { reticle.visible = v; reticle.matrix.identity(); if (preview) preview.visible = v; },
             show: () => { renderList(); root.style.display = 'block'; }, get selected() { return selected; } },
  };
}
