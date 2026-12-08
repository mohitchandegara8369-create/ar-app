// Builds real-size 3D models (meters, Y up, floor at y=0, front facing +Z) and exports them as GLB.
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// ---------- helpers ----------
const mat = (color, o = {}) => new THREE.MeshStandardMaterial({
  color, roughness: o.r ?? 0.7, metalness: o.m ?? 0,
  emissive: o.e ?? 0x000000, emissiveIntensity: o.ei ?? 1,
  map: o.map ?? null, emissiveMap: o.emap ?? null,
  transparent: o.opacity !== undefined, opacity: o.opacity ?? 1,
  side: o.side ?? THREE.FrontSide, name: o.name,
});
// box positioned by its BOTTOM center
function box(p, w, h, d, m, x = 0, y = 0, z = 0, round = 0) {
  const g = round ? new RoundedBoxGeometry(w, h, d, 3, round) : new THREE.BoxGeometry(w, h, d);
  const mesh = new THREE.Mesh(g, m); mesh.position.set(x, y + h / 2, z); p.add(mesh); return mesh;
}
function cyl(p, r1, r2, h, m, x = 0, y = 0, z = 0, seg = 24) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), m);
  mesh.position.set(x, y + h / 2, z); p.add(mesh); return mesh;
}
function sphere(p, r, m, x, y, z, seg = 20) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, seg, seg / 2), m);
  mesh.position.set(x, y, z); p.add(mesh); return mesh;
}
// tube between two points
function rod(p, a, b, r, m, seg = 12) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  const len = A.distanceTo(B);
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg), m);
  mesh.position.copy(A).add(B).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
  p.add(mesh); return mesh;
}
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}
function rand(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }
const woodTex = (base, dark, seed = 7) => canvasTex(512, 512, (g, w, h) => {
  const R = rand(seed); g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 90; i++) {
    g.strokeStyle = dark; g.globalAlpha = 0.08 + R() * 0.15; g.lineWidth = 1 + R() * 3;
    const y = R() * h; g.beginPath(); g.moveTo(0, y);
    for (let x = 0; x <= w; x += 32) g.lineTo(x, y + Math.sin(x / 60 + i) * 4 + (R() - 0.5) * 3);
    g.stroke();
  }
  g.globalAlpha = 1;
});
const noiseTex = (base, amt = 18, seed = 3) => canvasTex(256, 256, (g, w, h) => {
  const R = rand(seed); g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 6000; i++) {
    const v = (R() - 0.5) * amt; g.fillStyle = `rgba(${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${Math.abs(v) / 255})`;
    g.fillRect(R() * w, R() * h, 2, 2);
  }
}, [4, 4]);

// ---------- 1. King size bed (1.93 x 2.03 m mattress) ----------
function kingBed() {
  const s = new THREE.Group();
  const wood = mat(0xffffff, { map: woodTex('#6b4a32', '#2e1d10'), r: 0.6 });
  const fabric = mat(0xffffff, { map: noiseTex('#8a8f98', 25), r: 0.95 });
  const sheet = mat(0xf4f2ee, { r: 0.9 });
  const duvet = mat(0xffffff, { map: noiseTex('#3f5873', 20, 9), r: 0.95 });
  const pillowM = mat(0xfaf8f5, { r: 0.9 });
  const accent = mat(0xc9a26b, { r: 0.9 });
  const W = 2.05, L = 2.15, headZ = -L / 2;
  // legs + base frame
  for (const x of [-W / 2 + 0.08, W / 2 - 0.08]) for (const z of [headZ + 0.08, L / 2 - 0.08]) cyl(s, 0.03, 0.025, 0.12, wood, x, 0, z);
  box(s, W, 0.26, L, fabric, 0, 0.12, 0, 0.03);
  // mattress
  box(s, 1.93, 0.26, 2.03, sheet, 0, 0.38, 0.03, 0.06);
  // duvet covering lower 70%
  box(s, 1.99, 0.07, 1.45, duvet, 0, 0.6, 0.33, 0.03);
  box(s, 1.99, 0.075, 0.22, sheet, 0, 0.6, -0.4, 0.03); // folded-back sheet
  box(s, 1.99, 0.04, 0.45, accent, 0, 0.67, 0.75, 0.02); // throw blanket at foot
  // pillows (4)
  for (const [x, z, y] of [[-0.48, -0.82, 0.64], [0.48, -0.82, 0.64], [-0.45, -0.62, 0.66], [0.45, -0.62, 0.66]]) {
    const p = box(s, 0.72, 0.14, 0.36, pillowM, x, y - 0.06, z, 0.065); p.rotation.x = -0.15;
  }
  // padded headboard with vertical panels
  box(s, W + 0.1, 1.25, 0.1, wood, 0, 0.12, headZ - 0.05);
  for (let i = 0; i < 6; i++) box(s, 0.33, 0.95, 0.07, fabric, -W / 2 + 0.2 + i * 0.335, 0.42, headZ + 0.02, 0.03);
  return s;
}

// ---------- 2. Table tennis table (2.74 x 1.525 m, 0.76 m high) ----------
function tableTennis() {
  const s = new THREE.Group();
  const L = 2.74, W = 1.525, H = 0.76;
  const top = mat(0x1d4f91, { r: 0.45 }), white = mat(0xffffff, { r: 0.5 });
  const metal = mat(0x2a2a2e, { r: 0.4, m: 0.6 }), rubber = mat(0x111111, { r: 0.9 });
  box(s, L, 0.03, W, top, 0, H - 0.03, 0);
  // white lines
  const ly = H + 0.0005;
  box(s, L, 0.001, 0.02, white, 0, ly, W / 2 - 0.01); box(s, L, 0.001, 0.02, white, 0, ly, -W / 2 + 0.01);
  box(s, 0.02, 0.001, W, white, L / 2 - 0.01, ly, 0); box(s, 0.02, 0.001, W, white, -L / 2 + 0.01, ly, 0);
  box(s, L, 0.001, 0.003, white, 0, ly, 0);
  // net
  const netTex = canvasTex(256, 64, (g, w, h) => {
    g.clearRect(0, 0, w, h); g.strokeStyle = '#111'; g.lineWidth = 2;
    for (let x = 0; x < w; x += 6) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (let y = 0; y < h; y += 6) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  });
  const net = new THREE.Mesh(new THREE.PlaneGeometry(1.83, 0.1525), new THREE.MeshStandardMaterial({ map: netTex, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide }));
  net.rotation.y = Math.PI / 2; net.position.set(0, H + 0.076, 0); s.add(net);
  box(s, 0.006, 0.015, 1.83, white, 0, H + 0.1375, 0);
  for (const z of [-0.915, 0.915]) { cyl(s, 0.008, 0.008, 0.16, metal, 0, H, z, 10); box(s, 0.04, 0.03, 0.06, metal, 0, H - 0.03, z - Math.sign(z) * 0.03); }
  // undercarriage: two leg frames per half, with wheels
  for (const sx of [-1, 1]) {
    const x = sx * 0.95;
    for (const z of [-0.6, 0.6]) {
      box(s, 0.04, H - 0.1, 0.04, metal, x, 0.07, z);
      sphere(s, 0.035, rubber, x, 0.035, z, 12);
    }
    box(s, 0.03, 0.03, 1.2, metal, x, 0.25, 0);
    box(s, 0.6, 0.04, 0.04, metal, sx * 0.65, H - 0.07, 0.55); box(s, 0.6, 0.04, 0.04, metal, sx * 0.65, H - 0.07, -0.55);
  }
  box(s, 1.9, 0.03, 0.03, metal, 0, 0.25, 0);
  // two bats + ball
  for (const [x, c, rot] of [[-0.9, 0xc62828, 0.4], [0.85, 0x222222, -2.5]]) {
    const g = new THREE.Group(); g.position.set(x, H + 0.008, 0.3); g.rotation.y = rot; s.add(g);
    const blade = cyl(g, 0.075, 0.075, 0.012, mat(c, { r: 0.8 }), 0, -0.006, 0, 32); blade.scale.z = 1.1;
    box(g, 0.03, 0.022, 0.1, woodMat(), 0, -0.011, 0.12, 0.008);
  }
  sphere(s, 0.02, mat(0xfff3e0, { r: 0.4 }), 0.3, H + 0.02, -0.25, 16);
  return s;
}
const woodMat = () => mat(0xffffff, { map: woodTex('#c08a54', '#6b4520', 11), r: 0.6 });

// ---------- 3. Snooker table (full size, 3.57 x 1.78 m playing area) ----------
function snooker() {
  const s = new THREE.Group();
  const PL = 3.569, PW = 1.778, H = 0.86, rail = 0.13;
  const wood = mat(0xffffff, { map: woodTex('#4a2614', '#1c0c04', 21), r: 0.45 });
  const cloth = mat(0xffffff, { map: noiseTex('#1b7a3a', 14, 5), r: 1 });
  const black = mat(0x0b0b0b, { r: 0.8 }), white = mat(0xffffff, { r: 0.8 });
  const brass = mat(0xc9a43c, { r: 0.35, m: 0.9 });
  const OL = PL + 2 * rail, OW = PW + 2 * rail;
  // legs (6 turned legs)
  for (const x of [-OL / 2 + 0.2, 0, OL / 2 - 0.2]) for (const z of [-OW / 2 + 0.18, OW / 2 - 0.18]) {
    cyl(s, 0.07, 0.09, 0.08, wood, x, 0, z); cyl(s, 0.085, 0.06, 0.35, wood, x, 0.08, z); cyl(s, 0.1, 0.085, 0.15, wood, x, 0.43, z);
  }
  box(s, OL - 0.08, 0.28, OW - 0.08, wood, 0, 0.54, 0);           // body
  box(s, PL, 0.04, PW, cloth, 0, H - 0.04, 0);                      // bed
  // cushions (green) and wooden rails
  const cushH = 0.04;
  box(s, PL, cushH, 0.05, cloth, 0, H, PW / 2 - 0.025); box(s, PL, cushH, 0.05, cloth, 0, H, -PW / 2 + 0.025);
  box(s, 0.05, cushH, PW, cloth, PL / 2 - 0.025, H, 0); box(s, 0.05, cushH, PW, cloth, -PL / 2 + 0.025, H, 0);
  box(s, OL, 0.09, rail, wood, 0, H - 0.05, OW / 2 - rail / 2); box(s, OL, 0.09, rail, wood, 0, H - 0.05, -OW / 2 + rail / 2);
  box(s, rail, 0.09, PW, wood, OL / 2 - rail / 2, H - 0.05, 0); box(s, rail, 0.09, PW, wood, -OL / 2 + rail / 2, H - 0.05, 0);
  // pockets
  for (const x of [-PL / 2, 0, PL / 2]) for (const z of [-PW / 2, PW / 2]) {
    cyl(s, 0.065, 0.065, 0.045, black, x, H - 0.002, z, 24); cyl(s, 0.075, 0.075, 0.042, brass, x, H - 0.004, z, 24);
    box(s, 0.12, 0.05, 0.05, black, x, H - 0.1, z + Math.sign(z) * 0.1);
  }
  // markings: baulk line + D
  const bx = -PL / 2 + 0.737, y = H + 0.0006;
  box(s, 0.004, 0.001, PW - 0.1, white, bx, y, 0);
  const d = new THREE.Mesh(new THREE.RingGeometry(0.290, 0.294, 48, 1, Math.PI / 2, Math.PI), white);
  d.rotation.x = -Math.PI / 2; d.position.set(bx, y + 0.0005, 0); s.add(d);
  // balls (52.5 mm)
  const r = 0.02625, by = H + r;
  const ball = (c, x, z) => sphere(s, r, mat(c, { r: 0.15 }), x, by, z, 20);
  ball(0xffd600, bx, 0.292); ball(0x2e7d32, bx, -0.292); ball(0x6d4c41, bx, 0);  // yellow, green, brown
  ball(0x1565c0, 0, 0); const pinkX = PL / 4; ball(0xf48fb1, pinkX, 0); ball(0x111111, PL / 2 - 0.324, 0);
  let n = 0; for (let row = 0; row < 5; row++) for (let i = 0; i <= row; i++) {
    ball(0xc62828, pinkX + 2 * r + 0.003 + row * r * 1.75, (i - row / 2) * r * 2.02); n++;
  }
  ball(0xfdfdf5, bx - 0.12, 0.1);
  // cue lying on table
  const cue = rod(s, [-1.35, H + 0.02, 0.55], [0.1, H + 0.012, 0.45], 0.008, woodMat(), 12);
  cue.geometry = new THREE.CylinderGeometry(0.0055, 0.014, cue.geometry.parameters.height, 12);
  return s;
}

// ---------- 4. Swimming pool (5 x 2.5 m pool set in a deck) ----------
function swimmingPool() {
  const s = new THREE.Group();
  const PL = 5, PW = 2.5, DL = 7, DW = 4.3, DH = 0.3;
  const deck = mat(0xffffff, { map: woodTex('#a77b52', '#5d3b1c', 33), r: 0.8 });
  deck.map.repeat.set(3, 2); deck.map.wrapS = deck.map.wrapT = THREE.RepeatWrapping;
  const stone = mat(0xe8e2d6, { r: 0.9 });
  const tile = mat(0xffffff, { map: canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#3fa9d6'; g.fillRect(0, 0, w, h); g.strokeStyle = '#d9f3ff'; g.lineWidth = 3;
    for (let i = 0; i <= w; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(w, i); g.stroke(); }
  }, [10, 5]), r: 0.4 });
  const water = mat(0x37b6e8, { opacity: 0.55, r: 0.05, m: 0.1, e: 0x0a4d6e, ei: 0.4 });
  const chrome = mat(0xdddddd, { r: 0.15, m: 1 });
  // deck around the pool (4 pieces)
  const side = (DW - PW) / 2, end = (DL - PL) / 2;
  box(s, DL, DH, side, deck, 0, 0, PW / 2 + side / 2); box(s, DL, DH, side, deck, 0, 0, -PW / 2 - side / 2);
  box(s, end, DH, PW, deck, PL / 2 + end / 2, 0, 0); box(s, end, DH, PW, deck, -PL / 2 - end / 2, 0, 0);
  // stone coping around the rim
  const c = 0.25, cy = DH;
  box(s, PL + 2 * c, 0.04, c, stone, 0, cy, PW / 2 + c / 2); box(s, PL + 2 * c, 0.04, c, stone, 0, cy, -PW / 2 - c / 2);
  box(s, c, 0.04, PW, stone, PL / 2 + c / 2, cy, 0); box(s, c, 0.04, PW, stone, -PL / 2 - c / 2, cy, 0);
  // tiled basin
  box(s, PL, 0.02, PW, tile, 0, 0, 0);
  const wallM = mat(0xffffff, { map: tile.map, r: 0.4 });
  box(s, PL, DH, 0.02, wallM, 0, 0, PW / 2 - 0.01); box(s, PL, DH, 0.02, wallM, 0, 0, -PW / 2 + 0.01);
  box(s, 0.02, DH, PW, wallM, PL / 2 - 0.01, 0, 0); box(s, 0.02, DH, PW, wallM, -PL / 2 + 0.01, 0, 0);
  // water surface
  const w = new THREE.Mesh(new THREE.PlaneGeometry(PL - 0.04, PW - 0.04), water);
  w.rotation.x = -Math.PI / 2; w.position.y = DH - 0.05; s.add(w);
  // ladder
  for (const z of [-0.22, 0.22]) {
    const x0 = PL / 2 - 0.12;
    rod(s, [x0, 0.05, z], [x0, DH + 0.35, z], 0.022, chrome);
    rod(s, [x0, DH + 0.35, z], [x0 + 0.3, DH + 0.35, z], 0.022, chrome);
    rod(s, [x0 + 0.3, DH + 0.35, z], [x0 + 0.3, DH + 0.04, z], 0.022, chrome);
  }
  for (const y of [0.1, 0.22]) box(s, 0.08, 0.02, 0.44, chrome, PL / 2 - 0.12, y, 0);
  // two sun loungers
  const cushion = mat(0xf5f5f5, { r: 0.9 }), frame = mat(0x9e9e9e, { r: 0.3, m: 0.8 });
  for (const x of [-1.9, 0.3]) {
    const g = new THREE.Group(); g.position.set(x, DH, PW / 2 + c + (side - c) / 2); s.add(g);
    box(g, 0.65, 0.05, 1.5, frame, 0, 0.25, 0.1); box(g, 0.6, 0.06, 1.45, cushion, 0, 0.3, 0.1, 0.025);
    const back = box(g, 0.6, 0.06, 0.6, cushion, 0, 0, 0, 0.025); back.rotation.x = 1.0; back.position.set(0, 0.5, -0.65);
    for (const lx of [-0.28, 0.28]) for (const lz of [-0.45, 0.75]) box(g, 0.04, 0.25, 0.04, frame, lx, 0, lz);
    g.rotation.y = -Math.PI / 2;
  }
  return s;
}

// ---------- 5. Gaming desk setup ----------
function screenTex() {
  return canvasTex(1024, 432, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#1a0b3d'); sky.addColorStop(0.6, '#b8327a'); sky.addColorStop(1, '#ff9a3c');
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffd36b'; g.beginPath(); g.arc(w / 2, h * 0.62, 90, Math.PI, 0); g.fill();
    g.fillStyle = '#2a0f45'; g.beginPath(); g.moveTo(0, h * 0.68);
    for (let x = 0; x <= w; x += 64) g.lineTo(x, h * 0.68 - (Math.sin(x * 0.013) + 1) * 55 - (x % 128 ? 20 : 0));
    g.lineTo(w, h); g.lineTo(0, h); g.fill();
    g.strokeStyle = '#ff4fd8'; g.lineWidth = 2;
    for (let i = 0; i < 12; i++) { const y = h * 0.72 + i * i * 2.2; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    for (let i = -12; i <= 12; i++) { g.beginPath(); g.moveTo(w / 2 + i * 20, h * 0.72); g.lineTo(w / 2 + i * 140, h); g.stroke(); }
    g.fillStyle = '#7CFFCB'; g.font = 'bold 34px monospace'; g.fillText('HP ████████', 24, 48); g.fillText('SCORE 024870', w - 290, 48);
  });
}
function gamingDesk() {
  const s = new THREE.Group();
  const top = mat(0xffffff, { map: canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#1a1a1c'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 8) for (let x = 0; x < w; x += 8) { g.fillStyle = (x + y) % 16 ? '#232326' : '#151517'; g.fillRect(x, y, 8, 8); }
  }, [6, 3]), r: 0.4, m: 0.2 });
  const black = mat(0x141414, { r: 0.5, m: 0.3 }), red = mat(0xd32f2f, { r: 0.4, m: 0.3 });
  const led1 = mat(0x00e5ff, { e: 0x00e5ff, ei: 2 }), led2 = mat(0xff2bd6, { e: 0xff2bd6, ei: 2 });
  const DW = 1.6, DD = 0.75, DH = 0.75;
  // desk top + Z-shaped legs + RGB strip
  box(s, DW, 0.03, DD, top, 0, DH - 0.03, 0, 0.01);
  box(s, DW - 0.02, 0.012, 0.012, led1, 0, DH - 0.045, DD / 2 - 0.02);
  for (const sx of [-1, 1]) {
    const x = sx * (DW / 2 - 0.12);
    box(s, 0.06, 0.03, 0.6, red, x, 0, 0);
    const up = box(s, 0.06, 0.78, 0.06, black, x, 0, 0); up.rotation.x = -0.35; up.position.set(x, 0.36, 0);
    box(s, 0.06, 0.04, 0.6, black, x, DH - 0.07, 0);
  }
  box(s, DW - 0.3, 0.08, 0.03, black, 0, DH - 0.13, -DD / 2 + 0.1);
  // big desk mat
  box(s, 1.2, 0.004, 0.42, mat(0x0c0c0e, { r: 0.95 }), 0, DH, 0.12);
  box(s, 1.2, 0.0045, 0.006, led2, 0, DH, 0.33);
  // ultrawide monitor on stand
  const tex = screenTex();
  const mon = new THREE.Group(); mon.position.set(0, DH, -0.2); s.add(mon);
  box(mon, 0.28, 0.012, 0.2, black, 0, 0, 0);
  box(mon, 0.05, 0.3, 0.03, black, 0, 0, -0.03);
  box(mon, 0.86, 0.38, 0.035, black, 0, 0.18, 0, 0.008);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 0.355), mat(0x000000, { map: tex, emap: tex, e: 0xffffff, ei: 1, r: 0.3 }));
  scr.position.set(0, 0.18 + 0.19, 0.0185); mon.add(scr);
  box(mon, 0.7, 0.01, 0.005, led2, 0, 0.18, -0.02);
  // RGB keyboard + mouse
  const kTex = canvasTex(512, 160, (g, w, h) => {
    g.fillStyle = '#0d0d0f'; g.fillRect(0, 0, w, h);
    for (let r = 0; r < 5; r++) for (let c = 0; c < 17; c++) {
      const hue = (c * 18 + r * 25) % 360; g.fillStyle = `hsl(${hue},100%,60%)`;
      g.fillRect(8 + c * 29.5, 8 + r * 30, 24, 24); g.fillStyle = '#18181b'; g.fillRect(11 + c * 29.5, 11 + r * 30, 18, 18);
    }
  });
  const kb = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.03, 0.14), [black, black, mat(0x000000, { map: kTex, emap: kTex, e: 0xffffff, ei: 1 }), black, black, black]);
  kb.position.set(-0.08, DH + 0.019, 0.15); s.add(kb);
  const mouse = box(s, 0.065, 0.035, 0.12, black, 0.32, DH + 0.004, 0.15, 0.03); mouse.scale.set(1, 1, 1);
  box(s, 0.01, 0.003, 0.03, led1, 0.32, DH + 0.039, 0.13);
  // headset on a stand
  cyl(s, 0.06, 0.06, 0.01, black, 0.62, DH, -0.15); cyl(s, 0.01, 0.01, 0.3, black, 0.62, DH, -0.15);
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.012, 8, 24, Math.PI), red); band.position.set(0.62, DH + 0.24, -0.15); s.add(band);
  for (const dx of [-0.09, 0.09]) { const cup = cyl(s, 0.045, 0.045, 0.04, black, 0.62 + dx, DH + 0.2, -0.15); cup.rotation.z = Math.PI / 2; cup.position.y = DH + 0.22; }
  // PC tower with glass + RGB fans, beside desk
  const pc = new THREE.Group(); pc.position.set(DW / 2 + 0.18, 0, -0.05); s.add(pc);
  box(pc, 0.22, 0.48, 0.45, black, 0, 0, 0, 0.01);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.42), mat(0x223344, { opacity: 0.35, r: 0.05, m: 0.5 }));
  glass.rotation.y = -Math.PI / 2; glass.position.set(-0.111, 0.25, 0); pc.add(glass);
  for (const [y, z] of [[0.15, 0.12], [0.33, 0.12], [0.33, -0.1]]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.008, 8, 32), (y + z) > 0.3 ? led2 : led1);
    ring.rotation.y = Math.PI / 2; ring.position.set(-0.09, y, z); pc.add(ring);
  }
  // gaming chair
  const ch = new THREE.Group(); ch.position.set(-0.45, 0, 0.8); ch.rotation.y = Math.PI + 0.5; s.add(ch);
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * Math.PI * 2, x = Math.sin(a) * 0.32, z = Math.cos(a) * 0.32;
    rod(ch, [0, 0.09, 0], [x, 0.06, z], 0.018, black); sphere(ch, 0.03, black, x, 0.03, z, 10);
  }
  cyl(ch, 0.025, 0.025, 0.35, mat(0x888888, { m: 0.9, r: 0.3 }), 0, 0.09, 0);
  box(ch, 0.52, 0.1, 0.5, black, 0, 0.44, 0, 0.04); box(ch, 0.3, 0.102, 0.48, red, 0, 0.441, 0, 0.03);
  const back = new THREE.Group(); back.position.set(0, 0.52, 0.23); back.rotation.x = 0.12; ch.add(back);
  box(back, 0.52, 0.8, 0.1, black, 0, 0, 0, 0.04); box(back, 0.26, 0.6, 0.102, red, 0, 0.08, 0, 0.03);
  box(back, 0.25, 0.12, 0.12, black, 0, 0.62, 0, 0.05);
  for (const sx of [-1, 1]) { box(ch, 0.04, 0.2, 0.04, black, sx * 0.29, 0.5, 0.02); box(ch, 0.08, 0.03, 0.26, black, sx * 0.29, 0.7, 0); }
  return s;
}

// ---------- 6. Arcade game machine ----------
function arcade() {
  const s = new THREE.Group();
  const body = mat(0x1b1036, { r: 0.6 }), black = mat(0x0c0c0c, { r: 0.6 });
  const neon = mat(0x00e5ff, { e: 0x00e5ff, ei: 2 }), neon2 = mat(0xff2bd6, { e: 0xff2bd6, ei: 2 });
  // side panels from a classic cabinet profile (u = depth from front, v = height)
  const P = [[0.12, 0], [0.8, 0], [0.8, 1.85], [0.1, 1.85], [0.1, 1.58], [0.22, 1.55], [0.12, 1.08], [0, 1.03], [0, 0.95], [0.12, 0.9]];
  const shape = new THREE.Shape(P.map(([u, v]) => new THREE.Vector2(u, v)));
  const sideGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.025, bevelEnabled: false }); sideGeo.rotateY(Math.PI / 2);
  for (const x of [-0.355, 0.33]) { const m = new THREE.Mesh(sideGeo, body); m.position.set(x, 0, 0.4); s.add(m); }
  // neon strip on side front edges
  for (const x of [-0.37, 0.37]) box(s, 0.006, 0.86, 0.012, neon2, x, 0.02, 0.28);
  const Z = (u) => 0.4 - u; // depth → world z
  // back block + front lower panel
  box(s, 0.66, 1.85, 0.56, body, 0, 0, Z(0.52));
  box(s, 0.66, 0.9, 0.02, body, 0, 0, Z(0.13));
  // coin door
  box(s, 0.26, 0.3, 0.012, mat(0x333333, { m: 0.8, r: 0.35 }), 0, 0.35, Z(0.12) + 0.006);
  for (const x of [-0.05, 0.05]) box(s, 0.025, 0.05, 0.01, mat(0xff1744, { e: 0xff1744, ei: 2 }), x, 0.52, Z(0.12) + 0.015);
  // control panel (tilted)
  const cp = new THREE.Group(); cp.position.set(0, 1.055, Z(0.06)); cp.rotation.x = Math.atan2(0.05, 0.12); s.add(cp);
  box(cp, 0.66, 0.04, 0.14, black, 0, -0.04, 0);
  cyl(cp, 0.005, 0.005, 0.06, mat(0x222222), -0.17, 0, 0, 8); sphere(cp, 0.02, mat(0xe53935, { r: 0.2 }), -0.17, 0.07, 0, 16);
  const bc = [0xffeb3b, 0x2196f3, 0x4caf50, 0xe53935, 0xffffff, 0xff9800];
  bc.forEach((c, i) => cyl(cp, 0.015, 0.015, 0.015, mat(c, { e: c, ei: 0.35, r: 0.3 }), 0.02 + (i % 3) * 0.06, 0, (i < 3 ? -0.025 : 0.025), 16));
  // screen (tilted) with bezel
  const sTex = canvasTex(512, 400, (g, w, h) => {
    g.fillStyle = '#05010f'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) { g.fillStyle = '#ffffff'; g.fillRect((i * 97) % w, (i * 53) % h, 2, 2); }
    const al = ['#39ff14', '#ff2bd6', '#00e5ff'];
    for (let r = 0; r < 3; r++) for (let c = 0; c < 7; c++) {
      g.fillStyle = al[r]; const x = 60 + c * 58, y = 70 + r * 45;
      g.fillRect(x, y, 30, 18); g.fillRect(x - 6, y + 12, 6, 10); g.fillRect(x + 30, y + 12, 6, 10); g.fillStyle = '#05010f'; g.fillRect(x + 7, y + 5, 5, 5); g.fillRect(x + 18, y + 5, 5, 5);
    }
    g.fillStyle = '#ffd600'; g.beginPath(); g.moveTo(w / 2, h - 70); g.lineTo(w / 2 - 24, h - 35); g.lineTo(w / 2 + 24, h - 35); g.fill();
    g.fillStyle = '#ffffff'; g.font = 'bold 26px monospace'; g.fillText('1UP 004200', 16, 32); g.fillText('HI 099990', w - 170, 32);
  });
  const sg = new THREE.Group(); sg.position.set(0, 1.315, Z(0.17)); sg.rotation.x = -Math.atan2(0.1, 0.47); s.add(sg);
  box(sg, 0.66, 0.5, 0.03, black, 0, -0.25, -0.02);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.42), mat(0x000000, { map: sTex, emap: sTex, e: 0xffffff, ei: 1 }));
  scr.position.z = 0.0; sg.add(scr);
  // lit marquee
  const mTex = canvasTex(512, 160, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, '#6a00ff'); gr.addColorStop(1, '#ff2bd6');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.font = 'bold 92px Arial Black, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 10; g.strokeStyle = '#1b0033'; g.strokeText('ARCADE', w / 2, h / 2 + 4);
    g.fillStyle = '#fff36b'; g.fillText('ARCADE', w / 2, h / 2 + 4);
  });
  box(s, 0.66, 0.27, 0.12, body, 0, 1.58, Z(0.16));
  const mq = new THREE.Mesh(new THREE.PlaneGeometry(0.64, 0.24), mat(0x000000, { map: mTex, emap: mTex, e: 0xffffff, ei: 1 }));
  mq.position.set(0, 1.715, Z(0.1) + 0.001); s.add(mq);
  box(s, 0.71, 0.012, 0.012, neon, 0, 1.85 - 0.006, Z(0.1));
  box(s, 0.71, 0.012, 0.012, neon, 0, 1.58, Z(0.1));
  return s;
}

const builders = { KingBed: kingBed, TableTennisTable: tableTennis, SnookerTable: snooker, SwimmingPool: swimmingPool, GamingDesk: gamingDesk, ArcadeMachine: arcade };

window.buildAll = async () => {
  const out = {};
  const exporter = new GLTFExporter();
  for (const [name, fn] of Object.entries(builders)) {
    const scene = new THREE.Scene(); const g = fn(); g.name = name; scene.add(g);
    const buf = await exporter.parseAsync(scene, { binary: true, maxTextureSize: 1024 });
    let bin = ''; const bytes = new Uint8Array(buf);
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    const bb = new THREE.Box3().setFromObject(g); const size = bb.getSize(new THREE.Vector3());
    out[name] = { b64: btoa(bin), size: [size.x, size.y, size.z].map(v => +v.toFixed(2)) };
  }
  return out;
};
window.ready = true;
