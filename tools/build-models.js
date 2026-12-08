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
function kingBed() { return bedOf(1.93); }
function bedOf(MW) {
  const s = new THREE.Group();
  const wood = mat(0xffffff, { map: woodTex('#6b4a32', '#2e1d10'), r: 0.6 });
  const fabric = mat(0xffffff, { map: noiseTex('#8a8f98', 25), r: 0.95 });
  const sheet = mat(0xf4f2ee, { r: 0.9 });
  const duvet = mat(0xffffff, { map: noiseTex('#3f5873', 20, 9), r: 0.95 });
  const pillowM = mat(0xfaf8f5, { r: 0.9 });
  const accent = mat(0xc9a26b, { r: 0.9 });
  const W = MW + 0.12, L = 2.15, headZ = -L / 2;
  // legs + base frame
  for (const x of [-W / 2 + 0.08, W / 2 - 0.08]) for (const z of [headZ + 0.08, L / 2 - 0.08]) cyl(s, 0.03, 0.025, 0.12, wood, x, 0, z);
  box(s, W, 0.26, L, fabric, 0, 0.12, 0, 0.03);
  // mattress
  box(s, MW, 0.26, 2.03, sheet, 0, 0.38, 0.03, 0.06);
  // duvet covering lower 70%
  box(s, MW + 0.06, 0.07, 1.45, duvet, 0, 0.6, 0.33, 0.03);
  box(s, MW + 0.06, 0.075, 0.22, sheet, 0, 0.6, -0.4, 0.03); // folded-back sheet
  box(s, MW + 0.06, 0.04, 0.45, accent, 0, 0.67, 0.75, 0.02); // throw blanket at foot
  // pillows (4)
  const px = MW / 4, pw = Math.min(0.72, MW / 2 - 0.08);
  for (const [x, z, y] of [[-px, -0.82, 0.64], [px, -0.82, 0.64], [-px * 0.95, -0.62, 0.66], [px * 0.95, -0.62, 0.66]]) {
    const p = box(s, pw, 0.14, 0.36, pillowM, x, y - 0.06, z, 0.065); p.rotation.x = -0.15;
  }
  // padded headboard with vertical panels
  box(s, W + 0.1, 1.25, 0.1, wood, 0, 0.12, headZ - 0.05);
  const np = Math.round(W / 0.34), pwid = (W - 0.06) / np;
  for (let i = 0; i < np; i++) box(s, pwid - 0.01, 0.95, 0.07, fabric, -W / 2 + 0.03 + pwid * (i + 0.5), 0.42, headZ + 0.02, 0.03);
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

export const builders = { KingBed: kingBed, TableTennisTable: tableTennis, SnookerTable: snooker, SwimmingPool: swimmingPool, GamingDesk: gamingDesk, ArcadeMachine: arcade };

window.buildAll = async (only) => {
  const out = {};
  const exporter = new GLTFExporter();
  for (const [name, fn] of Object.entries(builders)) {
    if (only && !only.includes(name)) continue;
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

// =====================================================================
// ===== Category objects (meters, front = +Z, standing on y = 0) =====
// =====================================================================
const G = () => new THREE.Group();
const W256 = (base, dark, seed = 1) => canvasTex(256, 256, (g, w, h) => {
  const R = rand(seed); g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 45; i++) { g.strokeStyle = dark; g.globalAlpha = 0.08 + R() * 0.15; g.lineWidth = 1 + R() * 2; const y = R() * h; g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= w; x += 32) g.lineTo(x, y + Math.sin(x / 40 + i) * 3); g.stroke(); }
  g.globalAlpha = 1;
});
const _memo = {}; const memo = (k, f) => _memo[k] || (_memo[k] = f());
const woodM = (base = '#b07a48', dark = '#5a3818', seed = 2) => memo('w' + base + dark + seed, () => mat(0xffffff, { map: W256(base, dark, seed), r: 0.6 }));
const fabricM = (c, seed = 4) => memo('f' + c + seed, () => mat(0xffffff, { map: canvasTex(128, 128, (g, w, h) => { const R = rand(seed); g.fillStyle = c; g.fillRect(0, 0, w, h); for (let i = 0; i < 1500; i++) { g.fillStyle = R() > .5 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.09)'; g.fillRect(R() * w, R() * h, 2, 2); } }), r: 0.95 }));
const metalM = (c = 0x9ea3a8, r = 0.35) => mat(c, { r, m: 0.85 });
const blackM = () => mat(0x161616, { r: 0.5, m: 0.2 });
const glowM = (c, i = 1.5) => mat(c, { e: c, ei: i });
function legs4(p, w, d, h, r, m, inset = 0.05, y = 0) {
  for (const x of [-w / 2 + inset, w / 2 - inset]) for (const z of [-d / 2 + inset, d / 2 - inset]) cyl(p, r, r * 0.8, h, m, x, y, z, 12);
}
function simpleChair(p, x, z, rotY, seat, frame, h = 0.45) {
  const c = G(); c.position.set(x, 0, z); c.rotation.y = rotY; p.add(c);
  legs4(c, 0.42, 0.42, h, 0.018, frame, 0.03);
  box(c, 0.45, 0.05, 0.45, seat, 0, h, 0, 0.015);
  box(c, 0.43, 0.45, 0.04, seat, 0, h + 0.05, -0.2, 0.015);
  return c;
}
function starBase(p, m, r = 0.3) {
  for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2, x = Math.sin(a) * r, z = Math.cos(a) * r; rod(p, [0, 0.09, 0], [x, 0.06, z], 0.016, m); sphere(p, 0.028, m, x, 0.028, z, 10); }
}
function officeChairAt(p, x, z, rotY, color = 0x2b2f36) {
  const c = G(); c.position.set(x, 0, z); c.rotation.y = rotY; p.add(c);
  const bk = blackM(), up = fabricM('#' + new THREE.Color(color).getHexString(), 3);
  starBase(c, bk, 0.3); cyl(c, 0.022, 0.022, 0.34, metalM(), 0, 0.09, 0);
  box(c, 0.5, 0.08, 0.48, up, 0, 0.43, 0, 0.03);
  const b = G(); b.position.set(0, 0.55, -0.24); b.rotation.x = -0.1; c.add(b);
  box(b, 0.46, 0.55, 0.05, up, 0, 0, 0, 0.03); rod(c, [0, 0.45, -0.22], [0, 0.62, -0.26], 0.02, bk);
  for (const sx of [-1, 1]) { box(c, 0.03, 0.18, 0.03, bk, sx * 0.26, 0.47, 0); box(c, 0.06, 0.025, 0.24, bk, sx * 0.26, 0.65, 0); }
  return c;
}
function plantAt(p, x, y, z, hgt = 1, seed = 3, leafC = 0x3f8f3a) {
  const R = rand(seed), leaf = mat(leafC, { r: 0.7 }), leaf2 = mat(0x2f7030, { r: 0.7 }), stem = mat(0x5b4a2e);
  rod(p, [x, y, z], [x, y + hgt * 0.75, z], 0.012, stem, 6);
  for (let i = 0; i < 16; i++) {
    const a = R() * Math.PI * 2, t = 0.2 + R() * 0.8, r = 0.08 + R() * hgt * 0.18;
    const l = sphere(p, 0.1 * hgt + 0.04, i % 2 ? leaf : leaf2, x + Math.cos(a) * r, y + hgt * (0.3 + t * 0.65), z + Math.sin(a) * r, 10);
    l.scale.set(0.55, 0.22, 1); l.rotation.set(R() - 0.5, -a, 0.6);
  }
}

// ---------- Furniture ----------
function sofa() {
  const s = G(), f = fabricM('#6f7f95', 11), wood = woodM('#4a3020', '#2a160a', 3), pil = fabricM('#d9b16a', 5);
  legs4(s, 2.0, 0.8, 0.1, 0.025, wood, 0.08);
  box(s, 2.1, 0.32, 0.9, f, 0, 0.1, 0, 0.04);
  box(s, 2.1, 0.5, 0.2, f, 0, 0.36, -0.35, 0.06);
  for (const sx of [-1, 1]) box(s, 0.18, 0.3, 0.9, f, sx * 0.96, 0.4, 0, 0.07);
  for (let i = -1; i <= 1; i++) {
    box(s, 0.58, 0.14, 0.62, f, i * 0.585, 0.42, 0.08, 0.05);
    const b = box(s, 0.56, 0.42, 0.16, f, i * 0.585, 0.5, -0.2, 0.06); b.rotation.x = -0.18;
  }
  for (const sx of [-1, 1]) { const q = box(s, 0.38, 0.38, 0.12, pil, sx * 0.68, 0.56, -0.05, 0.05); q.rotation.set(-0.3, sx * 0.25, sx * 0.1); }
  return s;
}
function coffeeTable() {
  const s = G(), wood = woodM('#8b5a32', '#4a2a10', 5), bk = blackM();
  box(s, 1.1, 0.04, 0.6, wood, 0, 0.41, 0, 0.01);
  box(s, 1.0, 0.02, 0.5, wood, 0, 0.12, 0);
  legs4(s, 1.04, 0.54, 0.41, 0.018, bk, 0.03);
  const cols = [0xc0392b, 0x2c3e50, 0xe0c38c];
  cols.forEach((c, i) => box(s, 0.24, 0.03, 0.17, mat(c, { r: 0.8 }), -0.25, 0.45 + i * 0.03, 0.05, 0.004).rotation.y = i * 0.15);
  cyl(s, 0.05, 0.04, 0.2, mat(0xeeeeee, { r: 0.2 }), 0.3, 0.45, -0.05); plantAt(s, 0.3, 0.6, -0.05, 0.25, 7);
  return s;
}
function diningTable() {
  const s = G(), wood = woodM('#9c6b3e', '#4f2f12', 7), seat = fabricM('#c9c2b5', 6), frame = woodM('#5e3c20', '#2a160a', 8);
  box(s, 1.8, 0.05, 0.9, wood, 0, 0.7, 0, 0.012);
  legs4(s, 1.7, 0.8, 0.7, 0.035, frame, 0.06);
  for (const x of [-0.45, 0.45]) { simpleChair(s, x, -0.62, 0, seat, frame); simpleChair(s, x, 0.62, Math.PI, seat, frame); }
  simpleChair(s, -1.12, 0, Math.PI / 2, seat, frame); simpleChair(s, 1.12, 0, -Math.PI / 2, seat, frame);
  for (const x of [-0.45, 0.45]) for (const z of [-0.28, 0.28]) cyl(s, 0.12, 0.12, 0.012, mat(0xffffff, { r: 0.3 }), x, 0.75, z, 24);
  cyl(s, 0.06, 0.08, 0.18, mat(0x8fb3c9, { r: 0.2 }), 0, 0.75, 0); plantAt(s, 0, 0.92, 0, 0.3, 4, 0xd0566e);
  return s;
}
function bookshelf() {
  const s = G(), wood = woodM('#c49a6c', '#7a5530', 9), R = rand(21);
  const W = 0.9, H = 1.9, D = 0.32;
  for (const sx of [-1, 1]) box(s, 0.025, H, D, wood, sx * (W / 2 - 0.0125), 0, 0);
  box(s, W, 0.02, D, wood, 0, H - 0.02, 0); box(s, W, 0.08, D, wood, 0, 0, 0);
  box(s, W, H, 0.01, wood, 0, 0, -D / 2 + 0.005);
  const shelves = [0.08, 0.44, 0.8, 1.16, 1.52];
  const bookC = [0xa93226, 0x1f618d, 0x196f3d, 0xd4ac0d, 0x6c3483, 0x2e4053, 0xca6f1e, 0xf0e6d2];
  for (const y of shelves) {
    if (y > 0.1) box(s, W - 0.05, 0.02, D - 0.01, wood, 0, y - 0.02, 0);
    let x = -W / 2 + 0.04;
    while (x < W / 2 - 0.12) {
      if (R() < 0.12) { x += 0.08; continue; }
      const bw = 0.025 + R() * 0.03, bh = 0.2 + R() * 0.1;
      box(s, bw, bh, 0.2 + R() * 0.05, mat(bookC[Math.floor(R() * bookC.length)], { r: 0.8 }), x + bw / 2, y, 0.02); x += bw + 0.003;
    }
  }
  return s;
}
function cabinet() {
  const s = G(), wood = woodM('#6b4a2e', '#3a2412', 12), front = woodM('#7d5836', '#3a2412', 13), brass = mat(0xc9a43c, { r: 0.3, m: 0.9 });
  legs4(s, 1.5, 0.4, 0.12, 0.02, mat(0x222222), 0.06);
  box(s, 1.6, 0.68, 0.45, wood, 0, 0.12, 0, 0.01);
  for (let i = 0; i < 4; i++) {
    const x = -0.6 + i * 0.4;
    box(s, 0.385, 0.62, 0.012, front, x, 0.15, 0.226);
    box(s, 0.012, 0.12, 0.02, brass, x + (i % 2 ? -0.16 : 0.16), 0.42, 0.24);
  }
  cyl(s, 0.07, 0.05, 0.3, mat(0x1d4f6e, { r: 0.2 }), -0.5, 0.8, 0); box(s, 0.5, 0.35, 0.03, mat(0x222222), 0.35, 0.8, -0.12).rotation.x = -0.1;
  return s;
}
function wardrobe() {
  const s = G(), body = mat(0xf2efe9, { r: 0.6 }), door = woodM('#d8c3a5', '#9c8564', 14), steel = metalM();
  box(s, 1.2, 0.08, 0.58, mat(0x333333), 0, 0, 0);
  box(s, 1.2, 2.0, 0.6, body, 0, 0.08, 0, 0.01);
  box(s, 1.24, 0.04, 0.62, body, 0, 2.08, 0);
  for (const sx of [-1, 1]) {
    box(s, 0.59, 1.94, 0.015, door, sx * 0.3, 0.11, 0.305);
    box(s, 0.018, 0.4, 0.03, steel, sx * 0.04, 0.9, 0.325, 0.006);
  }
  return s;
}

// ---------- Classroom & office ----------
function studentDesk() {
  const s = G(), top = woodM('#d6b88a', '#9c7a4c', 15), frame = mat(0x2f4f6f, { r: 0.4, m: 0.6 }), seat = mat(0x2f6fb0, { r: 0.5 });
  box(s, 0.7, 0.025, 0.5, top, 0, 0.72, -0.2, 0.006);
  box(s, 0.62, 0.12, 0.4, mat(0x3a3a3a, { r: 0.5, m: 0.4 }), 0, 0.58, -0.22);
  for (const x of [-0.32, 0.32]) { box(s, 0.03, 0.58, 0.03, frame, x, 0, -0.42); box(s, 0.03, 0.58, 0.03, frame, x, 0, 0.02); box(s, 0.03, 0.03, 0.47, frame, x, 0.03, -0.2); }
  simpleChair(s, 0, 0.32, Math.PI, seat, frame, 0.44);
  box(s, 0.21, 0.02, 0.29, mat(0xfafafa), -0.1, 0.745, -0.2).rotation.y = 0.2;
  rod(s, [0.12, 0.75, -0.15], [0.26, 0.75, -0.2], 0.004, mat(0xf1c40f));
  return s;
}
function officeChair() { const s = G(); officeChairAt(s, 0, 0, 0); return s; }
function conferenceTable() {
  const s = G(), top = woodM('#5a3a24', '#2a160a', 16);
  box(s, 3.6, 0.05, 1.3, top, 0, 0.72, 0, 0.02);
  for (const x of [-1.1, 1.1]) box(s, 0.5, 0.72, 0.5, mat(0x2a2a2a, { r: 0.4, m: 0.5 }), x, 0, 0, 0.02);
  for (let i = 0; i < 4; i++) { const x = -1.2 + i * 0.8; officeChairAt(s, x, -0.95, 0); officeChairAt(s, x, 0.95, Math.PI); }
  for (const [x, z, r] of [[-0.8, 0.35, Math.PI], [0.4, -0.35, 0]]) {
    const l = G(); l.position.set(x, 0.77, z); l.rotation.y = r; s.add(l);
    box(l, 0.32, 0.015, 0.22, metalM(0xb0b4b8), 0, 0, 0);
    const sc = box(l, 0.32, 0.21, 0.008, mat(0x111111, { r: 0.3 }), 0, 0, 0); sc.position.set(0, 0.1, -0.12); sc.rotation.x = -0.25;
  }
  box(s, 0.3, 0.02, 0.12, metalM(0x333333), 0, 0.77, 0);
  return s;
}
function lectern() {
  const s = G(), wood = woodM('#7b4f2c', '#3f240f', 17), bk = blackM();
  box(s, 0.6, 0.06, 0.5, wood, 0, 0, 0, 0.01);
  box(s, 0.5, 1.0, 0.4, wood, 0, 0.06, 0, 0.01);
  const t = box(s, 0.62, 0.04, 0.48, wood, 0, 0, 0, 0.01); t.position.set(0, 1.12, -0.02); t.rotation.x = 0.25;
  box(s, 0.56, 0.03, 0.02, wood, 0, 1.06, 0.22);
  box(s, 0.3, 0.12, 0.015, mat(0xd4af37, { r: 0.3, m: 0.9 }), 0, 0.7, 0.2);
  rod(s, [0.2, 1.15, -0.1], [0.22, 1.35, 0.05], 0.006, bk); sphere(s, 0.022, bk, 0.22, 1.37, 0.07, 12);
  return s;
}
function whiteboardWall() {
  const s = G(), al = metalM(0xc0c4c8, 0.3), board = mat(0xfdfdfd, { r: 0.15 });
  box(s, 1.8, 1.2, 0.025, al, 0, 0.9, 0);
  box(s, 1.76, 1.16, 0.01, board, 0, 0.92, 0.012);
  box(s, 1.2, 0.03, 0.08, al, 0, 0.87, 0.04);
  [0x111111, 0x1565c0, 0xc62828].forEach((c, i) => rod(s, [-0.2 + i * 0.15, 0.91, 0.05], [-0.08 + i * 0.15, 0.91, 0.05], 0.008, mat(c)));
  const tx = canvasTex(512, 340, (g, w, h) => { g.fillStyle = '#fdfdfd'; g.fillRect(0, 0, w, h); g.strokeStyle = '#1565c0'; g.lineWidth = 4; g.font = '36px Comic Sans MS, cursive'; g.fillStyle = '#1565c0'; g.fillText('Project plan', 30, 60); g.strokeRect(30, 100, 140, 70); g.strokeRect(260, 100, 140, 70); g.beginPath(); g.moveTo(170, 135); g.lineTo(260, 135); g.stroke(); g.fillStyle = '#c62828'; g.fillText('✓ Ideas  ✓ Design', 30, 250); });
  const p = new THREE.Mesh(new THREE.PlaneGeometry(1.74, 1.14), mat(0xffffff, { map: tx, r: 0.2 })); p.position.set(0, 1.5, 0.018); s.add(p);
  return s;
}
function filingCabinet() {
  const s = G(), body = metalM(0x8c939b, 0.45), drawer = metalM(0x9aa1a8, 0.4), h = metalM(0x333333, 0.3);
  box(s, 0.47, 1.32, 0.62, body, 0, 0, 0, 0.005);
  for (let i = 0; i < 4; i++) {
    const y = 0.04 + i * 0.32;
    box(s, 0.43, 0.3, 0.012, drawer, 0, y, 0.31);
    box(s, 0.16, 0.025, 0.03, h, 0, y + 0.2, 0.33);
    box(s, 0.08, 0.04, 0.005, mat(0xf5f5f5), 0, y + 0.24, 0.318);
  }
  return s;
}

// ---------- Games & recreation ----------
function poolTable() {
  const s = G(), PL = 2.24, PW = 1.12, H = 0.8, rail = 0.15;
  const wood = woodM('#3e2414', '#1c0c04', 19), cloth = mat(0xffffff, { map: noiseTex('#1f5fa8', 12, 3), r: 1 }), bk = mat(0x0b0b0b);
  const OL = PL + 2 * rail, OW = PW + 2 * rail;
  for (const x of [-OL / 2 + 0.2, OL / 2 - 0.2]) for (const z of [-OW / 2 + 0.18, OW / 2 - 0.18]) box(s, 0.16, 0.55, 0.16, wood, x, 0, z, 0.02);
  box(s, OL - 0.08, 0.22, OW - 0.08, wood, 0, 0.53, 0);
  box(s, PL, 0.04, PW, cloth, 0, H - 0.04, 0);
  box(s, PL, 0.04, 0.05, cloth, 0, H, PW / 2 - 0.025); box(s, PL, 0.04, 0.05, cloth, 0, H, -PW / 2 + 0.025);
  box(s, 0.05, 0.04, PW, cloth, PL / 2 - 0.025, H, 0); box(s, 0.05, 0.04, PW, cloth, -PL / 2 + 0.025, H, 0);
  box(s, OL, 0.08, rail, wood, 0, H - 0.04, OW / 2 - rail / 2); box(s, OL, 0.08, rail, wood, 0, H - 0.04, -OW / 2 + rail / 2);
  box(s, rail, 0.08, PW, wood, OL / 2 - rail / 2, H - 0.04, 0); box(s, rail, 0.08, PW, wood, -OL / 2 + rail / 2, H - 0.04, 0);
  for (const x of [-PL / 2, 0, PL / 2]) for (const z of [-PW / 2, PW / 2]) cyl(s, 0.06, 0.06, 0.045, bk, x, H - 0.002, z, 20);
  const r = 0.0286, cols = [0xf1c40f, 0x1f4fa8, 0xc0392b, 0x6c3483, 0xe67e22, 0x1e8449, 0x7b241c, 0x111111];
  let k = 0; const fx = PL / 4;
  for (let row = 0; row < 5; row++) for (let i = 0; i <= row; i++) {
    const c = cols[k % 8]; k++;
    const b = sphere(s, r, mat(k > 8 ? 0xffffff : c, { r: 0.15 }), fx + row * r * 1.75, H + r, (i - row / 2) * r * 2.02, 16);
    if (k > 8) { const band = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.003, r * 1.003, r * 0.9, 16), mat(c, { r: 0.15 })); band.position.copy(b.position); band.rotation.z = Math.PI / 2; s.add(band); }
  }
  sphere(s, r, mat(0xfdfdf5, { r: 0.15 }), -PL / 4, H + r, 0, 16);
  rod(s, [-1.0, H + 0.02, 0.35], [0.2, H + 0.012, 0.3], 0.009, woodM('#c08a54', '#6b4520', 11), 10);
  return s;
}
function foosball() {
  const s = G(), wood = woodM('#2b2b2b', '#111', 22), field = mat(0xffffff, { map: canvasTex(256, 160, (g, w, h) => { g.fillStyle = '#2e8b3e'; g.fillRect(0, 0, w, h); g.strokeStyle = '#fff'; g.lineWidth = 3; g.strokeRect(4, 4, w - 8, h - 8); g.beginPath(); g.moveTo(w / 2, 4); g.lineTo(w / 2, h - 4); g.stroke(); g.beginPath(); g.arc(w / 2, h / 2, 22, 0, 7); g.stroke(); }), r: 0.9 });
  const L = 1.4, Wd = 0.75, H = 0.92;
  for (const x of [-0.6, 0.6]) for (const z of [-0.3, 0.3]) box(s, 0.07, 0.65, 0.07, wood, x, 0, z);
  box(s, L, 0.04, Wd - 0.1, field, 0, H - 0.18, 0);
  box(s, L, 0.2, 0.05, wood, 0, H - 0.2, Wd / 2 - 0.025); box(s, L, 0.2, 0.05, wood, 0, H - 0.2, -Wd / 2 + 0.025);
  box(s, 0.05, 0.2, Wd, wood, L / 2 - 0.025, H - 0.2, 0); box(s, 0.05, 0.2, Wd, wood, -L / 2 + 0.025, H - 0.2, 0);
  box(s, L, 0.1, Wd, wood, 0, H - 0.3, 0);
  const steel = metalM(0xd0d0d0, 0.2), red = mat(0xc0392b, { r: 0.5 }), blue = mat(0x1f4fa8, { r: 0.5 });
  const rods = [[-0.58, 1, 1], [-0.42, 2, 2], [-0.25, 3, 1], [-0.08, 5, 2], [0.08, 5, 1], [0.25, 3, 2], [0.42, 2, 1], [0.58, 1, 2]];
  for (const [x, n, team] of rods) {
    rod(s, [x, H - 0.1, -Wd / 2 - 0.25], [x, H - 0.1, Wd / 2 + 0.25], 0.008, steel, 8);
    cyl(s, 0.018, 0.018, 0.11, blackM(), x, H - 0.1, (team === 1 ? -1 : 1) * (Wd / 2 + 0.25)).rotation.x = Math.PI / 2;
    for (let i = 0; i < n; i++) { const z = (i - (n - 1) / 2) * (0.55 / Math.max(n, 2)); box(s, 0.03, 0.12, 0.025, team === 1 ? red : blue, x, H - 0.17, z); sphere(s, 0.016, team === 1 ? red : blue, x, H - 0.035, z, 8); }
  }
  sphere(s, 0.017, mat(0xffffff), 0.02, H - 0.123, 0.05, 12);
  return s;
}
function airHockey() {
  const s = G(), L = 2.1, Wd = 1.1, H = 0.8;
  const top = mat(0xffffff, { map: canvasTex(512, 268, (g, w, h) => { g.fillStyle = '#f4f7fb'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(0,0,0,.08)'; for (let x = 8; x < w; x += 12) for (let y = 8; y < h; y += 12) g.fillRect(x, y, 2, 2); g.strokeStyle = '#d32f2f'; g.lineWidth = 5; g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke(); g.beginPath(); g.arc(w / 2, h / 2, 40, 0, 7); g.stroke(); g.strokeStyle = '#1565c0'; g.beginPath(); g.arc(0, h / 2, 60, -1.6, 1.6); g.stroke(); g.beginPath(); g.arc(w, h / 2, 60, 1.6, 4.7); g.stroke(); }), r: 0.15 });
  const body = mat(0x1a237e, { r: 0.4 }), rail = mat(0xeeeeee, { r: 0.3, m: 0.3 });
  box(s, L - 0.1, 0.6, Wd - 0.1, body, 0, 0, 0, 0.02);
  box(s, L - 0.12, 0.012, 0.012, glowM(0x00e5ff, 2), 0, 0.56, Wd / 2 - 0.045);
  box(s, L, 0.16, Wd, body, 0, 0.6, 0, 0.02);
  const t = new THREE.Mesh(new THREE.PlaneGeometry(L - 0.12, Wd - 0.12), top); t.rotation.x = -Math.PI / 2; t.position.y = H - 0.039; s.add(t);
  box(s, L, 0.05, 0.06, rail, 0, H - 0.04, Wd / 2 - 0.03); box(s, L, 0.05, 0.06, rail, 0, H - 0.04, -Wd / 2 + 0.03);
  for (const sx of [-1, 1]) { box(s, 0.06, 0.05, 0.3, rail, sx * (L / 2 - 0.03), H - 0.04, -0.37); box(s, 0.06, 0.05, 0.3, rail, sx * (L / 2 - 0.03), H - 0.04, 0.37); }
  for (const [x, c] of [[-0.7, 0xd32f2f], [0.7, 0x1565c0]]) { cyl(s, 0.05, 0.05, 0.02, mat(c, { r: 0.3 }), x, H - 0.04, 0, 24); cyl(s, 0.02, 0.025, 0.05, mat(c, { r: 0.3 }), x, H - 0.02, 0, 16); }
  cyl(s, 0.03, 0.03, 0.005, mat(0x111111), 0.15, H - 0.04, 0.1, 20);
  return s;
}

// ---------- Bedroom ----------
function queenBed() { return bedOf(1.52); }
function bunkBed() {
  const s = G(), wood = woodM('#e2c49a', '#a7835a', 23), sheet = mat(0xf7f5f0, { r: 0.9 }), b1 = fabricM('#4f7cac', 2), b2 = fabricM('#e07a5f', 9);
  const W = 1.0, L = 2.05;
  for (const x of [-W / 2, W / 2]) for (const z of [-L / 2, L / 2]) box(s, 0.07, 1.75, 0.07, wood, x, 0, z);
  for (const y of [0.25, 1.25]) {
    for (const z of [-L / 2, L / 2]) box(s, W + 0.07, 0.12, 0.04, wood, 0, y, z);
    for (const x of [-W / 2, W / 2]) box(s, 0.04, 0.12, L, wood, x, y, 0);
    box(s, W - 0.04, 0.16, L - 0.06, sheet, 0, y + 0.1, 0, 0.04);
    box(s, W - 0.02, 0.05, L * 0.6, y > 1 ? b2 : b1, 0, y + 0.26, 0.35, 0.02);
    box(s, 0.55, 0.1, 0.3, sheet, 0, y + 0.26, -L / 2 + 0.25, 0.04);
  }
  box(s, 0.04, 0.12, L * 0.65, wood, W / 2, 1.55, -L * 0.17); box(s, 0.04, 0.12, L, wood, -W / 2, 1.55, 0);
  for (const sz of [0.55, 0.95]) box(s, 0.04, 1.75, 0.04, wood, W / 2 + 0.05, 0, sz);
  for (let i = 1; i <= 5; i++) box(s, 0.04, 0.03, 0.4, wood, W / 2 + 0.05, i * 0.3, 0.75);
  return s;
}
function bedsideTable() {
  const s = G(), wood = woodM('#8a5a36', '#4a2a10', 24), brass = mat(0xc9a43c, { r: 0.3, m: 0.9 });
  legs4(s, 0.46, 0.36, 0.12, 0.015, wood, 0.03);
  box(s, 0.5, 0.42, 0.4, wood, 0, 0.12, 0, 0.01);
  box(s, 0.46, 0.17, 0.012, woodM('#9a6a44', '#4a2a10', 25), 0, 0.34, 0.2); sphere(s, 0.015, brass, 0, 0.425, 0.215, 10);
  cyl(s, 0.07, 0.08, 0.03, mat(0xe8e2d0, { r: 0.3 }), -0.08, 0.54, -0.05); cyl(s, 0.012, 0.012, 0.25, brass, -0.08, 0.57, -0.05);
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 0.17, 24, 1, true), mat(0xf3ead5, { e: 0xffe0a0, ei: 0.5, side: THREE.DoubleSide }));
  shade.position.set(-0.08, 0.86, -0.05); s.add(shade);
  box(s, 0.15, 0.03, 0.1, mat(0x2c3e50), 0.12, 0.54, 0.05);
  return s;
}
function dresser() {
  const s = G(), wood = woodM('#f0ebe3', '#c9bfae', 26), knob = mat(0xc9a43c, { r: 0.3, m: 0.9 });
  legs4(s, 1.32, 0.42, 0.1, 0.02, mat(0x8a6a4a), 0.04);
  box(s, 1.4, 0.75, 0.5, wood, 0, 0.1, 0, 0.01);
  for (let c = 0; c < 2; c++) for (let r = 0; r < 3; r++) {
    const x = -0.35 + c * 0.7, y = 0.13 + r * 0.24;
    box(s, 0.67, 0.22, 0.012, wood, x, y, 0.252);
    for (const dx of [-0.17, 0.17]) sphere(s, 0.016, knob, x + dx, y + 0.11, 0.27, 10);
  }
  const f = G(); f.position.set(0, 0.85, -0.18); s.add(f);
  box(f, 0.9, 0.8, 0.03, woodM('#8a6a4a', '#4a2a10', 27), 0, 0, 0);
  box(f, 0.82, 0.72, 0.005, metalM(0xdfe6ea, 0.02), 0, 0.04, 0.017);
  return s;
}

// ---------- Fitness ----------
function treadmill() {
  const s = G(), bk = blackM(), gray = mat(0x5a5f66, { r: 0.4, m: 0.4 });
  box(s, 0.8, 0.18, 1.8, gray, 0, 0, 0, 0.03);
  box(s, 0.52, 0.02, 1.5, mat(0x111111, { r: 0.95 }), 0, 0.18, 0.12);
  box(s, 0.8, 0.28, 0.35, gray, 0, 0.0, -0.78, 0.05);
  for (const sx of [-1, 1]) rod(s, [sx * 0.33, 0.2, -0.7], [sx * 0.3, 1.25, -0.82], 0.03, bk);
  for (const sx of [-1, 1]) rod(s, [sx * 0.33, 1.0, -0.75], [sx * 0.33, 1.0, -0.25], 0.02, bk);
  const con = G(); con.position.set(0, 1.28, -0.85); con.rotation.x = 0.5; s.add(con);
  box(con, 0.72, 0.3, 0.08, bk, 0, -0.15, 0, 0.03);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.17), glowM(0x00bcd4, 0.8)); scr.position.set(0, 0, 0.041); con.add(scr);
  return s;
}
function exerciseBike() {
  const s = G(), frame = mat(0xd32f2f, { r: 0.4, m: 0.5 }), bk = blackM(), steel = metalM();
  box(s, 0.55, 0.05, 0.08, bk, 0, 0, -0.45); box(s, 0.55, 0.05, 0.08, bk, 0, 0, 0.45);
  rod(s, [0, 0.05, 0.45], [0, 0.78, 0.22], 0.035, frame);          // seat tube
  rod(s, [0, 0.05, -0.45], [0, 0.98, -0.36], 0.04, frame);         // front post
  rod(s, [0, 0.4, 0.34], [0, 0.6, -0.4], 0.035, frame);            // main beam
  const fw = cyl(s, 0.24, 0.24, 0.05, steel, 0, 0, 0, 32); fw.rotation.z = Math.PI / 2; fw.position.set(0, 0.34, -0.3);
  const fc = cyl(s, 0.2, 0.2, 0.06, frame, 0, 0, 0, 32); fc.rotation.z = Math.PI / 2; fc.position.set(0, 0.34, -0.3);
  rod(s, [0, 0.78, 0.22], [0, 0.9, 0.25], 0.022, steel); box(s, 0.24, 0.07, 0.28, bk, 0, 0.9, 0.27, 0.03);
  rod(s, [0, 0.98, -0.36], [0, 1.02, -0.2], 0.02, bk); rod(s, [-0.22, 1.02, -0.2], [0.22, 1.02, -0.2], 0.018, bk);
  const crank = cyl(s, 0.06, 0.06, 0.1, steel, 0, 0, 0, 16); crank.rotation.z = Math.PI / 2; crank.position.set(0, 0.42, 0.05);
  for (const sx of [-1, 1]) { rod(s, [sx * 0.06, 0.42, 0.05], [sx * 0.1, 0.3 + (sx > 0 ? 0 : 0.24), 0.05 + sx * 0.05], 0.012, steel); box(s, 0.1, 0.02, 0.06, bk, sx * 0.14, 0.29 + (sx > 0 ? 0 : 0.24), 0.05 + sx * 0.05); }
  return s;
}
function weightBench() {
  const s = G(), bk = blackM(), pad = mat(0x1a1a1a, { r: 0.7 }), red = mat(0xc62828, { r: 0.5 }), steel = metalM(0xc8c8c8, 0.25);
  box(s, 0.3, 0.1, 1.2, pad, 0, 0.42, 0.15, 0.03);
  for (const z of [-0.35, 0.65]) { box(s, 0.05, 0.42, 0.05, bk, 0, 0, z); box(s, 0.45, 0.04, 0.05, bk, 0, 0, z); }
  for (const sx of [-1, 1]) { box(s, 0.05, 1.2, 0.05, red, sx * 0.55, 0, -0.45); box(s, 0.05, 0.05, 0.5, red, sx * 0.55, 0, -0.45); box(s, 0.1, 0.05, 0.05, red, sx * 0.53, 1.0, -0.42); }
  rod(s, [-1.0, 1.1, -0.42], [1.0, 1.1, -0.42], 0.014, steel, 10);
  for (const sx of [-1, 1]) for (const [dx, r] of [[0.75, 0.22], [0.82, 0.17]]) { const p = cyl(s, r, r, 0.04, bk, 0, 0, 0, 28); p.rotation.z = Math.PI / 2; p.position.set(sx * dx, 1.1, -0.42); }
  return s;
}
function dumbbellRack() {
  const s = G(), frame = blackM(), steel = metalM(0xc8c8c8, 0.25), head = mat(0x222222, { r: 0.6 });
  for (const x of [-0.6, 0.6]) { box(s, 0.05, 0.8, 0.05, frame, x, 0, -0.15); box(s, 0.05, 0.55, 0.05, frame, x, 0, 0.18); box(s, 0.05, 0.05, 0.45, frame, x, 0, 0); }
  const sh = [[0.78, -0.1], [0.52, 0.12]];
  for (const [y, z] of sh) { const t = box(s, 1.25, 0.04, 0.22, frame, 0, y - 0.06, z); t.rotation.x = 0.3; }
  for (const [y, z] of sh) for (let i = 0; i < 5; i++) {
    const x = -0.48 + i * 0.24, r = 0.04 + i * 0.008;
    rod(s, [x - 0.07, y + r, z], [x + 0.07, y + r, z], 0.014, steel, 8);
    for (const dx of [-0.085, 0.085]) { const h = cyl(s, r, r, 0.05, head, 0, 0, 0, 6); h.rotation.z = Math.PI / 2; h.position.set(x + dx * (1 + i * 0.12), y + r, z); }
  }
  return s;
}
function yogaMat() {
  const s = G(), m = mat(0x8e5bb5, { r: 0.85 });
  box(s, 0.61, 0.006, 1.83, m, 0, 0, 0, 0.002);
  for (const x of [-0.12, 0.12]) box(s, 0.23, 0.08, 0.15, mat(0x4db6ac, { r: 0.8 }), x, 0.006, -0.75, 0.015);
  const roll = cyl(s, 0.06, 0.06, 0.61, mat(0x26a69a, { r: 0.85 }), 0, 0, 0, 24); roll.rotation.z = Math.PI / 2; roll.position.set(0, 0.066, 1.05);
  return s;
}

// ---------- Kitchen & appliances ----------
function refrigerator() {
  const s = G(), ss = metalM(0xc6cacd, 0.28), dark = metalM(0x3a3d40, 0.4);
  box(s, 0.91, 1.78, 0.72, ss, 0, 0.02, 0, 0.02); box(s, 0.89, 0.04, 0.7, dark, 0, 0, 0);
  box(s, 0.452, 1.08, 0.04, ss, -0.229, 0.7, 0.37, 0.01); box(s, 0.452, 1.08, 0.04, ss, 0.229, 0.7, 0.37, 0.01);
  box(s, 0.905, 0.6, 0.04, ss, 0, 0.07, 0.37, 0.01);
  for (const sx of [-1, 1]) rod(s, [sx * 0.03, 0.95, 0.42], [sx * 0.03, 1.6, 0.42], 0.012, dark);
  rod(s, [-0.25, 0.6, 0.42], [0.25, 0.6, 0.42], 0.012, dark);
  box(s, 0.12, 0.08, 0.005, glowM(0x4fc3f7, 0.8), -0.229, 1.35, 0.393);
  return s;
}
function barStool(p, x, z) {
  const c = G(); c.position.set(x, 0, z); p.add(c);
  const m = metalM(0x333333, 0.4); cyl(c, 0.2, 0.2, 0.02, m, 0, 0, 0, 24); cyl(c, 0.025, 0.025, 0.66, m, 0, 0.02, 0);
  const t = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.012, 8, 24), m); t.rotation.x = Math.PI / 2; t.position.y = 0.3; c.add(t);
  cyl(c, 0.19, 0.17, 0.06, mat(0x7a4b2a, { r: 0.6 }), 0, 0.68, 0, 24);
}
function kitchenIsland() {
  const s = G(), cab = mat(0x24344d, { r: 0.6 }), marble = mat(0xffffff, { map: canvasTex(256, 256, (g, w, h) => { const R = rand(4); g.fillStyle = '#f2f2f0'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(120,120,130,.35)'; for (let i = 0; i < 14; i++) { g.lineWidth = R() * 2; g.beginPath(); let x = R() * w, y = 0; g.moveTo(x, y); while (y < h) { x += (R() - 0.5) * 30; y += 20; g.lineTo(x, y); } g.stroke(); } }), r: 0.25 }), h = metalM(0xc9a43c, 0.3);
  box(s, 2.0, 0.88, 0.75, cab, 0, 0, -0.12, 0.01);
  box(s, 2.1, 0.04, 1.0, marble, 0, 0.88, 0, 0.01);
  for (let i = 0; i < 4; i++) { box(s, 0.48, 0.8, 0.01, cab, -0.75 + i * 0.5, 0.04, -0.495); box(s, 0.14, 0.015, 0.02, h, -0.75 + i * 0.5, 0.72, -0.505); }
  for (const x of [-0.6, 0, 0.6]) barStool(s, x, 0.55);
  cyl(s, 0.13, 0.1, 0.08, mat(0xffffff, { r: 0.3 }), -0.4, 0.92, -0.15, 24);
  for (const [dx, c] of [[0, 0xe53935], [0.06, 0xfdd835], [-0.05, 0x43a047]]) sphere(s, 0.035, mat(c, { r: 0.4 }), -0.4 + dx, 1.0, -0.15 + dx, 12);
  return s;
}
function countertop() {
  const s = G(), cab = mat(0xf4f4f2, { r: 0.6 }), top = mat(0x3b3b3b, { r: 0.35 }), steel = metalM(0xd0d4d8, 0.2), h = metalM(0x333333, 0.3);
  box(s, 2.4, 0.1, 0.55, mat(0x2b2b2b), 0, 0, -0.03);
  box(s, 2.4, 0.78, 0.6, cab, 0, 0.1, 0, 0.005);
  for (let i = 0; i < 4; i++) { box(s, 0.59, 0.74, 0.012, cab, -0.9 + i * 0.6, 0.12, 0.303); box(s, 0.16, 0.015, 0.025, h, -0.9 + i * 0.6, 0.78, 0.315); }
  box(s, 2.44, 0.04, 0.64, top, 0, 0.88, 0);
  box(s, 0.6, 0.012, 0.42, metalM(0x9aa0a6, 0.3), -0.55, 0.915, 0); box(s, 0.54, 0.005, 0.36, mat(0x55595e, { r: 0.4 }), -0.55, 0.922, 0);
  rod(s, [-0.55, 0.92, -0.24], [-0.55, 1.22, -0.24], 0.014, steel); rod(s, [-0.55, 1.22, -0.24], [-0.55, 1.18, -0.05], 0.012, steel);
  box(s, 0.6, 0.008, 0.5, mat(0x0d0d0d, { r: 0.1 }), 0.55, 0.92, 0);
  for (const [x, z, r] of [[0.42, -0.12, 0.09], [0.68, -0.12, 0.07], [0.42, 0.12, 0.07], [0.68, 0.12, 0.09]]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.005, 6, 32), glowM(0xff5722, 0.4)); ring.rotation.x = Math.PI / 2; ring.position.set(x, 0.93, z); s.add(ring);
  }
  return s;
}
function microwave() {
  const s = G(), body = metalM(0x2b2d30, 0.4);
  box(s, 0.5, 0.3, 0.38, body, 0, 0, 0, 0.01);
  box(s, 0.35, 0.24, 0.01, mat(0x0a0a0a, { r: 0.05, opacity: 0.9 }), -0.06, 0.03, 0.19);
  box(s, 0.1, 0.24, 0.01, metalM(0x45484c, 0.3), 0.18, 0.03, 0.19);
  box(s, 0.07, 0.025, 0.005, glowM(0x76ff03, 1.2), 0.18, 0.22, 0.196);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) box(s, 0.018, 0.012, 0.005, mat(0xaaaaaa), 0.16 + c * 0.022, 0.1 + r * 0.025, 0.196);
  box(s, 0.015, 0.18, 0.025, metalM(0x999999, 0.3), 0.115, 0.06, 0.205);
  return s;
}
function vendingMachine() {
  const s = G(), body = mat(0xc62828, { r: 0.45 }), glass = mat(0xbfe6ff, { opacity: 0.2, r: 0.05 }), bk = blackM(), R = rand(31);
  box(s, 0.9, 1.83, 0.66, body, 0, 0, -0.07, 0.02);                    // main body, front face at z = 0.26
  // front casing around the window (window x -0.41..0.21, y 0.3..1.6)
  box(s, 0.04, 1.83, 0.14, body, -0.43, 0, 0.33); box(s, 0.24, 1.83, 0.14, body, 0.33, 0, 0.33);
  box(s, 0.62, 0.3, 0.14, body, -0.1, 0, 0.33); box(s, 0.62, 0.23, 0.14, body, -0.1, 1.6, 0.33);
  box(s, 0.62, 1.3, 0.01, mat(0x101418, { r: 0.6 }), -0.1, 0.3, 0.265);
  const snack = [0xffeb3b, 0x2196f3, 0x4caf50, 0xff9800, 0x9c27b0, 0xe91e63, 0x00bcd4];
  for (let r = 0; r < 6; r++) {
    const y = 0.34 + r * 0.21;
    box(s, 0.6, 0.012, 0.12, metalM(), -0.1, y, 0.33);
    for (let c = 0; c < 6; c++) box(s, 0.075, 0.14, 0.05, mat(snack[Math.floor(R() * snack.length)], { r: 0.5 }), -0.36 + c * 0.1, y + 0.012, 0.35);
  }
  box(s, 0.62, 1.3, 0.008, glass, -0.1, 0.3, 0.395);
  box(s, 0.16, 0.42, 0.01, bk, 0.33, 0.9, 0.4);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) box(s, 0.035, 0.03, 0.006, mat(0xdddddd), 0.28 + c * 0.05, 1.0 + r * 0.05, 0.408);
  box(s, 0.12, 0.04, 0.006, glowM(0x76ff03, 1), 0.33, 1.24, 0.408); box(s, 0.02, 0.06, 0.008, mat(0x888888), 0.33, 0.93, 0.408);
  box(s, 0.5, 0.15, 0.01, bk, -0.1, 0.08, 0.4);
  const logo = canvasTex(512, 96, (g, w, h) => { g.fillStyle = '#b71c1c'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.font = 'bold 60px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('SNACKS & DRINKS', w / 2, h / 2 + 3); });
  const lp = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.17), mat(0x000000, { map: logo, emap: logo, e: 0xffffff, ei: 0.9 })); lp.position.set(0, 1.72, 0.402); s.add(lp);
  return s;
}

// ---------- Decor & lighting ----------
function indoorPlant() {
  const s = G(); cyl(s, 0.2, 0.15, 0.38, mat(0xe7e0d6, { r: 0.8 }), 0, 0, 0, 28); cyl(s, 0.19, 0.19, 0.02, mat(0x3e2c1e), 0, 0.36, 0, 24);
  plantAt(s, 0, 0.37, 0, 1.15, 12); plantAt(s, 0.06, 0.37, 0.04, 0.8, 19, 0x4f9e45);
  return s;
}
function floorLamp() {
  const s = G(), brass = mat(0xb8913a, { r: 0.3, m: 0.9 });
  cyl(s, 0.17, 0.18, 0.03, mat(0x222222, { r: 0.4, m: 0.6 }), 0, 0, 0, 32); cyl(s, 0.012, 0.012, 1.45, brass, 0, 0.03, 0);
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 0.3, 32, 1, true), mat(0xf4ecd8, { e: 0xffd9a0, ei: 0.6, side: THREE.DoubleSide }));
  shade.position.y = 1.5; s.add(shade); sphere(s, 0.05, glowM(0xfff3c4, 2), 0, 1.42, 0, 12);
  return s;
}
function rug() {
  const s = G();
  const t = canvasTex(512, 360, (g, w, h) => {
    g.fillStyle = '#8c2f39'; g.fillRect(0, 0, w, h); g.fillStyle = '#e9d8a6'; g.fillRect(18, 18, w - 36, h - 36); g.fillStyle = '#1d3557'; g.fillRect(34, 34, w - 68, h - 68);
    g.fillStyle = '#e9d8a6'; for (let i = 0; i < 5; i++) { g.save(); g.translate(w / 2, h / 2); g.rotate(Math.PI / 4); const k = 110 - i * 22; g.fillStyle = i % 2 ? '#8c2f39' : '#e9d8a6'; g.fillRect(-k / 2, -k / 2, k, k); g.restore(); }
    g.fillStyle = '#e9d8a6'; for (let x = 60; x < w - 60; x += 40) for (const y of [56, h - 56]) { g.beginPath(); g.moveTo(x, y - 8); g.lineTo(x + 8, y); g.lineTo(x, y + 8); g.lineTo(x - 8, y); g.fill(); }
  });
  box(s, 2.4, 0.012, 1.7, [mat(0x8c2f39), mat(0x8c2f39), mat(0xffffff, { map: t, r: 1 }), mat(0x8c2f39), mat(0x8c2f39), mat(0x8c2f39)], 0, 0, 0);
  for (const sx of [-1, 1]) for (let i = 0; i < 24; i++) box(s, 0.05, 0.004, 0.012, mat(0xeee3c6), sx * 1.225, 0, -0.8 + i * 0.07);
  return s;
}
function sculpture() {
  const s = G(); box(s, 0.4, 0.9, 0.4, mat(0xf2f2f2, { r: 0.6 }), 0, 0, 0, 0.01);
  const k = new THREE.Mesh(new THREE.TorusKnotGeometry(0.15, 0.045, 160, 20, 2, 3), mat(0xd4af37, { r: 0.2, m: 1 }));
  k.position.y = 1.12; k.rotation.x = 0.4; s.add(k);
  cyl(s, 0.05, 0.07, 0.04, mat(0x333333, { m: 0.6, r: 0.4 }), 0, 0.9, 0, 20);
  return s;
}
function wallArt() {
  const s = G(), frame = mat(0x1d1d1d, { r: 0.4 });
  const t = canvasTex(512, 340, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#f6bd60'); gr.addColorStop(1, '#f28482'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = '#84a59d'; g.beginPath(); g.arc(160, 200, 110, 0, 7); g.fill(); g.fillStyle = '#264653'; g.fillRect(270, 60, 160, 220);
    g.strokeStyle = '#f7ede2'; g.lineWidth = 10; g.beginPath(); g.moveTo(40, 300); g.bezierCurveTo(200, 120, 330, 340, 480, 90); g.stroke();
  });
  box(s, 1.24, 0.84, 0.04, frame, 0, 1.08, 0);
  const c = new THREE.Mesh(new THREE.PlaneGeometry(1.16, 0.76), mat(0xffffff, { map: t, r: 0.8 })); c.position.set(0, 1.5, 0.021); s.add(c);
  return s;
}

// ---------- Space dividers ----------
function partition() {
  const s = G(), al = metalM(0xb8bcc0, 0.3), f = fabricM('#4f6d7a', 17);
  box(s, 1.6, 1.5, 0.06, al, 0, 0.05, 0, 0.01); box(s, 1.54, 1.44, 0.065, f, 0, 0.08, 0);
  for (const x of [-0.7, 0.7]) box(s, 0.06, 0.05, 0.45, al, x, 0, 0, 0.01);
  return s;
}
function foldingScreen() {
  const s = G(), wood = woodM('#5d3a1a', '#2c1608', 28), paper = mat(0xf6efdf, { r: 0.9, opacity: 0.92, side: THREE.DoubleSide });
  const pw = 0.5; let x = -0.75;
  for (let i = 0; i < 3; i++) {
    const p = G(); p.position.set(x + pw / 2 * Math.cos(0.35), 0, (i % 2 ? 0.08 : -0.08)); p.rotation.y = i % 2 ? -0.35 : 0.35; s.add(p);
    for (const dx of [-pw / 2, pw / 2]) box(p, 0.035, 1.8, 0.035, wood, dx, 0, 0);
    for (const y of [0.1, 0.6, 1.2, 1.76]) box(p, pw, 0.03, 0.03, wood, 0, y, 0);
    const pp = new THREE.Mesh(new THREE.PlaneGeometry(pw - 0.03, 1.6), paper); pp.position.y = 0.95; p.add(pp);
    x += pw * Math.cos(0.35);
  }
  return s;
}
function movableWhiteboard() {
  const s = G(), al = metalM(0xb8bcc0, 0.3), bk = blackM();
  for (const x of [-0.8, 0.8]) { box(s, 0.04, 1.9, 0.04, al, x, 0.08, 0); box(s, 0.05, 0.04, 0.55, al, x, 0.06, 0); for (const z of [-0.25, 0.25]) sphere(s, 0.04, bk, x, 0.04, z, 10); }
  box(s, 1.5, 1.0, 0.03, al, 0, 0.9, 0);
  box(s, 1.46, 0.96, 0.035, mat(0xfdfdfd, { r: 0.15 }), 0, 0.92, 0);
  box(s, 1.0, 0.025, 0.07, al, 0, 0.88, 0.05);
  return s;
}
function planterDivider() {
  const s = G(), boxM = woodM('#8b6b4a', '#4a321c', 29);
  box(s, 1.6, 0.6, 0.4, boxM, 0, 0, 0, 0.01); box(s, 1.54, 0.02, 0.34, mat(0x3e2c1e), 0, 0.56, 0);
  const R = rand(41);
  for (let i = 0; i < 9; i++) {
    const x = -0.68 + i * 0.17 + (R() - 0.5) * 0.04, hgt = 0.7 + R() * 0.5;
    const blade = new THREE.Mesh(new THREE.ConeGeometry(0.09, hgt, 7), mat(i % 2 ? 0x3d8b37 : 0x4f9e45, { r: 0.8 }));
    blade.position.set(x, 0.58 + hgt / 2, (R() - 0.5) * 0.12); s.add(blade);
  }
  return s;
}

// ---------- Outdoor & landscape ----------
function picnicTable() {
  const s = G(), wood = woodM('#a8784a', '#5e3c1c', 33);
  for (let i = 0; i < 5; i++) box(s, 1.8, 0.04, 0.14, wood, 0, 0.72, -0.3 + i * 0.15);
  for (const z of [-0.65, 0.65]) for (let i = 0; i < 2; i++) box(s, 1.8, 0.04, 0.12, wood, 0, 0.42, z + (i - 0.5) * 0.13);
  for (const x of [-0.7, 0.7]) {
    rod(s, [x, 0, -0.6], [x, 0.72, -0.08], 0.035, wood, 8); rod(s, [x, 0, 0.6], [x, 0.72, 0.08], 0.035, wood, 8);
    box(s, 0.06, 0.06, 1.6, wood, x, 0.36, 0);
  }
  return s;
}
function parkBench() {
  const s = G(), iron = mat(0x1f2a24, { r: 0.5, m: 0.6 }), wood = woodM('#9c6b3e', '#4f2f12', 34);
  for (const x of [-0.72, 0.72]) {
    rod(s, [x, 0, 0.2], [x, 0.45, 0.18], 0.025, iron, 8); rod(s, [x, 0, -0.18], [x, 0.85, -0.28], 0.025, iron, 8);
    rod(s, [x, 0.45, 0.22], [x, 0.45, -0.22], 0.02, iron, 8); rod(s, [x, 0.65, 0.25], [x, 0.65, -0.22], 0.02, iron, 8);
  }
  for (let i = 0; i < 4; i++) box(s, 1.6, 0.035, 0.09, wood, 0, 0.45, 0.17 - i * 0.11);
  for (let i = 0; i < 3; i++) { const b = box(s, 1.6, 0.09, 0.03, wood, 0, 0.5 + i * 0.12, -0.24 - i * 0.012); b.rotation.x = -0.12; }
  return s;
}
function planter() {
  const s = G(); box(s, 0.6, 0.6, 0.6, mat(0x9e9e9e, { map: noiseTex('#a3a3a0', 30, 8), r: 0.95 }), 0, 0, 0, 0.02);
  box(s, 0.54, 0.02, 0.54, mat(0x3e2c1e), 0, 0.58, 0);
  const R = rand(5);
  for (let i = 0; i < 14; i++) sphere(s, 0.12 + R() * 0.1, mat(i % 3 ? 0x3d7f32 : 0x52953f, { r: 0.85 }), (R() - 0.5) * 0.4, 0.75 + R() * 0.35, (R() - 0.5) * 0.4, 12);
  return s;
}
function pergola() {
  const s = G(), wood = woodM('#8a6a48', '#4a321c', 35);
  const W = 3.0, D = 2.5, H = 2.5;
  for (const x of [-W / 2, W / 2]) for (const z of [-D / 2, D / 2]) { box(s, 0.14, H, 0.14, wood, x, 0, z); box(s, 0.24, 0.06, 0.24, mat(0x777777), x, 0, z); }
  for (const z of [-D / 2, D / 2]) box(s, W + 0.5, 0.2, 0.08, wood, 0, H, z);
  for (let i = 0; i < 9; i++) box(s, 0.06, 0.16, D + 0.5, wood, -W / 2 - 0.1 + i * ((W + 0.2) / 8), H + 0.2, 0);
  for (let i = 0; i < 6; i++) box(s, W + 0.3, 0.05, 0.05, wood, 0, H + 0.36, -D / 2 + i * (D / 5));
  plantAt(s, -W / 2 + 0.2, 0, D / 2 - 0.2, 1.0, 9);
  return s;
}
function bicycleRack() {
  const s = G(), steel = metalM(0xb0b4b8, 0.25);
  for (const z of [-0.25, 0.25]) box(s, 2.4, 0.04, 0.05, steel, 0, 0, z);
  for (let i = 0; i < 5; i++) { const h = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.02, 8, 24, Math.PI), steel); h.rotation.y = Math.PI / 2; h.position.set(-1.0 + i * 0.5, 0.45, 0); h.scale.set(1, 1.4, 1); s.add(h); for (const z of [-0.3, 0.3]) rod(s, [-1.0 + i * 0.5, 0.04, z], [-1.0 + i * 0.5, 0.45, z], 0.02, steel, 8); }
  const bike = G(); bike.position.set(-0.75, 0, 0.05); bike.rotation.y = Math.PI / 2; s.add(bike);
  const fr = mat(0x1e88e5, { r: 0.35, m: 0.5 }), tyre = mat(0x111111, { r: 0.8 });
  for (const z of [-0.52, 0.52]) { const w = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.025, 8, 32), tyre); w.position.set(0, 0.35, z); w.rotation.y = Math.PI / 2; bike.add(w); }
  rod(bike, [0, 0.35, -0.52], [0, 0.4, 0], 0.016, fr); rod(bike, [0, 0.4, 0], [0, 0.75, -0.1], 0.018, fr); rod(bike, [0, 0.75, -0.1], [0, 0.72, 0.4], 0.018, fr);
  rod(bike, [0, 0.4, 0], [0, 0.72, 0.4], 0.02, fr); rod(bike, [0, 0.35, 0.52], [0, 0.85, 0.42], 0.016, fr); rod(bike, [0, 0.35, -0.52], [0, 0.75, -0.1], 0.014, fr);
  rod(bike, [-0.22, 0.88, 0.42], [0.22, 0.88, 0.42], 0.014, blackM()); box(bike, 0.12, 0.05, 0.24, blackM(), 0, 0.78, -0.12, 0.02);
  return s;
}

// ---------- Pools & leisure ----------
function aboveGroundPool() {
  const s = G(), R = 1.8, H = 1.1;
  const wallT = canvasTex(512, 64, (g, w, h) => { g.fillStyle = '#d6dde3'; g.fillRect(0, 0, w, h); g.fillStyle = '#9aa7b2'; for (let x = 0; x < w; x += 32) g.fillRect(x, 0, 3, h); });
  wallT.wrapS = THREE.RepeatWrapping; wallT.repeat.set(6, 1);
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(R, R, H, 64, 1, true), mat(0xffffff, { map: wallT, r: 0.5, side: THREE.DoubleSide })); wall.position.y = H / 2; s.add(wall);
  const inner = new THREE.Mesh(new THREE.CylinderGeometry(R - 0.02, R - 0.02, H, 64, 1, true), mat(0x5fb8e6, { r: 0.5, side: THREE.BackSide })); inner.position.y = H / 2; s.add(inner);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(R, 0.05, 8, 64), mat(0xf2f2f2, { r: 0.4 })); rim.rotation.x = Math.PI / 2; rim.position.y = H; s.add(rim);
  cyl(s, R - 0.02, R - 0.02, 0.01, mat(0x5fb8e6), 0, 0, 0, 64);
  const water = new THREE.Mesh(new THREE.CircleGeometry(R - 0.02, 64), mat(0x37b6e8, { opacity: 0.6, r: 0.05, e: 0x0a4d6e, ei: 0.3 })); water.rotation.x = -Math.PI / 2; water.position.y = H - 0.12; s.add(water);
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; box(s, 0.08, H, 0.05, metalM(0xcfd5da, 0.3), Math.cos(a) * (R + 0.03), 0, Math.sin(a) * (R + 0.03)).rotation.y = -a; }
  const lad = G(); lad.position.set(0, 0, R + 0.02); s.add(lad); const st = metalM(0xdddddd, 0.15);
  for (const x of [-0.25, 0.25]) { rod(lad, [x, 0, 0.6], [x, H + 0.35, 0], 0.02, st); rod(lad, [x, 0, -0.6], [x, H + 0.35, 0], 0.02, st); }
  for (let i = 1; i <= 3; i++) { const y = i * H / 4; box(lad, 0.5, 0.03, 0.1, st, 0, y, 0.6 - y * 0.55); }
  return s;
}
function hotTub() {
  const s = G(), S = 2.1, H = 0.9, T = 0.18;
  const panel = woodM('#6e4b31', '#3a2414', 36), shell = mat(0xf4f4f4, { r: 0.25 });
  // hollow tub: 4 walls (wood outside, white shell on top) + floor
  for (const [x, z, w, d] of [[0, -S / 2 + T / 2, S, T], [0, S / 2 - T / 2, S, T], [-S / 2 + T / 2, 0, T, S - 2 * T], [S / 2 - T / 2, 0, T, S - 2 * T]])
    box(s, w, H, d, [panel, panel, shell, panel, panel, panel], x, 0, z);
  box(s, S - 2 * T, 0.3, S - 2 * T, shell, 0, 0, 0);
  // seats along three sides
  for (const [x, z, w, d] of [[0, -0.7, S - 2 * T, 0.35], [-0.7, 0.18, 0.35, 1.05], [0.7, 0.18, 0.35, 1.05]]) box(s, w, 0.22, d, shell, x, 0.3, z, 0.04);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(S - 2 * T, S - 2 * T), mat(0x4fc3f7, { opacity: 0.55, r: 0.05, e: 0x0288d1, ei: 0.5 }));
  water.rotation.x = -Math.PI / 2; water.position.y = H - 0.12; s.add(water);
  for (const x of [-0.55, 0.55]) box(s, 0.32, 0.07, 0.16, mat(0x333333, { r: 0.6 }), x, H, -S / 2 + 0.1, 0.03);
  box(s, 0.4, 0.04, 0.12, mat(0x222222), 0, H, S / 2 - 0.09, 0.01); box(s, 0.12, 0.02, 0.005, glowM(0x00e5ff, 1.2), 0, H + 0.02, S / 2 - 0.03);
  return s;
}
function loungeChair() {
  const s = G(), frame = metalM(0x9e9e9e, 0.3), cushion = fabricM('#f2f2f0', 13), towel = fabricM('#2a9d8f', 14);
  box(s, 0.65, 0.05, 1.45, frame, 0, 0.27, 0.12); box(s, 0.6, 0.07, 1.4, cushion, 0, 0.32, 0.12, 0.03);
  const back = G(); back.position.set(0, 0.36, -0.58); back.rotation.x = -1.0; s.add(back);
  box(back, 0.6, 0.7, 0.07, cushion, 0, 0, 0, 0.03); box(back, 0.64, 0.7, 0.04, frame, 0, 0, -0.05);
  for (const x of [-0.28, 0.28]) for (const z of [-0.5, 0.75]) box(s, 0.04, 0.27, 0.04, frame, x, 0, z);
  box(s, 0.5, 0.012, 0.6, towel, 0, 0.39, 0.25, 0.004);
  return s;
}
function poolUmbrella() {
  const s = G(), pole = mat(0xf5f5f5, { r: 0.4 });
  cyl(s, 0.25, 0.25, 0.08, mat(0x333333, { r: 0.6 }), 0, 0, 0, 32); cyl(s, 0.02, 0.02, 2.45, pole, 0, 0.08, 0, 12);
  const t = canvasTex(256, 64, (g, w, h) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#ffffff' : '#e76f51'; g.fillRect(i * w / 8, 0, w / 8, h); } });
  const can = new THREE.Mesh(new THREE.ConeGeometry(1.35, 0.45, 8, 1, true), mat(0xffffff, { map: t, r: 0.9, side: THREE.DoubleSide })); can.position.y = 2.3; s.add(can);
  for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * Math.PI * 2; rod(s, [0, 2.5, 0], [Math.cos(a) * 1.25, 2.1, Math.sin(a) * 1.25], 0.008, pole, 6); }
  sphere(s, 0.04, pole, 0, 2.55, 0, 10);
  return s;
}

Object.assign(builders, {
  Sofa: sofa, CoffeeTable: coffeeTable, DiningTable: diningTable, Bookshelf: bookshelf, Cabinet: cabinet, Wardrobe: wardrobe,
  StudentDesk: studentDesk, OfficeChair: officeChair, ConferenceTable: conferenceTable, Lectern: lectern, Whiteboard: whiteboardWall, FilingCabinet: filingCabinet,
  PoolTable: poolTable, FoosballTable: foosball, AirHockeyTable: airHockey,
  QueenBed: queenBed, BunkBed: bunkBed, BedsideTable: bedsideTable, Dresser: dresser,
  Treadmill: treadmill, ExerciseBike: exerciseBike, WeightBench: weightBench, DumbbellRack: dumbbellRack, YogaMat: yogaMat,
  Refrigerator: refrigerator, KitchenIsland: kitchenIsland, Countertop: countertop, Microwave: microwave, VendingMachine: vendingMachine,
  IndoorPlant: indoorPlant, FloorLamp: floorLamp, Rug: rug, Sculpture: sculpture, WallArt: wallArt,
  Partition: partition, FoldingScreen: foldingScreen, MovableWhiteboard: movableWhiteboard, PlanterDivider: planterDivider,
  PicnicTable: picnicTable, ParkBench: parkBench, Planter: planter, Pergola: pergola, BicycleRack: bicycleRack,
  AboveGroundPool: aboveGroundPool, HotTub: hotTub, LoungeChair: loungeChair, PoolUmbrella: poolUmbrella,
});
