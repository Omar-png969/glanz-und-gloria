/* =========================================================
   Glanz & Gloria – 3D-Szenen (Three.js, "White Clay")
   Exporte:
     initCleanScene(sectionEl)    – scroll-gesteuerte Reinigungs-Szene
     initServiceCards(containerEl) – 3 kleine Leistungs-Karten
   Benötigt eine Importmap für 'three' und 'three/addons/'.
   ========================================================= */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

/* ---------------------------------------------------------
   Helfer
   --------------------------------------------------------- */
const COL = {
  bg: 0xe9eef3, clay: 0xf3f5f7, clay2: 0xe6eaee, clay3: 0xd9dfe5,
  blue: 0x00a3e0, slate: 0x3e4a56,
};
const DEG = Math.PI / 180;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const range = (p, a, b) => clamp((p - a) / (b - a));
const eio = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const eSine = t => -(Math.cos(Math.PI * t) - 1) / 2;
const eo = t => 1 - Math.pow(1 - t, 3);
const reducedMotion = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

function rng(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const _geoCache = new Map();
function rbox(w, h, d, r = 0) {
  r = Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3);
  const key = [w, h, d, r].map(v => v.toFixed(4)).join('|');
  if (_geoCache.has(key)) return _geoCache.get(key);
  const g = r > 0.002 ? new RoundedBoxGeometry(w, h, d, 3, r) : new THREE.BoxGeometry(w, h, d);
  _geoCache.set(key, g);
  return g;
}
function mesh(parent, geo, mat, x = 0, y = 0, z = 0, cast = true, receive = true) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = cast; m.receiveShadow = receive;
  parent.add(m);
  return m;
}
/* Box mit Unterkante bei yb */
function box(parent, mat, w, h, d, x, yb, z, r = 0) {
  return mesh(parent, rbox(w, h, d, r), mat, x, yb + h / 2, z);
}
function cyl(parent, mat, rt, rb, h, x, yb, z, seg = 32) {
  return mesh(parent, new THREE.CylinderGeometry(rt, rb, h, seg), mat, x, yb + h / 2, z);
}

function makeMats() {
  const std = (c, r = 0.9, extra = {}) =>
    new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: 0, envMapIntensity: 0.42, ...extra });
  return {
    clay: std(COL.clay, 0.88),
    clay2: std(COL.clay2, 0.9),
    clay3: std(COL.clay3, 0.9),
    carpet: std(0xe7eaed, 1),
    slate: std(COL.slate, 0.55, { envMapIntensity: 0.6 }),
    blue: std(COL.blue, 0.42, { envMapIntensity: 0.7 }),
    light: new THREE.MeshBasicMaterial({ color: 0xf4f9ff, toneMapped: false }),
  };
}

let _radialTex = null, _glowTex = null;
/* weißer Radialverlauf auf Schwarz -> als alphaMap für Kontaktschatten */
function radialAlphaTex() {
  if (_radialTex) return _radialTex;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 128, 128);
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.45, 'rgba(255,255,255,.55)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  _radialTex = new THREE.CanvasTexture(c);
  return _radialTex;
}
function glowTex() {
  if (_glowTex) return _glowTex;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.25, 'rgba(255,255,255,.55)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  _glowTex = new THREE.CanvasTexture(c);
  _glowTex.colorSpace = THREE.SRGBColorSpace;
  return _glowTex;
}
/* weicher Kontaktschatten (fake AO) */
function blob(parent, x, z, w, d, op = 0.3, y = 0.006, rot = 0) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, d),
    new THREE.MeshBasicMaterial({
      color: 0x1c2833, alphaMap: radialAlphaTex(), transparent: true, opacity: op,
      depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
    })
  );
  m.rotation.x = -Math.PI / 2; m.rotation.z = rot;
  m.position.set(x, y, z);
  m.renderOrder = 1;
  parent.add(m);
  return m;
}

function setupRenderer(renderer) {
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = !window.matchMedia("(max-width: 760px), (pointer: coarse)").matches;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
}

/* ---------------------------------------------------------
   Möbel / Objekte (alle aus Primitiven)
   --------------------------------------------------------- */
function makeDesk(M, monitor = true) {
  const g = new THREE.Group();
  box(g, M.clay, 1.4, 0.04, 0.7, 0, 0.7, 0, 0.012);
  box(g, M.clay2, 0.04, 0.7, 0.64, -0.66, 0, 0, 0.01);
  box(g, M.clay2, 0.04, 0.7, 0.64, 0.66, 0, 0, 0.01);
  box(g, M.clay2, 1.28, 0.34, 0.02, 0, 0.34, -0.25, 0.005);
  if (monitor) {
    box(g, M.clay2, 0.2, 0.015, 0.14, 0, 0.74, -0.2, 0.006);
    box(g, M.clay2, 0.035, 0.2, 0.025, 0, 0.75, -0.21, 0.008);
    const mon = box(g, M.clay, 0.58, 0.34, 0.03, 0, 0.88, -0.2, 0.012);
    mon.rotation.x = -0.06;
    box(g, M.clay2, 0.42, 0.015, 0.14, 0, 0.74, 0.08, 0.005);
  }
  return g;
}
function makeChair(M) {
  const g = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const leg = box(g, M.clay2, 0.035, 0.03, 0.3, 0, 0.04, 0, 0.01);
    leg.geometry = rbox(0.035, 0.03, 0.3, 0.01);
    const a = (i / 5) * Math.PI * 2;
    leg.rotation.y = a;
    leg.position.set(Math.sin(a) * 0.15, 0.055, Math.cos(a) * 0.15);
  }
  cyl(g, M.clay2, 0.025, 0.025, 0.36, 0, 0.06, 0, 16);
  box(g, M.clay, 0.48, 0.07, 0.46, 0, 0.42, 0, 0.03);
  const back = box(g, M.clay, 0.46, 0.48, 0.05, 0, 0.55, -0.25, 0.025);
  back.rotation.x = -0.12;
  return g;
}
function makePlant(M, s = 1, seed = 1) {
  const g = new THREE.Group();
  const r = rng(seed);
  cyl(g, M.clay2, 0.2 * s, 0.15 * s, 0.4 * s, 0, 0, 0, 28);
  const geo = new THREE.IcosahedronGeometry(1, 2);
  const n = 6;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r();
    const rad = (0.14 + r() * 0.1) * s;
    const m = mesh(g, geo, M.clay, Math.cos(a) * 0.13 * s, (0.55 + r() * 0.35) * s, Math.sin(a) * 0.13 * s);
    m.scale.setScalar(rad);
  }
  const top = mesh(g, geo, M.clay, 0, 0.98 * s, 0); top.scale.setScalar(0.17 * s);
  return g;
}
function makeTree(M, s = 1, seed = 1) {
  const g = new THREE.Group();
  const r = rng(seed);
  cyl(g, M.clay2, 0.06 * s, 0.09 * s, 1.7 * s, 0, 0, 0, 12);
  const geo = new THREE.IcosahedronGeometry(1, 2);
  const parts = 4;
  for (let i = 0; i < parts; i++) {
    const a = (i / parts) * Math.PI * 2 + r() * 2;
    const m = mesh(g, geo, M.clay, Math.cos(a) * 0.45 * s, (2.0 + r() * 0.6) * s, Math.sin(a) * 0.45 * s);
    m.scale.setScalar((0.7 + r() * 0.35) * s);
  }
  const t = mesh(g, geo, M.clay, 0, 2.75 * s, 0); t.scale.setScalar(0.75 * s);
  return g;
}

/* Autonomer Scheuersaugautomat – lokale Vorwärtsrichtung +Z */
function makeScrubber(M) {
  const g = new THREE.Group();
  // Fahrgestell + Bürstendeck
  box(g, M.clay2, 0.86, 0.16, 1.36, 0, 0.1, 0, 0.06);
  cyl(g, M.clay2, 0.36, 0.36, 0.08, 0, 0.025, 0.28, 48);
  const skirt = mesh(g, new THREE.TorusGeometry(0.36, 0.016, 8, 64), M.slate, 0, 0.035, 0.28);
  skirt.rotation.x = Math.PI / 2;
  // Hauptkörper
  box(g, M.clay, 0.82, 0.54, 1.2, 0, 0.25, -0.03, 0.055);
  box(g, M.clay, 0.8, 0.13, 1.16, 0, 0.785, -0.05, 0.05);
  // Fuge zwischen Tank und Deckel
  box(g, M.slate, 0.79, 0.012, 1.17, 0, 0.778, -0.05, 0.004);
  // vorderer Stoßfänger + Scheinwerfer
  box(g, M.slate, 0.8, 0.09, 0.05, 0, 0.13, 0.67, 0.02);
  box(g, M.slate, 0.5, 0.022, 0.01, 0, 0.7, 0.571, 0.006); // 3D-Kamera-Schlitz
  const hl = [];
  for (const sx of [-0.27, 0.27]) {
    const l = box(g, M.light, 0.13, 0.03, 0.012, sx, 0.31, 0.572, 0.008);
    l.castShadow = false;
    hl.push(l);
  }
  // Seitenstreifen (Akzent)
  for (const sx of [-1, 1]) {
    box(g, M.blue, 0.01, 0.03, 0.9, sx * 0.412, 0.5, -0.03, 0.004);
  }
  // Lidar-Turm
  cyl(g, M.slate, 0.085, 0.09, 0.07, 0, 0.92, 0.22, 32);
  cyl(g, M.blue, 0.092, 0.092, 0.014, 0, 0.96, 0.22, 32);
  cyl(g, M.clay, 0.08, 0.085, 0.035, 0, 0.99, 0.22, 32);
  // Display hinten
  const disp = box(g, M.slate, 0.42, 0.22, 0.035, 0, 0.84, -0.55, 0.02);
  disp.rotation.x = -0.55; disp.position.y = 0.88;
  const scr = box(g, M.blue, 0.36, 0.16, 0.004, 0, 0.88, -0.534, 0.002);
  scr.rotation.x = -0.55; scr.position.set(0, 0.885, -0.56 + 0.022);
  scr.material = new THREE.MeshStandardMaterial({ color: 0x9ec3ea, emissive: 0x4f86c6, emissiveIntensity: 0.35, roughness: 0.3 });
  // Hinterräder
  for (const sx of [-1, 1]) {
    const w = mesh(g, new THREE.CylinderGeometry(0.14, 0.14, 0.09, 32), M.slate, sx * 0.43, 0.14, -0.36);
    w.rotation.z = Math.PI / 2;
    const hub = mesh(g, new THREE.CylinderGeometry(0.06, 0.06, 0.095, 24), M.clay2, sx * 0.43, 0.14, -0.36);
    hub.rotation.z = Math.PI / 2;
  }
  // Saugbalken (Squeegee) hinten, gebogen
  const curve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(-0.7, 0, 0.05), new THREE.Vector3(0, 0, -0.42), new THREE.Vector3(0.7, 0, 0.05));
  mesh(g, new THREE.TubeGeometry(curve, 48, 0.028, 10), M.slate, 0, 0.035, -0.72);
  mesh(g, new THREE.TubeGeometry(curve, 48, 0.03, 10), M.clay2, 0, 0.075, -0.70);
  box(g, M.clay2, 0.08, 0.06, 0.24, 0, 0.08, -0.72, 0.02);
  for (const sx of [-0.66, 0.66]) cyl(g, M.slate, 0.035, 0.035, 0.05, sx, 0.0, -0.66, 16);
  // Scheinwerfer-Glow
  const sprites = hl.map(l => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex(), color: 0xcfe3fa, transparent: true, opacity: 0.4,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    s.scale.set(0.22, 0.1, 1);
    s.position.copy(l.position).add(new THREE.Vector3(0, 0, 0.03));
    g.add(s);
    return s;
  });
  // Kontaktschatten
  blob(g, 0, 0, 1.25, 1.9, 0.38, 0.008);
  return { group: g, glows: sprites };
}

/* ---------------------------------------------------------
   Wand mit Öffnungen (achsparallel)
   --------------------------------------------------------- */
function wall(parent, mat, axis, a1, a2, c, t, H, openings = []) {
  const piece = (s, e, yb, h, tt = t) => {
    const len = e - s; if (len <= 0.001 || h <= 0.001) return;
    const m = axis === 'x'
      ? box(parent, mat, len, h, tt, (s + e) / 2, yb, c)
      : box(parent, mat, tt, h, len, c, yb, (s + e) / 2);
    return m;
  };
  let cur = a1;
  openings.slice().sort((p, q) => p.a - q.a).forEach(o => {
    piece(cur, o.a, 0, H);
    if (o.sill > 0) piece(o.a, o.b, 0, o.sill);
    if (o.head < H) piece(o.a, o.b, o.head, H - o.head);
    const n = o.mull || 0;
    for (let i = 1; i <= n; i++) {
      const m = o.a + ((o.b - o.a) * i) / (n + 1);
      piece(m - 0.025, m + 0.025, o.sill, o.head - o.sill, t * 0.35);
    }
    cur = o.b;
  });
  piece(cur, a2, 0, H);
}
function windows(a1, a2, module, pier, sill, head, mull) {
  const n = Math.max(1, Math.round((a2 - a1) / module));
  const m = (a2 - a1) / n, out = [];
  for (let i = 0; i < n; i++) {
    out.push({ a: a1 + i * m + pier / 2 + (i === 0 ? 0.15 : 0), b: a1 + (i + 1) * m - pier / 2 - (i === n - 1 ? 0.15 : 0), sill, head, mull });
  }
  return out;
}

/* ---------------------------------------------------------
   Grundriss / Gebäude der Scroll-Szene
   Gebäude: x -16..16, z -10..10, Halle: x -16..6, z -4..10
   --------------------------------------------------------- */
const HALL = { x0: -16, z0: -4, w: 22, d: 14 };
const H = 2.8;

function buildBuilding(root, M) {
  // Sockel
  box(root, M.clay2, 33.0, 0.5, 21.0, 0, -0.5, 0, 0.1);
  // Teppich-/Raumböden (Halle bekommt eigenen Boden)
  const carpet = (x0, z0, x1, z1, mat = M.carpet) => {
    const m = mesh(root, new THREE.PlaneGeometry(x1 - x0, z1 - z0), mat, (x0 + x1) / 2, 0.002, (z0 + z1) / 2, false, true);
    m.rotation.x = -Math.PI / 2;
  };
  carpet(-16, -10, -1, -4);
  carpet(-1, -10, 6, -4, M.clay2);
  carpet(6, -10, 16, 10);

  const W = M.clay, T = 0.3, t = 0.14;
  // Fassaden
  wall(root, W, 'x', -16.15, 6, 10, T, H, windows(-16, 6, 3.1, 0.55, 0.1, 2.45, 1));
  wall(root, W, 'x', 6, 16.15, 10, T, H, windows(6, 16, 2.5, 0.6, 0.85, 2.3, 0));
  wall(root, W, 'z', -4, 10, -16, T, H, windows(-4, 10, 3.1, 0.55, 0.1, 2.45, 1));
  wall(root, W, 'z', -10.15, -4, -16, T, H, windows(-10, -4, 2.5, 0.6, 0.85, 2.3, 0));
  wall(root, W, 'x', -16.15, 16.15, -10, T, H, windows(-16, 16, 2.6, 0.6, 0.85, 2.3, 0));
  wall(root, W, 'z', -10, 10, 16, T, H, windows(-10, 10, 2.6, 0.6, 0.85, 2.3, 0));

  // Innenwände (Glas-Trennwände mit Pfosten)
  wall(root, W, 'x', -16, 6, -4, t, H, [
    { a: -15.4, b: -10.3, sill: 0.1, head: 2.4, mull: 4 },
    { a: -9.7, b: -8.7, sill: 0, head: 2.2 },
    { a: -7.4, b: -3.4, sill: 0.1, head: 2.4, mull: 3 },
    { a: -2.8, b: -1.8, sill: 0, head: 2.2 },
    { a: 0.2, b: 4.8, sill: 0, head: 2.4 },
  ]);
  wall(root, W, 'z', -10, -4, -8, t, H);
  wall(root, W, 'z', -10, -4, -1, t, H);
  wall(root, W, 'z', -10, 10, 6, t, H, [
    { a: -7.6, b: -6.6, sill: 0, head: 2.2 },
    { a: -3.2, b: 1.6, sill: 0.1, head: 2.4, mull: 3 },
    { a: 4.0, b: 8.8, sill: 0.1, head: 2.4, mull: 3 },
  ]);
  wall(root, W, 'x', 6, 16, -4, t, H, [{ a: 7.0, b: 8.0, sill: 0, head: 2.2 }]);
  wall(root, W, 'x', 6, 16, 3, t, H, [{ a: 6.8, b: 7.8, sill: 0, head: 2.2 }]);
  wall(root, W, 'z', -10, -4, 11, t, H, [{ a: -5.6, b: -4.6, sill: 0, head: 2.2 }]);

  const put = (obj, x, z, ry = 0) => { obj.position.set(x, 0, z); obj.rotation.y = ry; root.add(obj); return obj; };

  // Meetingraum A
  const tableA = new THREE.Group();
  box(tableA, M.clay, 4.2, 0.05, 1.3, 0, 0.7, 0, 0.03);
  box(tableA, M.clay2, 0.1, 0.7, 0.9, -1.5, 0, 0, 0.03);
  box(tableA, M.clay2, 0.1, 0.7, 0.9, 1.5, 0, 0, 0.03);
  put(tableA, -12, -7);
  blob(root, -12, -7, 5.2, 2.6, 0.18);
  for (let i = 0; i < 4; i++) {
    put(makeChair(M), -13.5 + i, -7.95, 0);
    put(makeChair(M), -13.5 + i, -6.05, Math.PI);
  }
  put(makePlant(M, 1.1, 3), -15.4, -9.4);
  // Meetingraum B
  const tableB = new THREE.Group();
  box(tableB, M.clay, 3.0, 0.05, 1.2, 0, 0.7, 0, 0.03);
  box(tableB, M.clay2, 0.1, 0.7, 0.8, -1.0, 0, 0, 0.03);
  box(tableB, M.clay2, 0.1, 0.7, 0.8, 1.0, 0, 0, 0.03);
  put(tableB, -4.5, -7);
  blob(root, -4.5, -7, 4, 2.4, 0.18);
  for (let i = 0; i < 3; i++) {
    put(makeChair(M), -5.5 + i, -7.9, 0);
    put(makeChair(M), -5.5 + i, -6.1, Math.PI);
  }
  // Küche
  box(root, M.clay, 6.6, 0.9, 0.65, 2.5, 0, -9.5, 0.03);
  box(root, M.clay2, 0.6, 0.02, 0.4, 1.6, 0.9, -9.5, 0.01);
  box(root, M.clay, 2.8, 0.92, 1.0, 2.5, 0, -6.8, 0.05);
  blob(root, 2.5, -6.8, 3.6, 1.8, 0.2);
  for (let i = 0; i < 3; i++) {
    const st = new THREE.Group();
    cyl(st, M.clay2, 0.03, 0.03, 0.62, 0, 0, 0, 12);
    cyl(st, M.clay, 0.18, 0.18, 0.06, 0, 0.62, 0, 24);
    cyl(st, M.clay2, 0.2, 0.2, 0.02, 0, 0, 0, 24);
    put(st, 1.6 + i * 0.9, -5.85);
  }
  // Büro Nord (Schreibtischinseln)
  for (const cx of [8.6, 12.8]) {
    for (let i = 0; i < 2; i++) {
      const x = cx + i * 1.42;
      put(makeDesk(M), x, -1.15, Math.PI);
      put(makeDesk(M), x, -0.43, 0);
      put(makeChair(M), x, -1.95, 0.0);
      put(makeChair(M), x, 0.35, Math.PI);
    }
    blob(root, cx + 0.71, -0.8, 3.6, 2.6, 0.16);
  }
  put(makePlant(M, 1.1, 7), 15.4, -3.4);
  put(makePlant(M, 1.0, 8), 6.7, 2.4);
  // Büro Süd (Schreibtische + Lounge)
  for (let i = 0; i < 3; i++) {
    const x = 8.0 + i * 1.42;
    put(makeDesk(M), x, 4.4, Math.PI);
    put(makeDesk(M), x, 5.12, 0);
    put(makeChair(M), x, 3.62, 0);
    put(makeChair(M), x, 5.9, Math.PI);
  }
  blob(root, 9.4, 4.8, 5, 2.8, 0.16);
  const sofa = new THREE.Group();
  box(sofa, M.clay2, 2.2, 0.4, 0.86, 0, 0.04, 0, 0.08);
  box(sofa, M.clay, 2.2, 0.42, 0.22, 0, 0.3, -0.34, 0.08);
  box(sofa, M.clay, 0.2, 0.3, 0.86, -1.1, 0.3, 0, 0.07);
  box(sofa, M.clay, 0.2, 0.3, 0.86, 1.1, 0.3, 0, 0.07);
  put(sofa, 13.6, 9.1, Math.PI);
  blob(root, 13.6, 9.1, 2.8, 1.4, 0.2);
  cyl(root, M.clay, 0.45, 0.45, 0.04, 13.6, 0.38, 7.7, 40);
  cyl(root, M.clay2, 0.05, 0.05, 0.38, 13.6, 0, 7.7, 12);
  put(makePlant(M, 1.2, 9), 15.3, 3.7);
  // Kern: WC + Treppe
  for (let i = 0; i < 3; i++) box(root, M.clay2, 0.06, 1.9, 1.3, 7.6 + i * 1.1, 0, -9.3, 0.01);
  box(root, M.clay, 3.4, 0.85, 0.55, 8.7, 0, -4.5, 0.03);
  for (let i = 0; i < 12; i++) box(root, M.clay, 1.4, 0.18 * (i + 1), 0.3, 12.0, 0, -4.6 - i * 0.3, 0.005);
  for (let i = 0; i < 12; i++) box(root, M.clay, 1.4, 0.18 * (12 - i), 0.3, 14.6, 0, -4.6 - i * 0.3, 0.005);
  box(root, M.clay2, 0.3, 2.1, 3.6, 13.3, 0, -6.4, 0.02);

  // Halle: Empfang, Pflanzen
  const rec = new THREE.Group();
  box(rec, M.clay, 3.8, 1.05, 0.72, 0, 0, 0, 0.1);
  box(rec, M.clay, 3.9, 0.04, 0.4, 0, 1.05, 0.18, 0.015);
  box(rec, M.clay2, 3.6, 0.72, 0.4, 0, 0, -0.5, 0.03);
  put(rec, -4.5, -3.35);
  blob(root, -4.5, -3.35, 4.8, 1.6, 0.26);
  put(makePlant(M, 1.25, 11), -15.45, -3.45);
  put(makePlant(M, 1.25, 12), 5.45, -3.45);
  put(makePlant(M, 1.1, 13), -15.5, 9.5);
  put(makePlant(M, 1.0, 14), -0.9, -3.4);
  for (const p of [[-15.45, -3.45], [5.45, -3.45], [-15.5, 9.5], [-0.9, -3.4]]) blob(root, p[0], p[1], 1.1, 1.1, 0.3);

  // Außen: Bäume + Hecken
  const trees = [
    [-12, 13], [-6.5, 13.4], [-1, 13], [4.5, 13.5], [10, 13], [15, 13.4],
    [-19.5, 7], [-19.8, 1], [-19.4, -5], [-19.8, -9.5],
    [-10, -13.2], [-2, -13.6], [7, -13.2], [14, -13.5], [19.5, -6], [19.8, 2], [19.4, 8],
  ];
  trees.forEach((p, i) => {
    const tr = makeTree(M, 1 + ((i * 37) % 10) / 30, i + 21);
    tr.position.set(p[0], -0.5, p[1]); root.add(tr);
  });
  for (const [x, z, w, d] of [[-9, 11.6, 9, 0.7], [4, 11.6, 6, 0.7], [-17.7, 2, 0.7, 10], [17.7, -2, 0.7, 10]]) {
    box(root, M.clay, w, 0.6, d, x, -0.5, z, 0.3);
  }
}

/* ---------------------------------------------------------
   Serpentinen-Route in der Halle
   --------------------------------------------------------- */
function buildRoute() {
  const pts = [];
  const step = 0.1, r = 0.65, xL = -14.0, xR = 4.0, lanes = 9, z0 = -1.6;
  const pushLine = (x1, z1, x2, z2) => {
    const len = Math.hypot(x2 - x1, z2 - z1), n = Math.max(1, Math.round(len / step));
    for (let i = pts.length ? 1 : 0; i <= n; i++) pts.push([lerp(x1, x2, i / n), lerp(z1, z2, i / n)]);
  };
  const pushArc = (cx, cz, dir) => {
    const n = Math.round((Math.PI * r) / step);
    for (let i = 1; i <= n; i++) {
      const a = (i / n) * Math.PI;
      pts.push([cx + dir * r * Math.sin(a), cz - r * Math.cos(a)]);
    }
  };
  for (let i = 0; i < lanes; i++) {
    const z = z0 + i * 2 * r;
    const east = i % 2 === 0;
    const xs = i === 0 ? xL - 0.4 : (east ? xL : xR);
    const xe = i === lanes - 1 ? (east ? xR + 0.6 : xL - 0.6) : (east ? xR : xL);
    pushLine(xs, z, xe, z);
    if (i < lanes - 1) pushArc(east ? xR : xL, z + r, east ? 1 : -1);
  }
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const L = cum[cum.length - 1];
  const idx = d => {
    let lo = 0, hi = cum.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= d) lo = m; else hi = m; }
    return lo;
  };
  const sample = d => {
    d = clamp(d, 0, L);
    const i = Math.min(idx(d), pts.length - 2);
    const t = (d - cum[i]) / Math.max(1e-6, cum[i + 1] - cum[i]);
    const x = lerp(pts[i][0], pts[i + 1][0], t), z = lerp(pts[i][1], pts[i + 1][1], t);
    // geglättete Richtung
    const a = pts[Math.max(0, i - 2)], b = pts[Math.min(pts.length - 1, i + 3)];
    return { x, z, yaw: Math.atan2(b[0] - a[0], b[1] - a[1]) };
  };
  return { pts, cum, L, idx, sample, laneLen: xR - xL };
}

/* ---------------------------------------------------------
   Schmutz- + Rauheits-Texturen des Hallenbodens
   --------------------------------------------------------- */
const PX = 64; // Pixel pro Meter
function hallToCanvas(x, z, s = 1) { return [(x - HALL.x0) * PX * s, (z - HALL.z0) * PX * s]; }

function drawDirtBase(W, Hh) {
  const c = document.createElement('canvas'); c.width = W; c.height = Hh;
  const g = c.getContext('2d');
  const r = rng(7);
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, Hh);
  // allgemeiner Grauschleier
  g.fillStyle = "rgba(146,134,118,0.26)"; g.fillRect(0, 0, W, Hh);
  // fleckiger Staub
  for (let i = 0; i < 170; i++) {
    const x = r() * W, y = r() * Hh, rad = 30 + r() * 170, a = 0.04 + r() * 0.1;
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, `rgba(118,108,96,${a})`); gr.addColorStop(1, 'rgba(118,108,96,0)');
    g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  // Staub an den Wänden
  const edge = (x, y, w, h, x2, y2) => {
    const gr = g.createLinearGradient(x, y, x2, y2);
    gr.addColorStop(0, 'rgba(110,100,88,0.22)'); gr.addColorStop(1, 'rgba(110,100,88,0)');
    g.fillStyle = gr; g.fillRect(x, y, w, h);
  };
  edge(0, 0, 60, Hh, 60, 0); edge(W - 60, 0, 60, Hh, W - 60, 0);
  // (gegen Wandrichtung invertiert)
  { const gr = g.createLinearGradient(W, 0, W - 60, 0); gr.addColorStop(0, 'rgba(110,100,88,0.22)'); gr.addColorStop(1, 'rgba(110,100,88,0)'); g.fillStyle = gr; g.fillRect(W - 60, 0, 60, Hh); }
  edge(0, 0, W, 60, 0, 60);
  { const gr = g.createLinearGradient(0, Hh, 0, Hh - 60); gr.addColorStop(0, 'rgba(110,100,88,0.22)'); gr.addColorStop(1, 'rgba(110,100,88,0)'); g.fillStyle = gr; g.fillRect(0, Hh - 60, W, 60); }
  // Fußspuren entlang von Laufwegen
  const walk = (p0, p1, p2, p3, alpha) => {
    const P = (t) => {
      const u = 1 - t;
      return [u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
              u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]];
    };
    let left = true, last = P(0), acc = 0;
    for (let t = 0; t <= 1; t += 0.002) {
      const q = P(t), d = Math.hypot(q[0] - last[0], q[1] - last[1]);
      acc += d;
      if (acc > 0.36 * PX) {
        acc = 0;
        const ang = Math.atan2(q[1] - last[1], q[0] - last[0]);
        const off = (left ? -1 : 1) * 0.09 * PX;
        const x = q[0] + Math.cos(ang + Math.PI / 2) * off, y = q[1] + Math.sin(ang + Math.PI / 2) * off;
        const a = alpha * (0.5 + r() * 0.6);
        g.save(); g.translate(x, y); g.rotate(ang);
        g.fillStyle = `rgba(88,80,72,${a})`;
        g.beginPath(); g.ellipse(0.04 * PX, 0, 0.095 * PX, 0.045 * PX, 0, 0, Math.PI * 2); g.fill();
        g.beginPath(); g.ellipse(-0.1 * PX, 0, 0.045 * PX, 0.04 * PX, 0, 0, Math.PI * 2); g.fill();
        g.restore();
        left = !left;
      }
      last = q;
    }
  };
  const m = (x, z) => hallToCanvas(x, z);
  walk(m(-15.5, 7), m(-10, 4), m(-6, 0), m(-4.5, -2.6), 0.2);
  walk(m(-15.5, 2), m(-9, 6), m(-2, 9), m(5.5, 1.5), 0.17);
  walk(m(5.8, 4.5), m(0, 4), m(-3, -1), m(-4, -2.6), 0.2);
  walk(m(5.8, -0.5), m(1, 1), m(-5, 2.5), m(-15.5, 0.5), 0.15);
  walk(m(-2.3, -3.8), m(-3, 2), m(-8, 7.5), m(-13, 9.3), 0.16);
  walk(m(2.5, -3.9), m(2, 1), m(3, 6), m(1, 9.6), 0.14);
  // Rollspuren (Trolley)
  g.strokeStyle = 'rgba(90,84,76,0.07)'; g.lineWidth = 3;
  for (const off of [-0.25, 0.25]) {
    const a = m(-14, 3 + off), b = m(-6, 7 + off), c2 = m(2, -1 + off), d = m(5.5, 6 + off);
    g.beginPath(); g.moveTo(a[0], a[1]); g.bezierCurveTo(b[0], b[1], c2[0], c2[1], d[0], d[1]); g.stroke();
  }
  // Schlieren / Kratzer
  for (let i = 0; i < 70; i++) {
    const x = r() * W, y = r() * Hh, l = 10 + r() * 40, a = r() * Math.PI;
    g.strokeStyle = `rgba(70,64,58,${0.08 + r() * 0.14})`; g.lineWidth = 1 + r() * 2.5; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + 6, y + Math.sin(a) * l * 0.5 - 6, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
  // eingetrocknete Flecken
  for (let i = 0; i < 26; i++) {
    const x = r() * W, y = r() * Hh, rad = 8 + r() * 22;
    const gr = g.createRadialGradient(x, y, rad * 0.4, x, y, rad);
    gr.addColorStop(0, 'rgba(120,108,92,0.06)'); gr.addColorStop(0.85, 'rgba(105,95,82,0.16)'); gr.addColorStop(1, 'rgba(105,95,82,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
  }
  // Krümel
  for (let i = 0; i < 900; i++) {
    g.fillStyle = `rgba(80,72,64,${0.08 + r() * 0.25})`;
    g.beginPath(); g.arc(r() * W, r() * Hh, 0.6 + r() * 1.8, 0, Math.PI * 2); g.fill();
  }
  return c;
}

/* ---------------------------------------------------------
   Haupt-Szene
   --------------------------------------------------------- */
export function initCleanScene(sectionEl) {
  if (!sectionEl) return null;
  const sticky = sectionEl.querySelector('.clean3d-sticky') || sectionEl;
  let canvas = sectionEl.querySelector('.clean3d-canvas');
  if (!canvas) { canvas = document.createElement('canvas'); canvas.className = 'clean3d-canvas'; sticky.appendChild(canvas); }
  let uiRoot = sectionEl.querySelector('.clean3d-ui');
  if (!uiRoot) { uiRoot = document.createElement('div'); uiRoot.className = 'clean3d-ui'; sticky.appendChild(uiRoot); }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: !window.matchMedia("(max-width: 760px)").matches, powerPreference: 'high-performance' });
  } catch (e) { console.warn('WebGL nicht verfügbar', e); return null; }
  setupRenderer(renderer);
  renderer.setPixelRatio(window.matchMedia("(max-width: 760px)").matches ? 1 : Math.min(window.devicePixelRatio || 1, 1.25));

  const scene = new THREE.Scene();
  const bgA = new THREE.Color(COL.bg), bgB = new THREE.Color(0xe1e8ef);
  scene.background = bgA.clone();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  const M = makeMats();
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 400);

  // Licht
  const hemi = new THREE.HemisphereLight(0xffffff, 0xd3dae2, 1.25);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff7ee, 2.6);
  const sunDir = new THREE.Vector3(0.55, 0.7, 0.46).normalize();
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.025;
  sun.shadow.radius = 4;
  sun.shadow.camera.near = 1; sun.shadow.camera.far = 140;
  scene.add(sun, sun.target);

  // Boden außen: nur Schatten
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.ShadowMaterial({ color: 0x1c2a38, opacity: 0.1 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.5; ground.receiveShadow = true;
  scene.add(ground);
  blob(scene, 0, 0, 40, 28, 0.12, -0.495);

  const root = new THREE.Group();
  scene.add(root);
  buildBuilding(root, M);

  // Hallenboden mit Schmutz- und Rauheitskarte
  const route = buildRoute();
  const DW = HALL.w * PX, DH = HALL.d * PX;
  const dirtBase = drawDirtBase(DW, DH);
  const dc = document.createElement('canvas'); dc.width = DW; dc.height = DH;
  const dctx = dc.getContext('2d');
  const RS = 0.25;
  const rcv = document.createElement('canvas'); rcv.width = DW * RS; rcv.height = DH * RS;
  const rctx = rcv.getContext('2d');
  const dirtTex = new THREE.CanvasTexture(dc);
  dirtTex.colorSpace = THREE.SRGBColorSpace;
  dirtTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const roughTex = new THREE.CanvasTexture(rcv);
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0xf4f6f8, map: dirtTex, roughnessMap: roughTex, roughness: 1, metalness: 0, envMapIntensity: 1.05,
  });
  const hallFloor = mesh(root, new THREE.PlaneGeometry(HALL.w, HALL.d), floorMat, HALL.x0 + HALL.w / 2, 0.003, HALL.z0 + HALL.d / 2, false, true);
  hallFloor.rotation.x = -Math.PI / 2;

  const tracePath = (ctx, d0, d1, s) => {
    const { pts, cum, idx, sample } = route;
    const i0 = idx(d0), i1 = idx(d1);
    const a = sample(d0), b = sample(d1);
    ctx.beginPath();
    let q = hallToCanvas(a.x, a.z, s); ctx.moveTo(q[0], q[1]);
    for (let i = i0 + 1; i <= i1; i++) { q = hallToCanvas(pts[i][0], pts[i][1], s); ctx.lineTo(q[0], q[1]); }
    q = hallToCanvas(b.x, b.z, s); ctx.lineTo(q[0], q[1]);
    void cum;
  };
  const BRUSH = 1.45;
  const ROUGH_DIRTY = 196, ROUGH_CLEAN = 92, ROUGH_LANE = 66, ROUGH_WET = 14;
  let lastPaint = { d: -1, w: -1 };
  function paint(dClean, wet) {
    if (Math.abs(dClean - lastPaint.d) < 0.18 && Math.abs(wet - lastPaint.w) < 0.08 && !(dClean <= 0.02 && lastPaint.d > 0.02)) return;
    lastPaint = { d: dClean, w: wet };
    dctx.globalCompositeOperation = 'source-over'; dctx.globalAlpha = 1;
    dctx.drawImage(dirtBase, 0, 0);
    rctx.globalAlpha = 1;
    rctx.fillStyle = `rgb(${ROUGH_DIRTY},${ROUGH_DIRTY},${ROUGH_DIRTY})`;
    rctx.fillRect(0, 0, rcv.width, rcv.height);
    if (dClean > 0.02) {
      dctx.lineCap = rctx.lineCap = 'round';
      dctx.lineJoin = rctx.lineJoin = 'round';
      for (const [f, a] of [[1.22, 0.22], [1.1, 0.35], [1.0, 0.6], [0.88, 1]]) {
        dctx.strokeStyle = `rgba(255,255,255,${a})`;
        dctx.lineWidth = BRUSH * f * PX;
        tracePath(dctx, 0, dClean, 1); dctx.stroke();
      }
      rctx.strokeStyle = `rgb(${ROUGH_CLEAN},${ROUGH_CLEAN},${ROUGH_CLEAN})`;
      rctx.lineWidth = BRUSH * 1.0 * PX * RS;
      tracePath(rctx, 0, dClean, RS); rctx.stroke();
      rctx.strokeStyle = `rgb(${ROUGH_LANE},${ROUGH_LANE},${ROUGH_LANE})`;
      rctx.lineWidth = BRUSH * 0.42 * PX * RS;
      tracePath(rctx, 0, dClean, RS); rctx.stroke();
      // nasse Spur hinter dem Saugbalken
      if (wet > 0.01) {
        const tail = Math.max(0, dClean - 5.5);
        const A = route.sample(tail), Bp = route.sample(dClean);
        const a1 = hallToCanvas(A.x, A.z), b1 = hallToCanvas(Bp.x, Bp.z);
        const g1 = dctx.createLinearGradient(a1[0], a1[1], b1[0], b1[1]);
        g1.addColorStop(0, 'rgba(96,122,150,0)'); g1.addColorStop(1, `rgba(92,124,158,${0.2 * wet})`);
        dctx.strokeStyle = g1; dctx.lineWidth = BRUSH * 0.95 * PX;
        tracePath(dctx, tail, dClean, 1); dctx.stroke();
        const a2 = hallToCanvas(A.x, A.z, RS), b2 = hallToCanvas(Bp.x, Bp.z, RS);
        const g2 = rctx.createLinearGradient(a2[0], a2[1], b2[0], b2[1]);
        g2.addColorStop(0, `rgba(${ROUGH_WET},${ROUGH_WET},${ROUGH_WET},0)`);
        g2.addColorStop(0.5, `rgba(${ROUGH_WET},${ROUGH_WET},${ROUGH_WET},${0.75 * wet})`);
        g2.addColorStop(1, `rgba(${ROUGH_WET},${ROUGH_WET},${ROUGH_WET},${wet})`);
        rctx.strokeStyle = g2; rctx.lineWidth = BRUSH * 0.95 * PX * RS;
        tracePath(rctx, tail, dClean, RS); rctx.stroke();
      }
    }
    dirtTex.needsUpdate = true;
    roughTex.needsUpdate = true;
  }

  // Maschine
  const machine = makeScrubber(M);
  root.add(machine.group);

  // Routenlinie (Band + Glow)
  const ribbon = (width, mat, y) => {
    const step = 3; // jeder 3. Punkt (~0.3 m)
    const P = route.pts.filter((_, i) => i % step === 0 || i === route.pts.length - 1);
    const pos = [], uv = [], ind = [], dists = [];
    for (let i = 0; i < P.length; i++) {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)];
      let dx = b[0] - a[0], dz = b[1] - a[1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      const nx = -dz * width / 2, nz = dx * width / 2;
      pos.push(P[i][0] + nx, y, P[i][1] + nz, P[i][0] - nx, y, P[i][1] - nz);
      uv.push(0, i / P.length, 1, i / P.length);
      if (i < P.length - 1) { const k = i * 2; ind.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(ind);
    const m = new THREE.Mesh(geo, mat);
    m.renderOrder = 3; m.frustumCulled = false;
    root.add(m);
    return { mesh: m, segs: P.length - 1 };
  };
  const bandTex = (() => {
    const c = document.createElement('canvas'); c.width = 64; c.height = 4;
    const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 64, 0);
    gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 4);
    return new THREE.CanvasTexture(c);
  })();
  const routeGlow = ribbon(0.75, new THREE.MeshBasicMaterial({ color: COL.blue, alphaMap: bandTex, transparent: true, opacity: 0, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }), 0.03);
  const routeCore = ribbon(0.17, new THREE.MeshBasicMaterial({ color: 0x6ea3dc, transparent: true, opacity: 0, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }), 0.035);

  /* ---------- UI ---------- */
  uiRoot.innerHTML = `
    <div class="c3-cap" data-a="0.015" data-b="0.19">
      <div class="c3-cap-eyebrow">01 — Vorbereitung</div>
      <h3 class="c3-cap-title">Präzision beginnt<br>am Boden.</h3>
      <p class="c3-cap-text">Unsere Scheuersaugautomaten arbeiten leise, sensorgesteuert und mit exakt dosiertem Wasser.</p>
    </div>
    <div class="c3-cap" data-a="0.24" data-b="0.52">
      <div class="c3-cap-eyebrow">02 — Nassreinigung</div>
      <h3 class="c3-cap-title">Bahn für Bahn.<br>Streifenfrei.</h3>
      <p class="c3-cap-text">Bürsten lösen den Schmutz, der Saugbalken nimmt ihn sofort auf – der Boden ist nach Minuten trocken.</p>
    </div>
    <div class="c3-cap" data-a="0.57" data-b="0.79">
      <div class="c3-cap-eyebrow">03 — Flächendeckung</div>
      <h3 class="c3-cap-title">Jeder Quadratmeter<br>erfasst.</h3>
      <p class="c3-cap-text">Die Route wird lückenlos aufgezeichnet. Du siehst, was gereinigt wurde – nicht nur, dass gereinigt wurde.</p>
    </div>
    <div class="c3-progress"><i></i></div>
    <div class="c3-dash">
      <div class="c3-panel c3-head"><span class="dot"></span>Live-Reinigungsbericht <small>Etage 3 · Empfangshalle</small></div>
      <div class="c3-panel c3-gauge">
        <svg viewBox="0 0 120 120" aria-hidden="true">
          <circle class="trk" cx="60" cy="60" r="50" fill="none" stroke-width="8"/>
          <circle class="val" cx="60" cy="60" r="50" fill="none" stroke-width="8" stroke-linecap="round"
            transform="rotate(-90 60 60)" stroke-dasharray="314.16" stroke-dashoffset="314.16"/>
        </svg>
        <div class="c3-gauge-num"><span class="n">0</span> m²<small>von 1.240 m²</small></div>
        <div class="c3-gauge-label">Fläche gereinigt</div>
      </div>
      <div class="c3-panel c3-badge"><span class="ck">✓</span><div>Qualitäts-Check<small>bestanden · 98,6 %</small></div></div>
      <div class="c3-panel c3-stats">
        <div><span>Dauer</span><b>2:14 h</b></div>
        <div><span>Bahnen</span><b>9 / 9</b></div>
        <div><span>Wasser</span><b>38 l</b></div>
      </div>
      <div class="c3-chips">
        <span class="c3-chip"><i></i>Nassreinigung aktiv</span>
        <span class="c3-chip"><i></i>Desinfektion aktiv</span>
        <span class="c3-chip"><i></i>Öko-Reinigungsmittel</span>
      </div>
    </div>
    <div class="c3-wp">1</div><div class="c3-wp">2</div><div class="c3-wp is-end">3</div>`;
  const caps = [...uiRoot.querySelectorAll('.c3-cap')].map(el => ({ el, a: +el.dataset.a, b: +el.dataset.b }));
  const progI = uiRoot.querySelector('.c3-progress i');
  const dash = uiRoot.querySelector('.c3-dash');
  const dashParts = [...dash.querySelectorAll(':scope > .c3-panel')];
  const chips = [...dash.querySelectorAll('.c3-chip')];
  const chipsWrap = dash.querySelector('.c3-chips');
  const gaugeVal = dash.querySelector('.c3-gauge .val');
  const gaugeNum = dash.querySelector('.c3-gauge-num .n');
  const wps = [...uiRoot.querySelectorAll('.c3-wp')];
  const wpD = [0.0, route.L * 0.5, route.L - 1.6];
  const wpPos = wpD.map(d => { const s = route.sample(d); return new THREE.Vector3(s.x, 0.05, s.z); });
  // Wegpunkt 2: Ende der 5. Bahn
  {
    const laneEnd = 4 * (route.laneLen + Math.PI * 0.65) + route.laneLen + 0.4;
    wpD[1] = laneEnd; const s = route.sample(laneEnd); wpPos[1].set(s.x, 0.05, s.z);
  }

  /* ---------- Zeitachse ---------- */
  const D0 = 0.95, D1 = 16.6;
  const machineD = p => {
    if (p < 0.17) return D0;
    if (p < 0.55) return D0 + D1 * eSine(range(p, 0.17, 0.55));
    return D0 + D1 + (route.L - 0.35 - D0 - D1) * eSine(range(p, 0.55, 0.8));
  };
  const SQUEEGEE = 0.78;

  let W = 1, Hh = 1, aspect = 1;
  const tmpV = new THREE.Vector3();
  const T = new THREE.Vector3();
  const M55 = (() => { const s = route.sample(machineD(0.55)); return new THREE.Vector3(s.x, 0, s.z); })();
  const CENTER = new THREE.Vector3(0, 0, 0);

  function cameraFor(p, mPos) {
    const portrait = aspect < 0.9;
    const fov0 = portrait ? 52 : 36, fovEnd = portrait ? 30 : 22;
    const thEnd = portrait ? 90 : 0;
    const half = Math.tan((fovEnd * DEG) / 2);
    const hx = portrait ? 12.2 : 17.6, hz = portrait ? 17.6 : 12.2; // Bildschirm-x / -y Halbausdehnung
    const Dfit = Math.max(hz / half, hx / (half * aspect)) * 1.12;
    let D, phi, theta, fov;
    if (p < 0.2) {
      const u = eo(range(p, 0, 0.2));
      T.set(mPos.x, 0.5, mPos.z);
      D = lerp(4.1, 3.4, u); phi = lerp(77, 75, u); theta = lerp(52, 62, u); fov = fov0;
    } else if (p < 0.55) {
      const u = eio(range(p, 0.2, 0.55));
      T.set(mPos.x, lerp(0.5, 0, u), mPos.z);
      D = 3.4 * Math.pow(12 / 3.4, u); phi = lerp(75, 7, u); theta = lerp(62, thEnd, u); fov = fov0;
    } else {
      const u = eio(range(p, 0.55, 0.8));
      T.copy(M55).lerp(CENTER, u);
      D = 12 * Math.pow(Dfit / 12, u); phi = lerp(7, 0.15, u); theta = thEnd; fov = lerp(fov0, fovEnd, u);
      if (p > 0.8) D *= lerp(1, 0.97, eo(range(p, 0.8, 1)));
    }
    camera.fov = fov;
    camera.updateProjectionMatrix();
    const ph = phi * DEG, th = theta * DEG;
    camera.position.set(T.x + D * Math.sin(ph) * Math.sin(th), T.y + D * Math.cos(ph), T.z + D * Math.sin(ph) * Math.cos(th));
    camera.lookAt(T);
    // Schattenkamera mitführen
    const halfS = p < 0.2 ? 7 : p < 0.55 ? lerp(7, 13, range(p, 0.2, 0.55)) : lerp(13, 24, range(p, 0.55, 0.8));
    const sc = sun.shadow.camera;
    sc.left = -halfS; sc.right = halfS; sc.top = halfS; sc.bottom = -halfS;
    sc.updateProjectionMatrix();
    const tx = p < 0.55 ? T.x : lerp(M55.x, 0, range(p, 0.55, 0.8));
    const tz = p < 0.55 ? T.z : lerp(M55.z, 0, range(p, 0.55, 0.8));
    sun.target.position.set(tx, 0, tz);
    sun.position.set(tx, 0, tz).addScaledVector(sunDir, 60);
  }

  function cardScale() { return aspect < 0.9 ? 0.92 : 0.8; }

  /* ---------- Frame ---------- */
  const reduce = reducedMotion();
  let pSmooth = reduce ? 1 : 0, pTarget = 0, last = performance.now(), visible = true, raf = 0;

  function readProgress() {
    const r = sectionEl.getBoundingClientRect();
    const total = r.height - window.innerHeight;
    return total > 0 ? clamp(-r.top / total) : 0;
  }

  function update(p) {
    // Maschine
    const d = machineD(p);
    const s = route.sample(d);
    machine.group.position.set(s.x, 0, s.z);
    machine.group.rotation.y = s.yaw;
    const moving = p > 0.17 && p < 0.8;
    machine.group.position.y = moving ? Math.sin(performance.now() * 0.03) * 0.0015 : 0;
    const glowOn = 0.55 + 0.45 * range(p, 0.05, 0.16);
    machine.glows.forEach(g => (g.material.opacity = 0.4 * glowOn * (1 - range(p, 0.5, 0.6))));

    // Reinigung
    const dClean = Math.max(0, d - SQUEEGEE);
    const wet = 1 - range(p, 0.8, 0.92);
    paint(dClean, wet);

    // Kamera
    tmpV.set(s.x, 0, s.z);
    cameraFor(p, tmpV);

    // Route
    const rp = eio(range(p, 0.8, 0.95));
    routeCore.mesh.material.opacity = 0.95 * range(p, 0.8, 0.83);
    routeGlow.mesh.material.opacity = 0.32 * range(p, 0.8, 0.85);
    routeCore.mesh.geometry.setDrawRange(0, Math.floor(routeCore.segs * rp) * 6);
    routeGlow.mesh.geometry.setDrawRange(0, Math.floor(routeGlow.segs * rp) * 6);

    // Karte
    const k = eio(range(p, 0.8, 0.92));
    const sc = lerp(1, cardScale(), k);
    canvas.style.transform = k > 0 ? `scale(${sc})` : '';
    canvas.style.borderRadius = k > 0 ? `${(28 * k) / sc}px` : '';
    canvas.style.boxShadow = k > 0 ? `0 ${40 * k}px ${90 * k}px -${40 * k}px rgba(18,38,58,${0.38 * k}), 0 0 0 ${1 / sc}px rgba(255,255,255,${0.7 * k})` : '';
    scene.background.copy(bgA).lerp(bgB, k);
    const cw = W * sc, ch = Hh * sc;
    dash.style.left = `${(W - cw) / 2}px`; dash.style.top = `${(Hh - ch) / 2}px`;
    dash.style.width = `${cw}px`; dash.style.height = `${ch}px`;
    dashParts.forEach((el, i) => {
      const o = eo(range(p, 0.86 + i * 0.015, 0.9 + i * 0.015));
      el.style.opacity = o; el.style.transform = `translateY(${(1 - o) * 14}px)`;
    });
    chipsWrap.style.opacity = 1;
    chips.forEach((el, i) => {
      const o = eo(range(p, 0.9 + i * 0.02, 0.93 + i * 0.02));
      el.style.opacity = o; el.style.transform = `translateY(${(1 - o) * 12}px)`;
    });
    const area = eio(range(p, 0.86, 0.97));
    gaugeVal.setAttribute('stroke-dashoffset', (314.16 * (1 - area)).toFixed(2));
    gaugeNum.textContent = Math.round(1240 * area).toLocaleString('de-DE');

    // Kapitel
    caps.forEach(c => {
      const o = reduce ? 0 : Math.min(range(p, c.a, c.a + 0.04), 1 - range(p, c.b - 0.04, c.b));
      c.el.style.opacity = o;
      c.el.style.transform = `translateY(${(1 - o) * 18}px)`;
    });
    progI.style.transform = `scaleY(${p})`;
    progI.parentElement.style.opacity = 1 - k;

    // Wegpunkte projizieren
    camera.updateMatrixWorld();
    const routeD = rp * route.L;
    wps.forEach((el, i) => {
      tmpV.copy(wpPos[i]).project(camera);
      const x = W / 2 + tmpV.x * 0.5 * W * sc, y = Hh / 2 - tmpV.y * 0.5 * Hh * sc;
      const o = p > 0.8 ? range(routeD - wpD[i], 0, 1.5) : 0;
      el.style.opacity = o;
      el.style.transform = `translate(${x}px,${y}px) scale(${0.6 + 0.4 * o})`;
    });
  }

  function render() { renderer.render(scene, camera); }
  let lastDrawnP = -1;

  function resize() {
    W = sticky.clientWidth || window.innerWidth;
    Hh = sticky.clientHeight || window.innerHeight;
    aspect = W / Hh;
    renderer.setSize(W, Hh, false);
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    update(pSmooth); render(); lastDrawnP = pSmooth;
  }

  function tick(now) {
    raf = 0;
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    pTarget = reduce ? 1 : readProgress();
    pSmooth += (pTarget - pSmooth) * (1 - Math.exp(-dt * 10));
    if (Math.abs(pTarget - pSmooth) < 0.0001) pSmooth = pTarget;
    if (pSmooth !== lastDrawnP) { update(pSmooth); render(); lastDrawnP = pSmooth; }
    if (visible && !reduce) raf = requestAnimationFrame(tick);
  }
  function start() { if (!raf && !reduce) { last = performance.now(); raf = requestAnimationFrame(tick); } }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; }

  new ResizeObserver(resize).observe(sticky);
  window.addEventListener('resize', resize);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(es => {
      visible = es[0].isIntersecting;
      if (visible) start(); else stop();
    }, { rootMargin: '120px 0px' }).observe(sectionEl);
  }
  resize();
  if (reduce) { pSmooth = 1; update(1); render(); }
  else { pSmooth = readProgress(); start(); }

  return { renderer, scene, camera, setProgress: v => { pSmooth = pTarget = v; update(v); render(); } };
}

/* =========================================================
   Leistungs-Karten
   ========================================================= */
function cardBase(env) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(COL.bg);
  scene.environment = env;
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd0d8e0, 1.2));
  const sun = new THREE.DirectionalLight(0xfff7ee, 2.5);
  sun.position.set(3.2, 6, 4.2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02; sun.shadow.radius = 5;
  Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 0.5, far: 20 });
  scene.add(sun);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ color: 0x1c2a38, opacity: 0.14 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true;
  scene.add(ground);
  const camera = new THREE.PerspectiveCamera(28, 0.8, 0.1, 60);
  return { scene, camera };
}
function star4(size = 0.1) {
  const s = new THREE.Shape();
  const o = size, i = size * 0.22;
  s.moveTo(0, o);
  s.quadraticCurveTo(i * 0.3, i * 0.3, o, 0);
  s.quadraticCurveTo(i * 0.3, -i * 0.3, 0, -o);
  s.quadraticCurveTo(-i * 0.3, -i * 0.3, -o, 0);
  s.quadraticCurveTo(-i * 0.3, i * 0.3, 0, o);
  return new THREE.ShapeGeometry(s, 8);
}
function orientCyl(m, a, b) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  m.position.copy(a).addScaledVector(dir, 0.5);
  m.scale.set(1, len, 1);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
}

function buildOfficeCard(env) {
  const { scene, camera } = cardBase(env);
  const M = makeMats();
  const desk = makeDesk(M); desk.position.set(0, 0, -0.55); scene.add(desk);
  const chair = makeChair(M); chair.position.set(0.25, 0, 0.12); chair.rotation.y = Math.PI + 0.45; scene.add(chair);
  const plant = makePlant(M, 0.95, 5); plant.position.set(-1.05, 0, -0.65); scene.add(plant);
  blob(scene, 0, -0.55, 1.9, 1.1, 0.22); blob(scene, -1.05, -0.65, 0.7, 0.7, 0.3);
  // Eimer mit Presse
  const bucket = new THREE.Group();
  cyl(bucket, M.clay, 0.2, 0.16, 0.32, 0, 0.04, 0, 40);
  const rim = mesh(bucket, new THREE.TorusGeometry(0.2, 0.012, 8, 40), M.clay2, 0, 0.36, 0); rim.rotation.x = Math.PI / 2;
  box(bucket, M.blue, 0.22, 0.1, 0.16, 0, 0.34, -0.06, 0.03);
  for (const [x, z] of [[-0.12, -0.12], [0.12, -0.12], [-0.12, 0.12], [0.12, 0.12]]) cyl(bucket, M.slate, 0.025, 0.025, 0.04, x, 0, z, 12);
  bucket.position.set(1.0, 0, 0.45); bucket.rotation.y = -0.4; scene.add(bucket);
  blob(scene, 1.0, 0.45, 0.7, 0.7, 0.3);
  // Mopp
  const mopHead = new THREE.Group();
  box(mopHead, M.slate, 0.46, 0.025, 0.13, 0, 0, 0, 0.012);
  box(mopHead, M.clay2, 0.42, 0.025, 0.1, 0, 0.025, 0, 0.01);
  cyl(mopHead, M.clay2, 0.025, 0.025, 0.04, 0, 0.045, 0, 12);
  scene.add(mopHead);
  const handle = mesh(scene, new THREE.CylinderGeometry(0.014, 0.014, 1, 12), M.clay);
  // nasse Glanzfläche
  const wetC = document.createElement('canvas'); wetC.width = wetC.height = 256;
  const wg = wetC.getContext('2d');
  const wetTex = new THREE.CanvasTexture(wetC);
  const wet = mesh(scene, new THREE.PlaneGeometry(2.6, 1.3), new THREE.MeshStandardMaterial({
    color: 0xd3e0ee, roughness: 0.04, metalness: 0, transparent: true, opacity: 0, alphaMap: wetTex, envMapIntensity: 1.6, depthWrite: false,
  }), -0.15, 0.004, 0.9, false, true);
  wet.rotation.x = -Math.PI / 2;
  let lastU = -1;
  const sparkles = [];
  const sGeo = star4(0.07);
  for (let i = 0; i < 3; i++) {
    const s = new THREE.Mesh(sGeo, new THREE.MeshBasicMaterial({ color: i % 2 ? 0xffffff : COL.blue, toneMapped: false, transparent: true }));
    s.position.set(-0.7 + i * 0.45, 0.12 + (i % 2) * 0.08, 0.95 + (i % 2) * 0.12);
    s.scale.setScalar(0.001); scene.add(s); sparkles.push(s);
  }
  const mopPos = u => new THREE.Vector3(-0.15 + 0.6 * Math.sin(u * Math.PI * 2 * 1.25 - Math.PI / 2), 0.018, 0.9 + 0.16 * Math.sin(u * Math.PI * 5));
  return {
    scene, camera,
    view: { target: new THREE.Vector3(0.0, 0.5, 0.2), D: 7.2, phi: 62, theta: 34 },
    update(t, hv, a) {
      const u = a;
      const p = mopPos(u);
      mopHead.position.copy(p);
      const p2 = mopPos(Math.min(1, u + 0.01));
      mopHead.rotation.y = Math.atan2(p2.x - p.x, p2.z - p.z) * 0.15 + 0.1;
      const top = new THREE.Vector3(p.x + 0.28, 1.25, p.z + 0.38);
      orientCyl(handle, new THREE.Vector3(p.x, 0.06, p.z), top);
      // Wischspur
      if (Math.abs(u - lastU) > 0.004) {
        lastU = u;
        wg.fillStyle = '#000'; wg.fillRect(0, 0, 256, 256);
        if (u > 0.002) {
          wg.lineCap = wg.lineJoin = 'round';
          for (const [w, al] of [[34, 0.3], [26, 0.6], [19, 0.9]]) {
            wg.strokeStyle = `rgba(255,255,255,${al})`; wg.lineWidth = w; wg.beginPath();
            for (let k = 0; k <= 60; k++) {
              const q = mopPos((k / 60) * u);
              const x = ((q.x + 0.15) / 2.6 + 0.5) * 256, y = ((q.z - 0.9) / 1.3 + 0.5) * 256;
              k ? wg.lineTo(x, y) : wg.moveTo(x, y);
            }
            wg.stroke();
          }
        }
        wetTex.needsUpdate = true;
      }
      wet.material.opacity = 0.7 * clamp(a * 4);
      sparkles.forEach((s, i) => {
        const f = clamp((t * 0.9 + i * 0.33) % 1 * 1.6);
        const sc = hv * Math.max(0, Math.sin(Math.PI * f)) * (a > 0.3 ? 1 : 0);
        s.scale.setScalar(Math.max(0.001, sc));
        s.quaternion.copy(camera.quaternion);
        s.rotateZ(t * 1.5 + i);
      });
    },
  };
}

function buildWindowCard(env) {
  const { scene, camera } = cardBase(env);
  const M = makeMats();
  const ow = 1.5, oh = 1.6, sill = 0.55, wallW = 2.7, wallH = 2.5, wt = 0.2;
  const g = new THREE.Group(); scene.add(g);
  box(g, M.clay, (wallW - ow) / 2, wallH, wt, -(ow / 2 + (wallW - ow) / 4), 0, 0, 0.02);
  box(g, M.clay, (wallW - ow) / 2, wallH, wt, ow / 2 + (wallW - ow) / 4, 0, 0, 0.02);
  box(g, M.clay, ow, sill, wt, 0, 0, 0, 0.01);
  box(g, M.clay, ow, wallH - sill - oh, wt, 0, sill + oh, 0, 0.01);
  // Fensterrahmen
  const f = 0.06, fd = 0.09;
  box(g, M.clay2, ow, f, fd, 0, sill, 0);
  box(g, M.clay2, ow, f, fd, 0, sill + oh - f, 0);
  box(g, M.clay2, f, oh, fd, -ow / 2 + f / 2, sill, 0);
  box(g, M.clay2, f, oh, fd, ow / 2 - f / 2, sill, 0);
  box(g, M.clay, ow + 0.2, 0.04, 0.24, 0, sill - 0.02, 0.12, 0.015); // Fensterbank
  const gw = ow - 2 * f, gh = oh - 2 * f, gy = sill + oh / 2;
  const glass = mesh(g, new THREE.PlaneGeometry(gw, gh), new THREE.MeshStandardMaterial({
    color: 0xd4e3f1, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.35, envMapIntensity: 1.4, depthWrite: false,
  }), 0, gy, 0.03, false, false);
  void glass;
  // Schmutz auf dem Glas
  const CW = 256, CH = Math.round(256 * gh / gw);
  const base = document.createElement('canvas'); base.width = CW; base.height = CH;
  { const b = base.getContext('2d'); const r = rng(5);
    b.fillStyle = "rgba(150,148,140,0.14)"; b.fillRect(0, 0, CW, CH);
    for (let i = 0; i < 60; i++) { const x = r() * CW, y = r() * CH, rad = 10 + r() * 40; const gr = b.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, `rgba(128,124,116,${0.06 + r() * 0.14})`); gr.addColorStop(1, "rgba(128,124,116,0)"); b.fillStyle = gr; b.fillRect(x - rad, y - rad, rad * 2, rad * 2); }
    for (let i = 0; i < 40; i++) { const x = r() * CW, y = r() * CH * 0.7; b.strokeStyle = `rgba(120,116,108,${0.1 + r() * 0.16})`; b.lineWidth = 1 + r() * 2; b.beginPath(); b.moveTo(x, y); b.lineTo(x + (r() - 0.5) * 4, y + 20 + r() * 50); b.stroke(); }
    for (let i = 0; i < 120; i++) { b.fillStyle = `rgba(115,110,102,${0.12 + r() * 0.22})`; b.beginPath(); b.arc(r() * CW, r() * CH, 0.8 + r() * 2.4, 0, Math.PI * 2); b.fill(); }
  }
  const dcv = document.createElement('canvas'); dcv.width = CW; dcv.height = CH;
  const dg = dcv.getContext('2d');
  const dTex = new THREE.CanvasTexture(dcv); dTex.colorSpace = THREE.SRGBColorSpace;
  const dirt = mesh(g, new THREE.PlaneGeometry(gw, gh), new THREE.MeshStandardMaterial({
    map: dTex, transparent: true, roughness: 0.9, depthWrite: false,
  }), 0, gy, 0.034, false, false);
  // S-Bahn des Abziehers (Glas-Koordinaten)
  const R = 0.25, xl = -0.42, xr = 0.42, rows = [gy + 0.5, gy, gy - 0.5];
  const path = [];
  const line = (x1, y1, x2, y2) => { for (let i = path.length ? 1 : 0; i <= 24; i++) path.push([lerp(x1, x2, i / 24), lerp(y1, y2, i / 24)]); };
  const arc = (cx, cy, dir) => { for (let i = 1; i <= 16; i++) { const a = (i / 16) * Math.PI; path.push([cx + dir * R * Math.sin(a), cy + R * Math.cos(a)]); } };
  line(-gw / 2 - 0.05, rows[0], xr, rows[0]); arc(xr, rows[0] - R, 1);
  line(xr, rows[1], xl, rows[1]); arc(xl, rows[1] - R, -1);
  line(xl, rows[2], gw / 2 + 0.05, rows[2]);
  const cum = [0]; for (let i = 1; i < path.length; i++) cum.push(cum[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
  const L = cum[cum.length - 1];
  const at = d => { let i = 0; while (i < cum.length - 2 && cum[i + 1] < d) i++; const t = clamp((d - cum[i]) / (cum[i + 1] - cum[i])); return { x: lerp(path[i][0], path[i + 1][0], t), y: lerp(path[i][1], path[i + 1][1], t), a: Math.atan2(path[i + 1][1] - path[i][1], path[i + 1][0] - path[i][0]), i }; };
  const toC = (x, y) => [(x / gw + 0.5) * CW, (1 - (y - (gy - gh / 2)) / gh) * CH];
  let lastD = -1;
  const paint = d => {
    if (Math.abs(d - lastD) < 0.003) return; lastD = d;
    dg.globalCompositeOperation = 'source-over'; dg.clearRect(0, 0, CW, CH); dg.drawImage(base, 0, 0);
    if (d > 0.005) {
      dg.globalCompositeOperation = 'destination-out'; dg.lineCap = 'butt'; dg.lineJoin = 'round';
      dg.strokeStyle = '#000'; dg.lineWidth = (0.52 / gw) * CW;
      const e = at(d); dg.beginPath();
      for (let i = 0; i <= e.i; i++) { const c = toC(path[i][0], path[i][1]); i ? dg.lineTo(c[0], c[1]) : dg.moveTo(c[0], c[1]); }
      const c = toC(e.x, e.y); dg.lineTo(c[0], c[1]); dg.stroke();
    }
    dTex.needsUpdate = true;
  };
  // Abzieher
  const sq = new THREE.Group(); g.add(sq);
  const head = new THREE.Group(); sq.add(head);
  box(head, M.clay2, 0.05, 0.52, 0.045, 0, -0.26, 0.04, 0.012);
  box(head, M.slate, 0.016, 0.54, 0.02, 0, -0.27, 0.012, 0.006);
  cyl(head, M.clay2, 0.022, 0.022, 0.06, 0, -0.03, 0.07, 16).rotation.x = Math.PI / 2;
  const handle = mesh(sq, new THREE.CylinderGeometry(0.016, 0.016, 1, 12), M.blue);
  // Außen ein Baum hinter dem Fenster
  // Eimer
  const bucket = new THREE.Group();
  cyl(bucket, M.blue, 0.17, 0.14, 0.28, 0, 0, 0, 40);
  const rim = mesh(bucket, new THREE.TorusGeometry(0.17, 0.012, 8, 40), M.clay, 0, 0.28, 0); rim.rotation.x = Math.PI / 2;
  const hdl = mesh(bucket, new THREE.TorusGeometry(0.16, 0.006, 6, 32, Math.PI), M.clay2, 0, 0.28, 0); hdl.rotation.y = 0.5;
  bucket.position.set(0.95, 0, 0.55); scene.add(bucket);
  blob(scene, 0.95, 0.55, 0.6, 0.6, 0.3);
  blob(scene, 0, 0.12, 3.0, 0.6, 0.25);
  const sparkles = [];
  const sGeo = star4(0.06);
  for (let i = 0; i < 3; i++) {
    const s = new THREE.Mesh(sGeo, new THREE.MeshBasicMaterial({ color: i === 1 ? COL.blue : 0xffffff, toneMapped: false, transparent: true }));
    s.position.set(-0.4 + i * 0.38, gy + 0.45 - i * 0.4, 0.05); s.scale.setScalar(0.001); g.add(s); sparkles.push(s);
  }
  return {
    scene, camera,
    view: { target: new THREE.Vector3(0.05, 1.1, 0.2), D: 8.6, phi: 78, theta: 24 },
    update(t, hv, a) {
      const d = eSine(a) * L;
      paint(d);
      const e = at(Math.max(0.0001, d));
      sq.position.set(e.x, e.y, 0.04);
      head.rotation.z = e.a; // Klinge senkrecht zur Bewegungsrichtung
      const handEnd = new THREE.Vector3(0.18, -0.55, 0.75);
      orientCyl(handle, new THREE.Vector3(0, 0, 0.09), handEnd);
      sparkles.forEach((s, i) => {
        const f = clamp(((t * 0.8 + i * 0.3) % 1) * 1.7);
        const sc = hv * Math.max(0, Math.sin(Math.PI * f)) * (a > 0.6 ? 1 : 0);
        s.scale.setScalar(Math.max(0.001, sc));
        s.quaternion.copy(camera.quaternion); s.rotateZ(t + i);
      });
    },
    afterLeave() { lastD = -1; },
    setDirtOpacity(o) { dirt.material.opacity = o; },
  };
}

function buildClinicCard(env) {
  const { scene, camera } = cardBase(env);
  const M = makeMats();
  const chair = new THREE.Group(); scene.add(chair);
  box(chair, M.clay2, 0.78, 0.05, 0.56, 0, 0, 0, 0.025);
  cyl(chair, M.clay, 0.09, 0.11, 0.38, 0, 0.05, 0, 28);
  box(chair, M.clay2, 0.5, 0.06, 0.44, 0, 0.42, 0, 0.02);
  box(chair, M.clay, 0.64, 0.11, 0.6, 0, 0.47, 0, 0.05);
  const hinge = new THREE.Vector3(-0.31, 0.53, 0);
  const ba = 52 * DEG, bl = 0.78;
  const back = box(chair, M.clay, bl, 0.1, 0.58, 0, 0, 0, 0.05);
  back.position.set(hinge.x - Math.cos(ba) * bl / 2, hinge.y + Math.sin(ba) * bl / 2, 0); back.rotation.z = -ba;
  const hr = box(chair, M.clay2, 0.22, 0.08, 0.34, 0, 0, 0, 0.04);
  hr.position.set(hinge.x - Math.cos(ba) * (bl + 0.1), hinge.y + Math.sin(ba) * (bl + 0.1) + 0.02, 0); hr.rotation.z = -ba + 0.3;
  const la = 24 * DEG, ll = 0.6;
  const leg = box(chair, M.clay, ll, 0.1, 0.56, 0, 0, 0, 0.05);
  leg.position.set(0.31 + Math.cos(la) * ll / 2, 0.5 - Math.sin(la) * ll / 2, 0); leg.rotation.z = -la;
  box(chair, M.clay2, 0.3, 0.04, 0.08, 0.1, 0.62, 0.34, 0.02); // Armlehne
  cyl(chair, M.clay2, 0.015, 0.015, 0.14, 0.1, 0.5, 0.34, 10);
  chair.position.set(-0.15, 0, 0.1); chair.rotation.y = 0.0;
  blob(scene, -0.1, 0.1, 1.8, 1.0, 0.25);
  // Untersuchungsleuchte
  const lamp = new THREE.Group(); scene.add(lamp);
  cyl(lamp, M.clay2, 0.22, 0.24, 0.04, 0, 0, 0, 32);
  cyl(lamp, M.clay, 0.022, 0.022, 1.55, 0, 0.04, 0, 12);
  const arm = box(lamp, M.clay, 0.7, 0.035, 0.035, 0.32, 1.56, 0, 0.012); void arm;
  cyl(lamp, M.clay, 0.17, 0.12, 0.1, 0.66, 1.42, 0, 32);
  const lens = cyl(lamp, M.light, 0.13, 0.13, 0.01, 0.66, 1.415, 0, 32); lens.castShadow = false;
  lamp.position.set(-0.95, 0, -0.55); lamp.rotation.y = -0.35;
  blob(scene, -0.95, -0.55, 0.6, 0.6, 0.3);
  // Rollcontainer
  const cart = new THREE.Group(); scene.add(cart);
  box(cart, M.clay, 0.5, 0.7, 0.44, 0, 0.04, 0, 0.035);
  for (let i = 0; i < 3; i++) box(cart, M.clay3, 0.42, 0.006, 0.004, 0, 0.27 + i * 0.16, 0.222, 0);
  for (let i = 0; i < 3; i++) box(cart, M.clay2, 0.12, 0.02, 0.02, 0, 0.18 + i * 0.16, 0.232, 0.008);
  for (const [x, z] of [[-0.19, -0.16], [0.19, -0.16], [-0.19, 0.16], [0.19, 0.16]]) cyl(cart, M.slate, 0.022, 0.022, 0.04, x, 0, z, 12);
  box(cart, M.clay2, 0.52, 0.02, 0.46, 0, 0.74, 0, 0.008);
  cart.position.set(0.88, 0, -0.35); cart.rotation.y = -0.25;
  blob(scene, 0.88, -0.35, 0.8, 0.7, 0.3);
  // Sprühflasche
  const bottle = new THREE.Group();
  cyl(bottle, M.clay, 0.052, 0.055, 0.17, 0, 0, 0, 32);
  cyl(bottle, M.clay, 0.024, 0.052, 0.04, 0, 0.17, 0, 32);
  cyl(bottle, M.clay2, 0.02, 0.02, 0.03, 0, 0.21, 0, 16);
  box(bottle, M.blue, 0.045, 0.05, 0.12, 0, 0.235, -0.025, 0.015);
  box(bottle, M.blue, 0.02, 0.07, 0.02, 0, 0.17, -0.06, 0.008).rotation.x = 0.3;
  cyl(bottle, M.slate, 0.008, 0.008, 0.02, 0, 0.255, -0.09, 8).rotation.x = Math.PI / 2;
  const holder = new THREE.Group(); holder.add(bottle);
  bottle.rotation.y = Math.PI / 2 + 0.25; // Düse Richtung Stuhl (-x)
  holder.position.set(0.82, 0.76, -0.3); scene.add(holder);
  const nozzleLocal = new THREE.Vector3(0, 0.255, -0.1);
  // Sprühnebel
  const N = 40;
  const pGeo = new THREE.BufferGeometry();
  const pPos = new Float32Array(N * 3), pCol = new Float32Array(N * 4);
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 4));
  const mist = new THREE.Points(pGeo, new THREE.PointsMaterial({
    size: 0.11, map: glowTex(), vertexColors: true, transparent: true, depthWrite: false, sizeAttenuation: true,
  }));
  mist.frustumCulled = false; scene.add(mist);
  const seeds = Array.from({ length: N }, (_, i) => { const r = rng(i + 3); return [r(), r() - 0.5, r() - 0.5, r()]; });
  // Funkeln
  const sparkles = [];
  const sGeo = star4(0.13);
  const spots = [[-0.3, 0.72, 0.35], [-0.62, 1.05, 0.1], [0.32, 0.66, 0.36], [-0.05, 0.62, -0.25], [0.55, 0.42, 0.3]];
  spots.forEach((p, i) => {
    const s = new THREE.Mesh(sGeo, new THREE.MeshBasicMaterial({ color: i % 2 ? COL.blue : 0xffffff, toneMapped: false, transparent: true }));
    s.position.set(p[0], p[1], p[2]); s.scale.setScalar(0.001); scene.add(s); sparkles.push(s);
  });
  const nz = new THREE.Vector3(), dirV = new THREE.Vector3(-1, 0.08, 0.15).normalize();
  return {
    scene, camera,
    view: { target: new THREE.Vector3(0.0, 0.62, 0.0), D: 7.2, phi: 65, theta: 30 },
    update(t, hv, a) {
      holder.rotation.z = -0.18 * hv; holder.position.y = 0.76 + 0.06 * hv;
      holder.updateMatrixWorld();
      nz.copy(nozzleLocal); bottle.localToWorld(nz);
      for (let i = 0; i < N; i++) {
        const s = seeds[i];
        const f = (t * 0.9 + s[0]) % 1;
        const dist = f * 0.75;
        pPos[i * 3] = nz.x + dirV.x * dist;
        pPos[i * 3 + 1] = nz.y + dirV.y * dist + s[1] * f * 0.3 - f * f * 0.12;
        pPos[i * 3 + 2] = nz.z + dirV.z * dist + s[2] * f * 0.35;
        pCol[i * 4] = 0.6; pCol[i * 4 + 1] = 0.75; pCol[i * 4 + 2] = 0.92;
        pCol[i * 4 + 3] = hv * (1 - f) * Math.min(1, f * 8) * 0.9;
      }
      pGeo.attributes.position.needsUpdate = true;
      pGeo.attributes.color.needsUpdate = true;
      sparkles.forEach((s, i) => {
        const f = clamp(((t * 0.7 + i * 0.21) % 1) * 1.6);
        const sc = hv * Math.max(0, Math.sin(Math.PI * f)) * clamp(a * 3 - i * 0.2);
        s.scale.setScalar(Math.max(0.001, sc));
        s.quaternion.copy(camera.quaternion); s.rotateZ(t * 1.2 + i);
      });
    },
  };
}

export function initServiceCards(containerEl) {
  if (!containerEl) return null;
  const cards = [...containerEl.querySelectorAll('.card3d')];
  if (!cards.length) return null;
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); }
  catch (e) { console.warn('WebGL nicht verfügbar', e); return null; }
  setupRenderer(renderer);
  renderer.setPixelRatio(1);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  const reduce = reducedMotion();
  const builders = { office: buildOfficeCard, window: buildWindowCard, clinic: buildClinicCard };

  const items = cards.map((card, i) => {
    const type = card.dataset.scene in builders ? card.dataset.scene : ['office', 'window', 'clinic'][i % 3];
    let canvas = card.querySelector('canvas');
    if (!canvas) { canvas = document.createElement('canvas'); card.prepend(canvas); }
    const it = { card, canvas, ctx: canvas.getContext('2d'), sc: builders[type](env), type, hTarget: 0, hv: 0, a: 0, leaving: 0, w: 0, h: 0, vis: true };
    const on = () => { it.hTarget = 1; if (it.type === 'window' && (it.a >= 1 || it.leaving > 0)) { it.a = 0; it.leaving = 0; it.sc.setDirtOpacity(1); } };
    const off = () => { it.hTarget = 0; if (it.type === 'window' && it.a > 0) { it.leaving = 0.0001; } };
    card.addEventListener('pointerenter', on); card.addEventListener('pointerleave', off);
    card.addEventListener('focus', on); card.addEventListener('blur', off);
    return it;
  });

  let maxW = 1, maxH = 1;
  const dpr = () => Math.min(window.devicePixelRatio || 1, 1.75);
  function measure() {
    maxW = 1; maxH = 1;
    items.forEach(it => {
      const r = it.card.getBoundingClientRect();
      it.w = Math.max(1, Math.round(r.width * dpr())); it.h = Math.max(1, Math.round(r.height * dpr()));
      if (it.canvas.width !== it.w || it.canvas.height !== it.h) { it.canvas.width = it.w; it.canvas.height = it.h; }
      maxW = Math.max(maxW, it.w); maxH = Math.max(maxH, it.h);
    });
    renderer.setSize(maxW, maxH, false);
  }

  const tmp = new THREE.Vector3();
  function draw(it, t) {
    const { sc } = it;
    const v = sc.view;
    const drift = reduce ? 0 : Math.sin(t * 0.22 + items.indexOf(it)) * 5;
    const D = v.D * lerp(1, 0.84, eio(it.hv));
    const ph = (v.phi - 2 * it.hv) * DEG, th = (v.theta + drift) * DEG;
    sc.camera.aspect = it.w / it.h;
    sc.camera.updateProjectionMatrix();
    tmp.copy(v.target);
    sc.camera.position.set(tmp.x + D * Math.sin(ph) * Math.sin(th), tmp.y + D * Math.cos(ph), tmp.z + D * Math.sin(ph) * Math.cos(th));
    sc.camera.lookAt(tmp);
    sc.update(t, it.hv, it.a);
    renderer.setViewport(0, 0, it.w, it.h);
    renderer.setScissor(0, 0, it.w, it.h);
    renderer.setScissorTest(true);
    renderer.render(sc.scene, sc.camera);
    it.ctx.clearRect(0, 0, it.w, it.h);
    it.ctx.drawImage(renderer.domElement, 0, maxH - it.h, it.w, it.h, 0, 0, it.w, it.h);
  }

  let raf = 0, last = performance.now(), anyVisible = true;
  const t0 = performance.now();
  function tick(now) {
    raf = 0;
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    const t = (now - t0) / 1000;
    items.forEach(it => {
      it.hv += (it.hTarget - it.hv) * (1 - Math.exp(-dt * 6));
      if (it.type === 'window') {
        if (it.hTarget) it.a = Math.min(1, it.a + dt / 1.9);
        else if (it.leaving > 0) {
          if (it.leaving < 0.01) { it.sc.setDirtOpacity(0); it.a = 0; it.sc.afterLeave(); }
          it.leaving = Math.min(1, it.leaving + dt / 1.2);
          it.sc.setDirtOpacity(eSine(it.leaving));
          if (it.leaving >= 1) it.leaving = 0;
        }
      } else {
        it.a = it.hTarget ? Math.min(1, it.a + dt / 2.4) : Math.max(0, it.a - dt / 1.2);
      }
      if (it.vis) draw(it, t);
    });
    if (anyVisible && !reduce) raf = requestAnimationFrame(tick);
  }
  function start() { if (!raf && !reduce) { last = performance.now(); raf = requestAnimationFrame(tick); } }

  measure();
  new ResizeObserver(() => { measure(); if (reduce) items.forEach(it => draw(it, 0)); }).observe(containerEl);
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(es => {
      es.forEach(e => { const it = items.find(x => x.card === e.target); if (it) it.vis = e.isIntersecting; });
      anyVisible = items.some(x => x.vis);
      if (anyVisible) start();
    }, { rootMargin: '100px 0px' });
    items.forEach(it => io.observe(it.card));
  }
  if (reduce) {
    // statischer Endzustand mit Hover-Pose (einmal rendern, Hover rendert auf Anfrage)
    items.forEach(it => draw(it, 0));
    items.forEach(it => {
      const once = () => requestAnimationFrame(() => draw(it, 0));
      it.card.addEventListener('pointerenter', once); it.card.addEventListener('pointerleave', once);
    });
  } else start();
  return { renderer };
}
