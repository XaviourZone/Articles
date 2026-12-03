import * as THREE from 'three';
import { NATIONS, TYPES } from './data.js';
import { R } from './terrain.js';

// ---------- palettes ----------
const PAL = {
  USA: { navy: 0x7f8b96, army: 0x7a7255, air: 0x8a949e }, JPN: { navy: 0x8a949c, army: 0x5a6650, air: 0x8d97a1 },
  CHN: { navy: 0x8d969e, army: 0x5d6b4a, air: 0x7f8a93 }, RUS: { navy: 0x6f7880, army: 0x4f5a3c, air: 0x8fa0ae },
  UKR: { navy: 0x6c757c, army: 0x55603f, air: 0x7b8792 }, IND: { navy: 0x8b939a, army: 0x8a7d5a, air: 0x8e98a2 },
  PAK: { navy: 0x808a90, army: 0x8f8462, air: 0x8b95a0 }, TWN: { navy: 0x7d878f, army: 0x556347, air: 0x88929c },
  ISR: { navy: 0x7a858c, army: 0xa39a7a, air: 0x8c96a0 }, IRN: { navy: 0x7a7f74, army: 0x9a8a62, air: 0x8a938e },
  YEM: { navy: 0x6e6a60, army: 0x8c7d5c, air: 0x888888 },
};
const MATC = new Map();
function C(hex, glow = false) {
  const k = hex + (glow ? 'g' : '');
  if (!MATC.has(k)) { const m = new THREE.MeshBasicMaterial({ color: hex }); m.userData.glow = glow; MATC.set(k, m); }
  return MATC.get(k);
}
const DARK = 0x2a3036, DECK = 0x3b4248, GLASS = 0x18242e, BLACK = 0x15181b, TIRE = 0x1d1f21, WHITE = 0xe8eef2, STEALTH = 0x535b63, FOIL = 0xc9a227;

function add(g, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.scale.set(sx, sy, sz); g.add(m); return m;
}
const BOX = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const CYL = (rt, rb, h, s = 10) => new THREE.CylinderGeometry(rt, rb, h, s);
function latheZ(profile, seg = 14) { const g = new THREE.LatheGeometry(profile.map(([z, r]) => new THREE.Vector2(Math.max(r, 0.0001), z)), seg); g.rotateX(Math.PI / 2); return g; }
function plate(pts, h, bevel = 0) {
  const s = new THREE.Shape(); pts.forEach(([x, z], i) => i ? s.lineTo(x, -z) : s.moveTo(x, -z)); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 6 });
  g.rotateX(-Math.PI / 2); return g;
}
function wing(pts, thk = 0.014) { const g = plate(pts, thk); g.translate(0, -thk / 2, 0); return g; }
function fin(pts, thk = 0.012) { const g = plate(pts, thk); g.translate(0, -thk / 2, 0); g.rotateZ(Math.PI / 2); return g; } // pts as [height, z]
function wheels(g, n, x, y, z0, dz, r = 0.04, w = 0.03) { for (let i = 0; i < n; i++) for (const s of [-1, 1]) add(g, CYL(r, r, w, 10), C(TIRE), s * x, y, z0 + i * dz, 0, 0, Math.PI / 2); }

// ---------- aircraft ----------
function fighter(name, P) {
  const g = new THREE.Group();
  const v = /F-35|J-20|J-35|F-22|Su-57/.test(name) ? 'stealth' : /Rafale|J-10|Mirage|Tejas|Gripen/.test(name) ? 'delta' : /F-16|JF-17|F-CK|F-2|MiG-29K/.test(name) ? 'single' : 'twin';
  const body = C(v === 'stealth' ? STEALTH : P.air), dk = C(DARK);
  const fus = latheZ([[-0.5, 0.045], [-0.45, 0.065], [-0.2, 0.075], [0.1, 0.072], [0.3, 0.05], [0.45, 0.022], [0.55, 0.0]]);
  add(g, fus, body, 0, 0, 0, 0, 0, 0, v === 'stealth' ? 1.55 : v === 'twin' ? 1.35 : 1.05, 0.72, 1);
  add(g, new THREE.SphereGeometry(0.05, 12, 8), C(GLASS), 0, 0.05, 0.26, 0, 0, 0, 0.75, 0.8, 2.2);
  const W = { stealth: [[-0.44, -0.2], [-0.42, -0.1], [-0.07, 0.16], [0.07, 0.16], [0.42, -0.1], [0.44, -0.2]], delta: [[-0.36, -0.3], [-0.05, 0.2], [0.05, 0.2], [0.36, -0.3]], single: [[-0.4, -0.12], [-0.38, -0.05], [-0.06, 0.12], [0.06, 0.12], [0.38, -0.05], [0.4, -0.12]], twin: [[-0.47, -0.2], [-0.45, -0.12], [-0.08, 0.14], [0.08, 0.14], [0.45, -0.12], [0.47, -0.2]] }[v];
  add(g, wing(W, 0.016), body, 0, -0.005, 0);
  if (v === 'delta' || /J-20/.test(name)) add(g, wing([[-0.16, 0.2], [-0.04, 0.28], [0.04, 0.28], [0.16, 0.2]], 0.01), body, 0, 0.01, 0.02);
  if (v !== 'delta') add(g, wing([[-0.2, -0.47], [-0.18, -0.38], [-0.05, -0.33], [0.05, -0.33], [0.18, -0.38], [0.2, -0.47]], 0.01), body, 0, 0, 0);
  const finP = [[0, -0.5], [0, -0.3], [0.2, -0.42], [0.2, -0.5]];
  if (v === 'single' || v === 'delta') add(g, fin(finP), body, 0, 0.03, 0);
  else for (const s of [-1, 1]) add(g, fin(finP), body, s * 0.08, 0.03, 0, 0, 0, -s * 0.35);
  const ne = v === 'single' || v === 'delta' ? [0] : [-0.05, 0.05];
  for (const x of ne) { add(g, CYL(0.035, 0.04, 0.06, 10), dk, x, 0, -0.53, Math.PI / 2); add(g, new THREE.CircleGeometry(0.03, 10), C(0xff8a3d, true), x, 0, -0.565, Math.PI); }
  for (const s of [-1, 1]) add(g, BOX(0.012, 0.012, 0.03), C(s < 0 ? 0xff3030 : 0x30ff60, true), s * W[1][0], 0, W[1][1]);
  return g;
}
function airliner(len = 1.4, eng = 2, P, tail = 'low') {
  const g = new THREE.Group(), b = C(P.air ?? 0xb8c0c8), dk = C(DARK);
  add(g, latheZ([[-len / 2, 0.02], [-len * 0.42, 0.06], [-len * 0.2, 0.08], [len * 0.35, 0.08], [len * 0.45, 0.06], [len / 2, 0.0]]), b);
  add(g, wing([[-len * 0.55, -len * 0.12], [-len * 0.52, -len * 0.06], [-0.06, len * 0.12], [0.06, len * 0.12], [len * 0.52, -len * 0.06], [len * 0.55, -len * 0.12], [0.06, -len * 0.02], [-0.06, -len * 0.02]], 0.02), b, 0, -0.03, 0);
  add(g, wing([[-len * 0.18, -len * 0.5], [-len * 0.16, -len * 0.42], [0, -len * 0.36], [len * 0.16, -len * 0.42], [len * 0.18, -len * 0.5]], 0.012), b, 0, tail === 't' ? 0.2 : 0.02, 0);
  add(g, fin([[0, -len * 0.5], [0, -len * 0.36], [len * 0.17, -len * 0.47], [len * 0.17, -len * 0.52]]), b, 0, 0.05, 0);
  const xs = eng === 4 ? [-0.42, -0.24, 0.24, 0.42] : [-0.28, 0.28];
  for (const x of xs) add(g, CYL(0.035, 0.035, 0.16, 10), dk, x * len, -0.06, len * 0.02 - Math.abs(x) * 0.12, Math.PI / 2);
  return g;
}
function awacs(name, P) {
  const g = airliner(/KJ-500|E-2|Erieye|ZDK|Netra|Eitam/.test(name) ? 1.1 : 1.5, /E-2|KJ-500/.test(name) ? 2 : 4, P);
  if (/Erieye|Netra/.test(name)) add(g, BOX(0.03, 0.06, 0.6), C(0xd8dde2), 0, 0.12, -0.05);
  else { const s = new THREE.Group(); s.name = 'spin'; s.position.set(0, 0.18, -0.12); add(s, CYL(0.22, 0.22, 0.04, 28), C(0xd8dde2)); add(s, BOX(0.4, 0.045, 0.02), C(DARK)); g.add(s); for (const z of [-0.05, -0.18]) add(g, BOX(0.02, 0.1, 0.02), C(DARK), 0, 0.12, z); }
  return g;
}
function bomber(name, P) {
  const g = new THREE.Group();
  if (/B-2/.test(name)) {
    add(g, wing([[0, 0.55], [0.95, -0.12], [0.9, -0.22], [0.62, -0.08], [0.43, -0.24], [0.22, -0.07], [0, -0.22], [-0.22, -0.07], [-0.43, -0.24], [-0.62, -0.08], [-0.9, -0.22], [-0.95, -0.12]], 0.05), C(STEALTH));
    add(g, new THREE.SphereGeometry(0.2, 16, 8), C(STEALTH), 0, 0.02, 0.15, 0, 0, 0, 1, 0.35, 1.6);
    add(g, new THREE.SphereGeometry(0.05, 10, 6), C(GLASS), 0, 0.07, 0.38, 0, 0, 0, 1.3, 0.6, 1);
    return g;
  }
  if (/Su-24|Su-34|F-15I|JF-17|Mirage/.test(name)) { const f = fighter('twin', P); f.scale.setScalar(1.25); g.add(f); return g; }
  const swing = /Tu-160|B-1/.test(name), body = C(/Tu-160/.test(name) ? 0xe4e8ea : P.air);
  add(g, latheZ([[-0.85, 0.03], [-0.7, 0.07], [-0.3, 0.09], [0.5, 0.085], [0.75, 0.05], [0.9, 0]]), body);
  const sw = swing ? [[-0.75, -0.4], [-0.72, -0.33], [-0.1, 0.2], [0.1, 0.2], [0.72, -0.33], [0.75, -0.4], [0.1, 0.05], [-0.1, 0.05]] : [[-1.0, -0.36], [-0.97, -0.27], [-0.08, 0.22], [0.08, 0.22], [0.97, -0.27], [1.0, -0.36], [0.08, 0.02], [-0.08, 0.02]];
  add(g, wing(sw, 0.03), body, 0, swing ? -0.02 : 0.03, 0);
  add(g, wing([[-0.3, -0.88], [-0.27, -0.78], [0, -0.68], [0.27, -0.78], [0.3, -0.88]], 0.014), body, 0, 0.03, 0);
  add(g, fin([[0, -0.9], [0, -0.65], [0.3, -0.82], [0.3, -0.92]], 0.016), body, 0, 0.06, 0);
  const engX = /H-6/.test(name) ? [-0.12, 0.12] : swing ? [-0.14, -0.07, 0.07, 0.14] : [-0.62, -0.32, 0.32, 0.62];
  for (const x of engX) {
    const z = swing ? -0.25 : 0.02 - Math.abs(x) * 0.28;
    add(g, CYL(0.04, 0.045, 0.22, 10), C(DARK), x, swing ? -0.07 : -0.03, z, Math.PI / 2);
    if (/Tu-95/.test(name)) { const s = new THREE.Group(); s.name = 'spin'; s.position.set(x, -0.03, z + 0.13); s.rotation.x = Math.PI / 2; add(s, BOX(0.24, 0.01, 0.02), C(BLACK)); add(s, BOX(0.02, 0.01, 0.24), C(BLACK)); g.add(s); }
  }
  return g;
}
function drone(name, P) {
  const g = new THREE.Group(), b = C(0xc5ccd2);
  add(g, latheZ([[-0.4, 0.02], [-0.3, 0.04], [0.1, 0.05], [0.3, 0.04], [0.38, 0.0]]), b);
  add(g, wing([[-0.75, -0.02], [-0.75, 0.04], [0.75, 0.04], [0.75, -0.02]], 0.012), b, 0, 0.02, 0);
  for (const s of [-1, 1]) add(g, fin([[0, -0.4], [0, -0.3], [0.14, -0.37], [0.14, -0.42]], 0.008), b, s * 0.01, 0.01, 0, 0, 0, -s * 0.7);
  add(g, new THREE.SphereGeometry(0.035, 10, 8), C(DARK), 0, -0.045, 0.25);
  const p = new THREE.Group(); p.name = 'spin'; p.position.set(0, 0, -0.42); p.rotation.x = Math.PI / 2; add(p, BOX(0.18, 0.008, 0.02), C(BLACK)); g.add(p);
  if (/Triton|WZ-7/.test(name)) g.scale.setScalar(1.4);
  return g;
}
function helo(name, P) {
  const g = new THREE.Group(), b = C(P.army);
  add(g, latheZ([[-0.25, 0.02], [-0.15, 0.08], [0.1, 0.09], [0.25, 0.06], [0.32, 0.0]]), b, 0, 0, 0, 0, 0, 0, 0.75, 1, 1);
  add(g, new THREE.SphereGeometry(0.05, 10, 8), C(GLASS), 0, 0.06, 0.16, 0, 0, 0, 0.8, 0.7, 1.6);
  add(g, CYL(0.02, 0.03, 0.5, 8), b, 0, 0.02, -0.45, Math.PI / 2);
  add(g, BOX(0.36, 0.015, 0.06), b, 0, -0.01, 0);
  for (const s of [-1, 1]) add(g, CYL(0.022, 0.022, 0.12, 8), C(DARK), s * 0.17, -0.03, 0.01, Math.PI / 2);
  add(g, fin([[0, -0.72], [0, -0.62], [0.14, -0.7], [0.14, -0.74]], 0.01), b, 0, 0.02, 0);
  const r = new THREE.Group(); r.name = 'spin'; r.position.set(0, 0.13, 0); add(r, CYL(0.02, 0.02, 0.05, 8), C(DARK));
  for (let i = 0; i < 4; i++) add(r, BOX(0.9, 0.006, 0.04), C(BLACK), 0, 0.02, 0, 0, i * Math.PI / 4 * (i % 2 ? 1 : 1) + i * Math.PI / 4, 0);
  g.add(r);
  return g;
}

// ---------- ships ----------
function hull(L, B, H, col) {
  const pts = [[0, L / 2], [B * 0.32, L * 0.32], [B / 2, L * 0.08], [B / 2, -L * 0.42], [B * 0.42, -L / 2], [-B * 0.42, -L / 2], [-B / 2, -L * 0.42], [-B / 2, L * 0.08], [-B * 0.32, L * 0.32]];
  const g = new THREE.Group();
  add(g, plate(pts, H * 0.25), C(0x5a1f1f), 0, -H * 0.05, 0, 0, 0, 0, 1.01, 1, 1.002);
  add(g, plate(pts, H), C(col), 0, 0, 0);
  add(g, plate(pts.map(([x, z]) => [x * 0.94, z * 0.97]), 0.006), C(DECK), 0, H, 0);
  return g;
}
function mast(g, x, y, z, h, col) {
  add(g, CYL(0.012, 0.02, h, 6), C(col), x, y + h / 2, z);
  add(g, BOX(0.16, 0.01, 0.01), C(col), x, y + h * 0.75, z);
  add(g, BOX(0.012, 0.012, 0.012), C(0xff3030, true), x, y + h, z);
}
function vls(g, z, rows, cols, y, col) { for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) add(g, BOX(0.028, 0.008, 0.028), C(col), (j - (cols - 1) / 2) * 0.034, y, z + i * 0.034); }
function gun(g, z, y, col) { add(g, CYL(0.035, 0.045, 0.04, 10), C(col), 0, y + 0.02, z); add(g, CYL(0.006, 0.006, 0.14, 6), C(DARK), 0, y + 0.03, z + 0.07, Math.PI / 2); }
function warship(name, P, kind) {
  const n = P.navy, L = kind === 'destroyer' ? (/055|Ticonderoga|cruiser/.test(name) ? 2.3 : 2.0) : kind === 'frigate' ? (/corvette|Buyan|Karakurt|Tuo|Sa’ar|056/.test(name) ? 1.15 : 1.6) : 1.6;
  const B = L * 0.13, H = 0.1;
  const g = hull(L, B, H, n);
  const y = H;
  const sup = C(n === 0x7a7f74 ? 0x8c9184 : n + 0x080808);
  add(g, BOX(B * 0.85, 0.13, L * 0.2), sup, 0, y + 0.065, L * 0.08);
  add(g, BOX(B * 0.7, 0.09, L * 0.14), sup, 0, y + 0.17, L * 0.08);
  for (const s of [-1, 1]) add(g, BOX(0.005, 0.07, 0.07), C(0x26303a), s * B * 0.36, y + 0.15, L * 0.14);
  add(g, BOX(0.07, 0.06, 0.005), C(0x26303a), 0, y + 0.15, L * 0.155);
  mast(g, 0, y + 0.2, L * 0.03, 0.22, 0x5d6670);
  add(g, BOX(B * 0.45, 0.1, L * 0.07), sup, 0, y + 0.05, -L * 0.08);
  add(g, BOX(B * 0.8, 0.09, L * 0.16), sup, 0, y + 0.045, -L * 0.24);
  add(g, new THREE.RingGeometry(0.035, 0.042, 16), C(WHITE, true), 0, y + 0.008, -L * 0.42, -Math.PI / 2);
  vls(g, L * 0.24, kind === 'frigate' ? 2 : 4, 3, y + 0.004, DARK);
  if (kind === 'destroyer') vls(g, -L * 0.34, 3, 3, y + 0.004, DARK);
  gun(g, L * 0.36, y, n);
  add(g, CYL(0.018, 0.022, 0.05, 8), C(0xdfe5ea), B * 0.25, y + 0.12, -L * 0.15);
  return g;
}
function carrier(name, P) {
  const flat = /Izumo|Kaga|America|Wasp|075|Ropucha|LHA/.test(name), L = flat ? 2.6 : 3.3, B = L * 0.12;
  const g = hull(L, B, 0.14, P.navy);
  const deck = flat ? [[-B * 0.85, L * 0.5], [B * 0.85, L * 0.5], [B * 0.85, -L * 0.5], [-B * 0.85, -L * 0.5]]
    : [[-B * 0.6, L * 0.5], [B * 0.9, L * 0.48], [B * 1.05, L * 0.1], [B * 1.05, -L * 0.48], [-B * 0.8, -L * 0.5], [-B * 1.5, -L * 0.15], [-B * 1.5, L * 0.12]];
  add(g, plate(deck, 0.035), C(DECK), 0, 0.14, 0);
  if (/Vikrant|Vikramaditya|Liaoning|Shandong|Kuznetsov/.test(name)) add(g, BOX(B * 1.2, 0.05, 0.3), C(DECK), 0, 0.19, L * 0.42, -0.25);
  add(g, BOX(0.008, 0.002, L * 0.9), C(WHITE, true), 0, 0.177, 0);
  if (!flat) add(g, BOX(0.008, 0.002, L * 0.55), C(WHITE, true), -B * 0.45, 0.177, -L * 0.18, 0, -0.16, 0);
  const isl = C(P.navy + 0x060606);
  add(g, BOX(0.13, 0.22, 0.42), isl, B * 0.75, 0.29, -L * 0.08);
  add(g, BOX(0.1, 0.1, 0.25), isl, B * 0.75, 0.45, -L * 0.1);
  mast(g, B * 0.75, 0.5, -L * 0.1, 0.2, 0x5d6670);
  for (const s of [-1, 1]) add(g, BOX(0.005, 0.09, 0.09), C(0x26303a), B * 0.75 + s * 0.066, 0.4, -L * 0.06);
  const jets = flat ? 4 : 8;
  for (let i = 0; i < jets; i++) { const j = fighter(flat ? 'F-35' : 'twin', P); j.scale.setScalar(0.32); j.position.set(-B * 0.4 + (i % 2) * 0.16, 0.19, L * 0.32 - i * 0.18); j.rotation.y = 0.6; g.add(j); }
  return g;
}
function amphibLPD(name, P) {
  const g = hull(1.9, 0.26, 0.13, P.navy);
  add(g, BOX(0.24, 0.2, 0.7), C(P.navy + 0x060606), 0, 0.23, 0.25);
  add(g, BOX(0.24, 0.01, 0.7), C(DECK), 0, 0.135, -0.5);
  mast(g, 0, 0.33, 0.3, 0.22, 0x5d6670);
  return g;
}
function aux(name, P) {
  const g = hull(2.0, 0.28, 0.12, P.navy);
  add(g, BOX(0.24, 0.22, 0.3), C(0xd8dde2), 0, 0.23, -0.7);
  for (const z of [0.5, 0.15, -0.2]) { add(g, CYL(0.015, 0.015, 0.25, 6), C(0x5d6670), 0, 0.24, z); add(g, BOX(0.36, 0.015, 0.015), C(0x5d6670), 0, 0.34, z); }
  add(g, CYL(0.06, 0.06, 0.6, 10), C(0x6e777f), 0, 0.17, 0.15, Math.PI / 2);
  return g;
}
function sub(name, P, big = false) {
  const g = new THREE.Group(), L = big ? 2.2 : /midget|Ghadir/.test(name) ? 0.9 : 1.6, R = big ? 0.12 : 0.09, b = C(0x1b1f23);
  add(g, latheZ([[-L / 2, 0.0], [-L * 0.46, R * 0.35], [-L * 0.35, R * 0.8], [-L * 0.1, R], [L * 0.32, R], [L * 0.45, R * 0.7], [L / 2, 0.0]], 16), b);
  add(g, plate([[-0.03, 0.12], [0.03, 0.12], [0.035, -0.06], [-0.035, -0.06]], 0.12, 0.01), b, 0, R * 0.7, L * 0.18);
  add(g, BOX(0.2, 0.008, 0.04), b, 0, R * 0.7 + 0.08, L * 0.2);
  add(g, BOX(0.26, 0.008, 0.06), b, 0, 0, -L * 0.42); add(g, BOX(0.008, 0.2, 0.06), b, 0, 0, -L * 0.42);
  if (big) add(g, BOX(0.1, 0.03, L * 0.3), b, 0, R * 0.85, -L * 0.02);
  return g;
}
function fac(name, P) {
  const g = new THREE.Group();
  for (const [x, z] of [[0, 0.25], [-0.32, -0.1], [0.32, -0.1], [0, -0.35]]) {
    const h = hull(0.55, 0.11, 0.05, /Coast Guard|CCG/.test(name) ? 0xf2f4f5 : P.navy); h.position.set(x, 0, z); g.add(h);
    add(h, BOX(0.06, 0.05, 0.12), C(0xdfe5ea), 0, 0.08, -0.02);
    add(h, CYL(0.012, 0.012, 0.14, 6), C(DARK), 0.025, 0.07, -0.18, Math.PI / 2 - 0.25);
  }
  return g;
}
function usv() {
  const g = new THREE.Group();
  for (const [x, z] of [[0, 0.2], [-0.22, -0.1], [0.22, -0.1]]) { add(g, plate([[0, 0.25], [0.05, 0.05], [0.05, -0.2], [-0.05, -0.2], [-0.05, 0.05]], 0.035), C(0x222a30), x, 0, z); add(g, BOX(0.02, 0.02, 0.02), C(0x7cf7ff, true), x, 0.05, z - 0.1); }
  return g;
}

// ---------- ground ----------
function truck(g, L, P, axles = 4, x = 0, z = 0) {
  const t = new THREE.Group(); t.position.set(x, 0, z); g.add(t);
  add(t, BOX(0.2, 0.05, L), C(DARK), 0, 0.07, 0);
  add(t, BOX(0.2, 0.11, 0.18), C(P.army), 0, 0.14, L / 2 - 0.08);
  add(t, BOX(0.18, 0.04, 0.01), C(GLASS), 0, 0.17, L / 2 + 0.012);
  wheels(t, axles, 0.11, 0.045, -L / 2 + 0.1, (L - 0.25) / (axles - 1));
  return t;
}
function tank(name, P, kind = 'tank') {
  const g = new THREE.Group(), a = C(P.army), dk = C(DARK);
  const L = kind === 'ifv' ? 0.6 : 0.72;
  add(g, plate([[-0.17, L / 2 - 0.08], [-0.12, L / 2], [0.12, L / 2], [0.17, L / 2 - 0.08], [0.17, -L / 2], [-0.17, -L / 2]], 0.1), a, 0, 0.06, 0);
  for (const s of [-1, 1]) { add(g, BOX(0.075, 0.09, L + 0.02), dk, s * 0.2, 0.05, 0); for (let i = 0; i < 6; i++) add(g, CYL(0.038, 0.038, 0.08, 10), C(0x3a3f44), s * 0.2, 0.04, -L / 2 + 0.07 + i * (L - 0.14) / 5, 0, 0, Math.PI / 2); add(g, BOX(0.09, 0.012, L + 0.04), a, s * 0.2, 0.1, 0); }
  if (kind === 'sph') { add(g, BOX(0.3, 0.16, 0.34), a, 0, 0.24, -0.12); add(g, CYL(0.016, 0.02, 0.8, 8), dk, 0, 0.27, 0.42, Math.PI / 2); return g; }
  const tur = plate([[-0.1, 0.16], [0.1, 0.16], [0.15, 0.04], [0.15, -0.15], [-0.15, -0.15], [-0.15, 0.04]], kind === 'ifv' ? 0.07 : 0.09);
  add(g, tur, a, 0, 0.16, -0.04);
  add(g, CYL(0.014, 0.017, kind === 'ifv' ? 0.3 : 0.62, 8), dk, 0, 0.21, kind === 'ifv' ? 0.24 : 0.42, Math.PI / 2);
  add(g, CYL(0.03, 0.03, 0.04, 8), a, 0.07, 0.27, -0.08);
  add(g, BOX(0.015, 0.015, 0.012), C(0x7cf7ff, true), -0.07, 0.27, -0.12);
  return g;
}
function soldiers(P) {
  const g = new THREE.Group();
  for (let i = 0; i < 8; i++) {
    const p = new THREE.Group(); p.position.set((i % 4 - 1.5) * 0.12, 0, (Math.floor(i / 4) - 0.5) * 0.16); g.add(p);
    add(p, CYL(0.022, 0.026, 0.1, 6), C(P.army), 0, 0.08, 0); add(p, new THREE.SphereGeometry(0.024, 8, 6), C(DARK), 0, 0.15, 0);
    add(p, BOX(0.03, 0.008, 0.01), C(0x7cf7ff, true), 0, 0.15, 0.02); add(p, BOX(0.008, 0.008, 0.09), C(BLACK), 0.02, 0.1, 0.03);
    add(p, CYL(0.01, 0.01, 0.07, 5), C(P.army), -0.01, 0.02, 0); add(p, CYL(0.01, 0.01, 0.07, 5), C(P.army), 0.01, 0.02, 0);
  }
  const v = tank('ifv', P, 'ifv'); v.position.set(0, 0, -0.5); v.scale.setScalar(0.8); g.add(v);
  return g;
}
function samTEL(P, kind) {
  const g = new THREE.Group();
  const n = kind === 'lrsam' ? 3 : kind === 'bmd' ? 2 : 2;
  for (let i = 0; i < n; i++) {
    const t = truck(g, 0.75, P, 4, (i - (n - 1) / 2) * 0.32, 0.1);
    const r = new THREE.Group(); r.position.set(0, 0.12, -0.28); t.add(r);
    if (kind === 'lrsam') { r.rotation.x = -1.35; for (let k = 0; k < 4; k++) add(r, CYL(0.035, 0.035, 0.62, 10), C(P.army), (k % 2 - 0.5) * 0.08, 0.31, (Math.floor(k / 2) - 0.5) * 0.08); }
    else if (kind === 'bmd') { r.rotation.x = -0.9; add(r, BOX(0.2, 0.12, 0.6), C(P.army), 0, 0.06, 0.3); for (let k = 0; k < 8; k++) add(r, new THREE.CircleGeometry(0.018, 8), C(DARK), (k % 4 - 1.5) * 0.045, 0.03 + Math.floor(k / 4) * 0.06, 0.601); }
    else if (kind === 'dome') { r.rotation.x = -0.9; add(r, BOX(0.22, 0.16, 0.42), C(P.army), 0, 0.08, 0.21); for (let k = 0; k < 20; k++) add(r, new THREE.CircleGeometry(0.014, 6), C(DARK), (k % 5 - 2) * 0.04, 0.02 + Math.floor(k / 5) * 0.035, 0.421); }
    else { r.rotation.x = -0.65; add(r, BOX(0.22, 0.16, 0.5), C(P.army), 0, 0.08, 0.25); for (let k = 0; k < 4; k++) add(r, new THREE.CircleGeometry(0.035, 10), C(DARK), (k % 2 - 0.5) * 0.1, 0.04 + Math.floor(k / 2) * 0.08, 0.501); }
  }
  const rad = truck(g, 0.6, P, 3, 0, -0.55);
  const s = new THREE.Group(); s.name = 'spin'; s.position.set(0, 0.2, -0.05); rad.add(s);
  add(s, BOX(kind === 'bmd' ? 0.55 : 0.36, kind === 'bmd' ? 0.32 : 0.26, 0.04), C(0x39424a), 0, 0.14, 0, -0.3); add(s, BOX(kind === 'bmd' ? 0.5 : 0.32, kind === 'bmd' ? 0.28 : 0.22, 0.01), C(0x7cf7ff, true), 0, 0.14, 0.022, -0.3);
  return g;
}
function laser(P) { const g = new THREE.Group(); const t = truck(g, 0.7, P, 4); add(t, CYL(0.09, 0.1, 0.1, 12), C(P.army), 0, 0.2, -0.15); add(t, CYL(0.05, 0.05, 0.16, 12), C(DARK), 0, 0.29, -0.1, -0.6); add(t, new THREE.CircleGeometry(0.045, 12), C(0xff3030, true), 0, 0.33, -0.03, -0.6 - Math.PI / 2); return g; }
function radar(P) {
  const g = new THREE.Group(); add(g, BOX(0.4, 0.2, 0.4), C(0x9aa3aa), 0, 0.1, 0);
  add(g, CYL(0.04, 0.06, 0.35, 8), C(0x6e777f), 0, 0.37, 0);
  const s = new THREE.Group(); s.name = 'spin'; s.position.set(0, 0.6, 0); g.add(s);
  add(s, BOX(0.6, 0.35, 0.05), C(0x39424a), 0, 0, 0, -0.3); add(s, BOX(0.56, 0.31, 0.01), C(0x7cf7ff, true), 0, 0, 0.028, -0.3);
  return g;
}
function launcherTEL(name, P, hyper = false) {
  const g = new THREE.Group();
  const anti = /anti-ship|Harpoon|Type 12|Neptune|Bastion|Qeshm|HF-3|Hodeidah|SSM/i.test(name);
  for (let i = 0; i < 2; i++) {
    const t = truck(g, hyper ? 1.0 : 0.8, P, hyper ? 6 : 4, (i - 0.5) * 0.34, 0);
    const r = new THREE.Group(); r.position.set(0, 0.13, -0.3); t.add(r);
    if (anti) { r.rotation.x = -0.45; for (let k = 0; k < 4; k++) add(r, BOX(0.07, 0.07, 0.55), C(P.army), (k % 2 - 0.5) * 0.09, 0.04 + Math.floor(k / 2) * 0.08, 0.28); }
    else { r.rotation.x = hyper ? -0.25 : -1.25; add(r, latheZ([[0, 0.0], [0.04, 0.035], [0.1, 0.04], [hyper ? 0.85 : 0.55, 0.04], [hyper ? 0.95 : 0.65, 0.0]]), C(hyper ? 0x9aa3aa : 0xdfe3e6)); add(r, wing([[-0.07, 0.04], [-0.07, 0.12], [0.07, 0.12], [0.07, 0.04]], 0.006), C(DARK), 0, 0, 0); }
  }
  return g;
}
function owa(P) {
  const g = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const t = truck(g, 0.7, P, 3, (i - 1) * 0.3, 0);
    const r = new THREE.Group(); r.position.set(0, 0.16, -0.15); r.rotation.x = -0.3; t.add(r);
    add(r, BOX(0.03, 0.02, 0.55), C(DARK), 0, 0, 0);
    add(r, wing([[0, 0.25], [0.16, -0.05], [0.16, -0.09], [-0.16, -0.09], [-0.16, -0.05]], 0.012), C(0xb7bcc1), 0, 0.03, 0.05);
  }
  return g;
}
function silo(P) {
  const g = new THREE.Group();
  for (let i = 0; i < 4; i++) { const x = (i % 2 - 0.5) * 0.6, z = (Math.floor(i / 2) - 0.5) * 0.6; add(g, CYL(0.16, 0.18, 0.04, 16), C(0x9aa0a4), x, 0.02, z); add(g, CYL(0.1, 0.1, 0.03, 16), C(DARK), x, 0.05, z); add(g, BOX(0.18, 0.02, 0.22), C(0x80868a), x + 0.18, 0.06, z, 0, 0, 0.9); }
  const t = truck(g, 1.2, P, 7, 0, -0.9); const m = new THREE.Group(); m.position.set(0, 0.15, -0.5); m.rotation.x = -0.05; t.add(m); add(m, CYL(0.06, 0.06, 1.0, 10), C(0x7f8a6c), 0, 0, 0.5, Math.PI / 2);
  return g;
}
function airbase(P) {
  const g = new THREE.Group();
  add(g, BOX(0.3, 0.01, 3.2), C(0x2a2d30), 0, 0.005, 0);
  for (let i = 0; i < 14; i++) add(g, BOX(0.02, 0.002, 0.1), C(WHITE, true), 0, 0.012, -1.5 + i * 0.23);
  add(g, BOX(0.12, 0.01, 2.6), C(0x3a3d40), 0.4, 0.005, 0);
  add(g, BOX(0.5, 0.01, 0.7), C(0x3a3d40), 0.8, 0.005, 0.3);
  for (let i = 0; i < 4; i++) add(g, new THREE.CylinderGeometry(0.11, 0.11, 0.26, 12, 1, false, 0, Math.PI), C(0x7f8780), 1.25, 0.0, -0.6 + i * 0.32, 0, 0, Math.PI / 2);
  add(g, CYL(0.04, 0.05, 0.35, 8), C(0xb8bec2), 0.65, 0.17, -0.7); add(g, CYL(0.07, 0.06, 0.07, 8), C(0x7cf7ff, true), 0.65, 0.37, -0.7);
  for (let i = 0; i < 4; i++) { const j = fighter(i % 2 ? 'F-16' : 'twin', P); j.scale.setScalar(0.35); j.position.set(0.7 + (i % 2) * 0.2, 0.03, 0.15 + Math.floor(i / 2) * 0.3); j.rotation.y = -Math.PI / 2; g.add(j); }
  return g;
}
function hq(P, kind) {
  const g = new THREE.Group();
  if (kind === 'core') {
    add(g, BOX(0.9, 0.22, 0.6), C(0x9aa3aa), 0, 0.11, 0); add(g, BOX(0.5, 0.2, 0.4), C(0x8a939a), -0.1, 0.32, 0);
    for (let i = 0; i < 5; i++) add(g, BOX(0.86, 0.015, 0.005), C(0x7cf7ff, true), 0, 0.05 + i * 0.035, 0.302);
    add(g, new THREE.SphereGeometry(0.16, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), C(0xdfe3e6), 0.28, 0.22, 0.1);
    add(g, CYL(0.012, 0.02, 0.7, 6), C(0x6e777f), -0.3, 0.6, -0.1);
    const s = new THREE.Group(); s.name = 'spin'; s.position.set(0, 0.55, 0); g.add(s);
    add(s, new THREE.TorusGeometry(0.55, 0.012, 6, 48), C(0x7cf7ff, true), 0, 0, 0, Math.PI / 2); add(s, new THREE.TorusGeometry(0.72, 0.008, 6, 48), C(0x7cf7ff, true), 0, 0.05, 0, Math.PI / 2.3);
    return g;
  }
  if (kind === 'ncb') { add(g, new THREE.ConeGeometry(0.7, 0.45, 10), C(0x6f6a5e), 0, 0.22, 0); add(g, BOX(0.18, 0.12, 0.02), C(0xffe14d, true), 0, 0.06, 0.6); add(g, CYL(0.01, 0.01, 0.5, 6), C(0x6e777f), 0.2, 0.6, 0); return g; }
  if (kind === 'cyber') { for (let i = 0; i < 3; i++) { add(g, BOX(0.22, 0.3 + i * 0.1, 0.22), C(0x8a939a), (i - 1) * 0.28, 0.15 + i * 0.05, 0); for (let k = 0; k < 4; k++) add(g, BOX(0.2, 0.01, 0.005), C(0x7cf7ff, true), (i - 1) * 0.28, 0.06 + k * 0.07, 0.112); } return g; }
  for (let i = 0; i < 3; i++) truck(g, 0.55, P, 3, (i - 1) * 0.3, 0);
  add(g, BOX(0.4, 0.14, 0.3), C(P.army), 0, 0.07, -0.5);
  add(g, CYL(0.01, 0.015, 0.6, 6), C(0x6e777f), 0.3, 0.3, -0.5);
  const s = new THREE.Group(); s.name = 'spin'; s.position.set(0, 0.35, -0.2); g.add(s); add(s, new THREE.TorusGeometry(0.45, 0.01, 6, 40), C(0x7cf7ff, true), 0, 0, 0, Math.PI / 2);
  return g;
}
function satellite(type) {
  const g = new THREE.Group();
  add(g, BOX(0.4, 0.4, 0.6), C(FOIL));
  for (const s of [-1, 1]) { add(g, BOX(1.5, 0.02, 0.45), C(0x1b2a4a), s * 1.0, 0, 0); for (let i = 0; i < 5; i++) add(g, BOX(0.005, 0.025, 0.44), C(0x6fa8ff, true), s * (0.35 + i * 0.28), 0, 0); }
  if (type === 'sat_com') add(g, new THREE.SphereGeometry(0.3, 14, 8, 0, Math.PI * 2, 0, Math.PI / 3), C(0xe6e9ec), 0, -0.4, 0, Math.PI);
  else add(g, CYL(0.12, 0.16, 0.25, 12), C(DARK), 0, -0.3, 0);
  return g;
}
function city() {
  const g = new THREE.Group();
  for (let i = 0; i < 30; i++) {
    const h = 0.12 + Math.pow(Math.random(), 2) * 1.0; const r = Math.random() * 1.1, a = Math.random() * 6.28, x = Math.cos(a) * r, z = Math.sin(a) * r;
    add(g, BOX(0.14, h, 0.14), C(0x8d979f), x, h / 2, z);
    for (let k = 0.08; k < h - 0.04; k += 0.08) add(g, BOX(0.142, 0.015, 0.142), C(0xffd08a, true), x, k, z);
  }
  return g;
}
function logistics(P) { const g = new THREE.Group(); for (let i = 0; i < 4; i++) { const t = truck(g, 0.6, P, 3, 0, -i * 0.75); add(t, i % 2 ? BOX(0.2, 0.14, 0.38) : CYL(0.09, 0.09, 0.38, 10), C(i % 2 ? P.army : 0x9aa3aa), 0, 0.2, -0.08, i % 2 ? 0 : Math.PI / 2); } return g; }
function ewUnit(P) { const g = new THREE.Group(); const t = truck(g, 0.75, P, 4); add(t, new THREE.SphereGeometry(0.14, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), C(0xc6ccd1), 0, 0.2, -0.12); for (const x of [-0.07, 0.07]) add(t, CYL(0.005, 0.005, 0.5, 4), C(DARK), x, 0.4, -0.3); add(t, BOX(0.02, 0.02, 0.02), C(0xc77dff, true), 0, 0.33, -0.12); return g; }

// ---------- dispatcher & baking ----------
function buildRaw(nat, type, name) {
  const P = PAL[nat] || PAL.USA;
  switch (type) {
    case 'fighter': { const g = new THREE.Group(); const a = fighter(name, P); g.add(a); const b = fighter(name, P); b.position.set(0.55, -0.02, -0.55); g.add(b); return g; }
    case 'bomber': return bomber(name, P);
    case 'awacs': return awacs(name, P);
    case 'tanker': { const g = airliner(1.5, /Il-78|KC-135|Y-20/.test(name) ? 4 : 2, P); add(g, BOX(0.02, 0.02, 0.35), C(DARK), 0, -0.07, -0.85, 0.35); add(g, BOX(0.02, 0.02, 0.02), C(0xffd54f, true), 0, -0.12, -1.0); return g; }
    case 'mpa': return airliner(1.3, /P-1|P-3/.test(name) ? 4 : 2, P);
    case 'male_drone': return drone(name, P);
    case 'helo': { const g = new THREE.Group(); g.add(helo(name, P)); const b = helo(name, P); b.position.set(0.6, 0, -0.5); g.add(b); return g; }
    case 'carrier': return carrier(name, P);
    case 'amphib': return /LPD|071|Ropucha|San Antonio/.test(name) ? amphibLPD(name, P) : carrier(name, P);
    case 'destroyer': return warship(name, P, 'destroyer');
    case 'frigate': return warship(name, P, 'frigate');
    case 'aux': return aux(name, P);
    case 'ssn': return sub(name, P);
    case 'ssbn': return sub(name, P, true);
    case 'fac': return fac(name, P);
    case 'usv': return usv();
    case 'tank': { const g = new THREE.Group(); for (let i = 0; i < 3; i++) { const t = tank(name, P); t.position.set((i - 1) * 0.5, 0, -Math.abs(i - 1) * 0.4); g.add(t); } return g; }
    case 'sph': { const g = new THREE.Group(); for (let i = 0; i < 2; i++) { const t = tank(name, P, 'sph'); t.position.set((i - 0.5) * 0.5, 0, 0); g.add(t); } return g; }
    case 'mlrs': { const g = new THREE.Group(); for (let i = 0; i < 2; i++) { const t = truck(g, 0.8, P, 3, (i - 0.5) * 0.35, 0); const r = new THREE.Group(); r.position.set(0, 0.14, -0.2); r.rotation.x = -0.5; t.add(r); add(r, BOX(0.2, 0.14, 0.42), C(P.army), 0, 0.07, 0.21); for (let k = 0; k < 6; k++) add(r, new THREE.CircleGeometry(0.022, 8), C(DARK), (k % 3 - 1) * 0.055, 0.04 + Math.floor(k / 3) * 0.06, 0.421); } return g; }
    case 'infantry': return soldiers(P);
    case 'dome': case 'mrsam': case 'lrsam': case 'bmd': return samTEL(P, type);
    case 'laser': return laser(P);
    case 'ewr': return radar(P);
    case 'cruise': return launcherTEL(name, P);
    case 'hypersonic': return launcherTEL(name, P, true);
    case 'owa': return owa(P);
    case 'icbm': return silo(P);
    case 'airbase': return airbase(P);
    case 'core': case 'ncb': case 'cyber': case 'node': return hq(P, type);
    case 'sat_isr': case 'sat_com': return satellite(type);
    case 'city': return city();
    case 'logistics': return logistics(P);
    case 'ew': return ewUnit(P);
    default: return hq(P, 'node');
  }
}

const SOLID = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.45 });
const GLOWM = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
export const WRECK = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 1, emissive: 0x220800, emissiveIntensity: 0.6 });

function mergeList(list) {
  let n = 0; for (const it of list) n += it.p.length;
  if (!n) return null;
  const pos = new Float32Array(n), nor = new Float32Array(n), col = new Float32Array(n); let o = 0;
  for (const it of list) { pos.set(it.p, o); nor.set(it.n, o); col.set(it.c, o); o += it.p.length; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeBoundingSphere(); return g;
}
function bake(root) {
  root.updateMatrixWorld(true);
  const solid = [], glow = [], spins = [];
  const inSpin = (o) => { let p = o; while (p && p !== root) { if (p.name === 'spin') return p; p = p.parent; } return null; };
  root.traverse(o => { if (o.name === 'spin' && !inSpin(o.parent || root)) spins.push(o); });
  root.traverse(o => {
    if (!o.isMesh || inSpin(o)) return;
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    g.applyMatrix4(o.matrixWorld);
    if (!g.attributes.normal) g.computeVertexNormals();
    const det = o.matrixWorld.determinant();
    const c = o.material.color; const cnt = g.attributes.position.count; const col = new Float32Array(cnt * 3);
    for (let i = 0; i < cnt; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    const it = { p: g.attributes.position.array, n: g.attributes.normal.array, c: col };
    if (det < 0) { /* mirrored: flip winding */ const p = it.p, nn = it.n; for (let i = 0; i < p.length; i += 9) for (let k = 0; k < 3; k++) { const t = p[i + 3 + k]; p[i + 3 + k] = p[i + 6 + k]; p[i + 6 + k] = t; const u = nn[i + 3 + k]; nn[i + 3 + k] = nn[i + 6 + k]; nn[i + 6 + k] = u; } }
    (o.material.userData.glow ? glow : solid).push(it);
  });
  const spinData = spins.map(s => { const m = new THREE.Matrix4().copy(s.matrixWorld); const inner = new THREE.Group(); s.children.forEach(ch => inner.add(ch.clone())); inner.position.set(0, 0, 0); return { m, baked: bakeSpin(inner) }; });
  return { solid: mergeList(solid), glow: mergeList(glow), spins: spinData };
}
function bakeSpin(g) { const r = new THREE.Group(); r.add(g); const b = { solid: [], glow: [] }; r.updateMatrixWorld(true); r.traverse(o => { if (!o.isMesh) return; const geo = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrixWorld); const c = o.material.color, cnt = geo.attributes.position.count, col = new Float32Array(cnt * 3); for (let i = 0; i < cnt; i++) col.set([c.r, c.g, c.b], i * 3); (o.material.userData.glow ? b.glow : b.solid).push({ p: geo.attributes.position.array, n: geo.attributes.normal.array, c: col }); }); return { solid: mergeList(b.solid), glow: mergeList(b.glow) }; }

const BAKED = new Map();
function variantKey(type, name) {
  const tags = [/F-35|J-20|J-35|F-22/, /Rafale|J-10|Mirage|Tejas/, /F-16|JF-17|F-CK|F-2|MiG-29K/, /B-2/, /Tu-95/, /Tu-160|B-1/, /H-6/, /Su-24|Su-34|F-15I/, /Erieye|Netra/, /KJ-500|E-2/, /Il-78|KC-135|Y-20/, /P-1|P-3/, /Triton|WZ-7/, /055|Ticonderoga|cruiser/, /corvette|Buyan|Karakurt|Tuo|Sa’ar|056/, /Izumo|Kaga|America|Wasp|075|LHA/, /Vikrant|Vikramaditya|Liaoning|Shandong/, /LPD|071|Ropucha|San Antonio/, /midget|Ghadir/, /Coast Guard|CCG/, /anti-ship|Harpoon|Type 12|Neptune|Bastion|Qeshm|HF-3|Hodeidah|SSM/i];
  return type + ':' + tags.map(r => r.test(name) ? 1 : 0).join('');
}
export const BRAIN_H = 3.4;
function aiBrain(nation) {
  const col = new THREE.Color(NATIONS[nation].color);
  const add2 = (geo, mat, y = 0) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; return m; };
  const g = new THREE.Group();
  const glow = (o = 0.9) => new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  g.add(add2(new THREE.CylinderGeometry(0.4, 0.45, 0.08, 24), new THREE.MeshStandardMaterial({ color: 0x5a646e, metalness: 0.6, roughness: 0.4 }), 0.04));
  g.add(add2(new THREE.TorusGeometry(0.42, 0.02, 8, 40).rotateX(Math.PI / 2), glow(1), 0.09));
  g.add(add2(new THREE.CylinderGeometry(0.06, 0.35, BRAIN_H, 24, 1, true), glow(0.16), BRAIN_H / 2));
  const s = new THREE.Group(); s.name = 'spin'; s.position.y = BRAIN_H; g.add(s);
  s.add(new THREE.Mesh(new THREE.SphereGeometry(0.42, 24, 16), glow(0.95)));
  s.add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(0.85, 1)), new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, toneMapped: false })));
  for (const [r, rx, rz] of [[1.15, Math.PI / 2, 0], [1.3, 1.1, 0.5], [1.45, 0.4, -0.7]]) { const t = new THREE.Mesh(new THREE.TorusGeometry(r, 0.025, 6, 64), glow(0.8)); t.rotation.set(rx, 0, rz); s.add(t); }
  const pts = []; for (let i = 0; i < 40; i++) { const v = new THREE.Vector3().randomDirection().multiplyScalar(0.5 + Math.random() * 0.4); pts.push(v.x, v.y, v.z); }
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  s.add(new THREE.Points(pg, new THREE.PointsMaterial({ color: 0xffffff, size: 0.07, transparent: true, blending: THREE.AdditiveBlending })));
  return g;
}
export function buildModel(nation, type, name = '') {
  if (type === 'core') return aiBrain(nation);
  const key = nation + '|' + variantKey(type, name);
  let b = BAKED.get(key);
  if (!b) { b = bake(buildRaw(nation, type, name)); BAKED.set(key, b); }
  const g = new THREE.Group();
  if (b.solid) { const m = new THREE.Mesh(b.solid, SOLID); m.userData.solid = true; g.add(m); }
  if (b.glow) { const m = new THREE.Mesh(b.glow, GLOWM); m.userData.glowPart = true; g.add(m); }
  for (const s of b.spins) {
    const holder = new THREE.Group(); holder.matrixAutoUpdate = false; holder.matrix.copy(s.m); g.add(holder);
    const spin = new THREE.Group(); spin.name = 'spin'; holder.add(spin);
    if (s.baked.solid) { const m = new THREE.Mesh(s.baked.solid, SOLID); m.userData.solid = true; spin.add(m); }
    if (s.baked.glow) { const m = new THREE.Mesh(s.baked.glow, GLOWM); m.userData.glowPart = true; spin.add(m); }
  }
  return g;
}

// projectile mesh (shared)
let MISSILE_GEO = null;
export function missileMesh() {
  if (!MISSILE_GEO) { const g = new THREE.Group(); add(g, latheZ([[-0.25, 0.03], [-0.2, 0.035], [0.15, 0.035], [0.25, 0.0]], 8), C(0xe8ecef)); add(g, wing([[-0.08, -0.25], [-0.06, -0.17], [0.06, -0.17], [0.08, -0.25]], 0.006), C(DARK)); add(g, fin([[0, -0.25], [0, -0.17], [0.07, -0.23], [0.07, -0.26]], 0.006), C(DARK)); MISSILE_GEO = bake(g).solid; }
  return new THREE.Mesh(MISSILE_GEO, SOLID);
}

// ---------- silhouette icons ----------
function P(g, fn) { g.beginPath(); fn(); }
const SIL = {
  jet(g) { P(g, () => { g.moveTo(0, -30); g.lineTo(5, -14); g.lineTo(5, -4); g.lineTo(28, 10); g.lineTo(28, 15); g.lineTo(5, 9); g.lineTo(4, 20); g.lineTo(12, 26); g.lineTo(12, 29); g.lineTo(0, 26); g.lineTo(-12, 29); g.lineTo(-12, 26); g.lineTo(-4, 20); g.lineTo(-5, 9); g.lineTo(-28, 15); g.lineTo(-28, 10); g.lineTo(-5, -4); g.lineTo(-5, -14); g.closePath(); }); g.fill(); },
  bomber(g) { P(g, () => { g.moveTo(0, -22); g.lineTo(32, 12); g.lineTo(26, 18); g.lineTo(16, 12); g.lineTo(8, 18); g.lineTo(0, 12); g.lineTo(-8, 18); g.lineTo(-16, 12); g.lineTo(-26, 18); g.lineTo(-32, 12); g.closePath(); }); g.fill(); },
  awacs(g) { SIL.jet(g); g.save(); g.globalCompositeOperation = 'destination-out'; P(g, () => g.arc(0, 4, 11, 0, 7)); g.fill(); g.restore(); P(g, () => g.arc(0, 4, 9, 0, 7)); g.lineWidth = 4; g.stroke(); P(g, () => { g.moveTo(-9, 4); g.lineTo(9, 4); }); g.stroke(); },
  drone(g) { P(g, () => { g.rect(-3, -22, 6, 40); }); g.fill(); P(g, () => { g.rect(-32, -6, 64, 6); }); g.fill(); P(g, () => { g.moveTo(-3, 16); g.lineTo(-13, 24); g.lineTo(-11, 26); g.lineTo(0, 20); g.lineTo(11, 26); g.lineTo(13, 24); g.lineTo(3, 16); g.closePath(); }); g.fill(); },
  owa(g) { for (const [x, y, k] of [[-14, 8, .7], [14, 8, .7], [0, -8, 1]]) { P(g, () => { g.moveTo(x, y - 14 * k); g.lineTo(x + 14 * k, y + 10 * k); g.lineTo(x, y + 5 * k); g.lineTo(x - 14 * k, y + 10 * k); g.closePath(); }); g.fill(); } },
  ship(g) { P(g, () => { g.moveTo(0, -32); g.quadraticCurveTo(9, -16, 8, 6); g.lineTo(7, 30); g.lineTo(-7, 30); g.lineTo(-8, 6); g.quadraticCurveTo(-9, -16, 0, -32); }); g.fill(); g.save(); g.fillStyle = 'rgba(4,10,20,.85)'; g.fillRect(-4, -6, 8, 14); g.beginPath(); g.arc(0, -18, 2.5, 0, 7); g.fill(); g.restore(); },
  ship2(g) { g.save(); g.scale(0.8, 0.8); SIL.ship(g); g.restore(); },
  carrier(g) { P(g, () => { g.moveTo(-8, -32); g.lineTo(12, -32); g.lineTo(14, 30); g.lineTo(-12, 30); g.lineTo(-14, 0); g.closePath(); }); g.fill(); g.save(); g.strokeStyle = 'rgba(4,10,20,.85)'; g.lineWidth = 2; g.setLineDash([4, 3]); P(g, () => { g.moveTo(-10, 26); g.lineTo(4, -28); }); g.stroke(); g.fillStyle = 'rgba(4,10,20,.85)'; g.fillRect(8, -2, 4, 12); g.restore(); },
  sub(g) { P(g, () => { g.ellipse(0, 4, 7, 28, 0, 0, 7); }); g.fill(); P(g, () => { g.rect(-12, 18, 24, 3); }); g.fill(); g.save(); g.fillStyle = 'rgba(4,10,20,.85)'; P(g, () => g.ellipse(0, -6, 3, 6, 0, 0, 7)); g.fill(); g.restore(); },
  ssbn(g) { SIL.sub(g); g.save(); g.fillStyle = '#ffe14d'; for (let i = 0; i < 4; i++) { P(g, () => g.arc(0, 0 + i * 6, 1.8, 0, 7)); g.fill(); } g.restore(); },
  boat(g) { for (const x of [-14, 0, 14]) { P(g, () => { g.moveTo(x, -16 + Math.abs(x) * 0.6); g.lineTo(x + 5, 0 + Math.abs(x) * 0.6); g.lineTo(x + 4, 14 + Math.abs(x) * 0.6); g.lineTo(x - 4, 14 + Math.abs(x) * 0.6); g.lineTo(x - 5, 0 + Math.abs(x) * 0.6); g.closePath(); }); g.fill(); } },
  usv(g) { SIL.boat(g); g.save(); g.strokeStyle = 'currentColor'; g.lineWidth = 2; for (const r of [20, 26]) { P(g, () => g.arc(0, -10, r, Math.PI * 1.2, Math.PI * 1.8)); g.stroke(); } g.restore(); },
  tank(g) { P(g, () => g.roundRect(-14, -18, 28, 38, 3)); g.fill(); g.save(); g.fillStyle = 'rgba(4,10,20,.85)'; P(g, () => g.roundRect(-8, -6, 16, 16, 4)); g.fill(); g.restore(); P(g, () => g.rect(-2, -34, 4, 30)); g.fill(); P(g, () => g.roundRect(-7, -5, 14, 14, 4)); g.fill(); },
  artillery(g) { P(g, () => g.roundRect(-13, -6, 26, 30, 3)); g.fill(); P(g, () => g.roundRect(-8, -8, 16, 14, 4)); g.fill(); P(g, () => { g.save(); g.translate(0, -2); g.rotate(-0.0); g.rect(-2.5, -34, 5, 32); g.restore(); }); g.fill(); },
  mlrs(g) { P(g, () => g.roundRect(-10, 8, 20, 18, 2)); g.fill(); P(g, () => g.roundRect(-12, -26, 24, 30, 2)); g.fill(); g.save(); g.fillStyle = 'rgba(4,10,20,.85)'; for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { P(g, () => g.arc(-6 + i * 6, -18 + j * 10, 2.2, 0, 7)); g.fill(); } g.restore(); },
  launcher(g) { P(g, () => g.roundRect(-10, 6, 20, 22, 2)); g.fill(); P(g, () => { g.moveTo(0, -34); g.lineTo(5, -24); g.lineTo(5, 8); g.lineTo(-5, 8); g.lineTo(-5, -24); g.closePath(); }); g.fill(); P(g, () => { g.moveTo(-5, 2); g.lineTo(-11, 10); g.lineTo(-5, 8); g.moveTo(5, 2); g.lineTo(11, 10); g.lineTo(5, 8); }); g.fill(); },
  hyper(g) { P(g, () => { g.moveTo(0, -34); g.lineTo(12, 20); g.lineTo(0, 12); g.lineTo(-12, 20); g.closePath(); }); g.fill(); g.save(); g.strokeStyle = 'currentColor'; g.lineWidth = 2.5; for (const x of [-18, 18]) { P(g, () => { g.moveTo(x, -10); g.lineTo(x * 0.7, 26); }); g.stroke(); } g.restore(); },
  infantry(g) { P(g, () => g.arc(0, -20, 7, 0, 7)); g.fill(); P(g, () => { g.moveTo(-10, -10); g.lineTo(10, -10); g.lineTo(8, 10); g.lineTo(10, 30); g.lineTo(3, 30); g.lineTo(0, 14); g.lineTo(-3, 30); g.lineTo(-10, 30); g.lineTo(-8, 10); g.closePath(); }); g.fill(); P(g, () => { g.save(); g.translate(10, -4); g.rotate(-0.6); g.rect(-2, -16, 3.5, 26); g.restore(); }); g.fill(); },
  shield(g, n) { P(g, () => { g.moveTo(0, -30); g.lineTo(24, -20); g.quadraticCurveTo(22, 14, 0, 30); g.quadraticCurveTo(-22, 14, -24, -20); g.closePath(); }); g.fill(); g.save(); g.fillStyle = 'rgba(4,10,20,.9)'; P(g, () => { g.moveTo(0, -18); g.lineTo(4, -8); g.lineTo(4, 14); g.lineTo(-4, 14); g.lineTo(-4, -8); g.closePath(); }); g.fill(); for (let i = 0; i < n; i++) { P(g, () => g.rect(-14 + i * 0, 18 - i * 5, 28, 2)); } g.restore(); g.save(); g.strokeStyle = 'rgba(4,10,20,.9)'; g.lineWidth = 2.5; for (let i = 0; i < n; i++) { P(g, () => g.arc(0, 2, 10 + i * 5, Math.PI * 1.15, Math.PI * 1.85)); g.stroke(); } g.restore(); },
  shield1(g) { SIL.shield(g, 1); }, shield2(g) { SIL.shield(g, 2); }, shield3(g) { SIL.shield(g, 3); }, shield4(g) { SIL.shield(g, 4); },
  laser(g) { SIL.shield(g, 0); g.save(); g.strokeStyle = '#fff'; g.lineWidth = 3; P(g, () => { g.moveTo(-18, 22); g.lineTo(22, -26); }); g.stroke(); g.restore(); },
  radar(g) { P(g, () => { g.moveTo(-26, -14); g.quadraticCurveTo(0, 18, 26, -14); g.lineTo(20, -18); g.quadraticCurveTo(0, 8, -20, -18); g.closePath(); }); g.fill(); P(g, () => g.rect(-3, 0, 6, 24)); g.fill(); P(g, () => g.rect(-14, 22, 28, 6)); g.fill(); g.save(); g.strokeStyle = 'currentColor'; g.lineWidth = 2.5; for (const r of [10, 17]) { P(g, () => g.arc(0, -10, r, Math.PI * 1.25, Math.PI * 1.75)); g.stroke(); } g.restore(); },
  sat(g) { P(g, () => g.rect(-6, -8, 12, 16)); g.fill(); P(g, () => { g.rect(-30, -6, 20, 12); g.rect(10, -6, 20, 12); }); g.fill(); g.save(); g.strokeStyle = 'rgba(4,10,20,.9)'; g.lineWidth = 1.5; for (const x of [-25, -20, -15, 15, 20, 25]) { P(g, () => { g.moveTo(x, -6); g.lineTo(x, 6); }); g.stroke(); } g.restore(); P(g, () => g.arc(0, 14, 4, 0, 7)); g.fill(); },
  satcom(g) { SIL.sat(g); P(g, () => { g.moveTo(-12, -24); g.quadraticCurveTo(0, -10, 12, -24); g.closePath(); }); g.fill(); },
  core(g) { P(g, () => g.roundRect(-18, -18, 36, 36, 6)); g.fill(); g.save(); g.fillStyle = 'rgba(4,10,20,.9)'; P(g, () => g.roundRect(-11, -11, 22, 22, 3)); g.fill(); g.restore(); for (let i = -2; i <= 2; i++) { for (const [x, y, w, h] of [[i * 6 - 1.5, -26, 3, 8], [i * 6 - 1.5, 18, 3, 8], [-26, i * 6 - 1.5, 8, 3], [18, i * 6 - 1.5, 8, 3]]) { P(g, () => g.rect(x, y, w, h)); g.fill(); } } g.font = '800 13px Rajdhani,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('AI', 0, 1); },
  node(g) { const pts = [[0, -20], [-20, 14], [20, 14], [0, 2]]; g.save(); g.strokeStyle = 'currentColor'; g.lineWidth = 3.5; P(g, () => { for (const [x, y] of pts.slice(0, 3)) { g.moveTo(0, 2); g.lineTo(x, y); } g.moveTo(-20, 14); g.lineTo(20, 14); g.lineTo(0, -20); g.closePath(); }); g.stroke(); g.restore(); for (const [x, y] of pts) { P(g, () => g.arc(x, y, 6, 0, 7)); g.fill(); } },
  cyber(g) { P(g, () => g.roundRect(-16, -4, 32, 26, 4)); g.fill(); g.save(); g.strokeStyle = 'currentColor'; g.lineWidth = 5; P(g, () => g.arc(0, -6, 11, Math.PI, 0)); g.stroke(); g.fillStyle = 'rgba(4,10,20,.9)'; P(g, () => g.arc(0, 7, 4, 0, 7)); g.fill(); g.fillRect(-1.5, 8, 3, 8); g.restore(); },
  ncb(g) { P(g, () => { g.moveTo(-26, 26); g.lineTo(-26, 0); g.quadraticCurveTo(0, -26, 26, 0); g.lineTo(26, 26); g.closePath(); }); g.fill(); g.save(); g.fillStyle = '#ffe14d'; SIL.trefoil(g, 0, 6, 11); g.restore(); },
  trefoil(g, x = 0, y = 0, r = 22) { for (let i = 0; i < 3; i++) { const a = -Math.PI / 2 + i * Math.PI * 2 / 3; P(g, () => { g.moveTo(x + Math.cos(a - 0.5) * r * 0.3, y + Math.sin(a - 0.5) * r * 0.3); g.arc(x, y, r, a - 0.5, a + 0.5); g.lineTo(x + Math.cos(a + 0.5) * r * 0.3, y + Math.sin(a + 0.5) * r * 0.3); g.closePath(); }); g.fill(); } P(g, () => g.arc(x, y, r * 0.18, 0, 7)); g.fill(); },
  nuke(g) { g.save(); g.fillStyle = '#ffe14d'; SIL.trefoil(g, 0, 0, 26); g.restore(); },
  airbase(g) { P(g, () => { g.save(); g.rotate(-0.5); g.rect(-5, -32, 10, 64); g.restore(); }); g.fill(); g.save(); g.fillStyle = 'rgba(4,10,20,.9)'; g.rotate(-0.5); for (let i = -3; i <= 3; i++) g.fillRect(-0.8, i * 8 - 2, 1.6, 4); g.restore(); g.save(); g.translate(14, -10); g.scale(0.45, 0.45); SIL.jet(g); g.restore(); },
  ew(g) { P(g, () => { g.moveTo(4, -30); g.lineTo(-12, 2); g.lineTo(0, 2); g.lineTo(-6, 30); g.lineTo(14, -6); g.lineTo(2, -6); g.closePath(); }); g.fill(); g.save(); g.strokeStyle = 'currentColor'; g.lineWidth = 2.5; for (const r of [20, 27]) { P(g, () => g.arc(0, 0, r, -0.6, 0.6)); g.stroke(); P(g, () => g.arc(0, 0, r, Math.PI - 0.6, Math.PI + 0.6)); g.stroke(); } g.restore(); },
  truck(g) { P(g, () => g.roundRect(-10, -26, 20, 14, 3)); g.fill(); P(g, () => g.roundRect(-12, -10, 24, 38, 2)); g.fill(); },
  city(g) { for (const [x, w, h] of [[-26, 10, 22], [-14, 10, 36], [-2, 12, 48], [12, 10, 30], [24, 8, 18]]) { P(g, () => g.rect(x - w / 2 + 2, 26 - h, w, h)); g.fill(); } },
};

const ICON_CACHE = new Map();
export function iconTexture(nation, type, state = 'ok') {
  const key = nation + type + state;
  if (ICON_CACHE.has(key)) return ICON_CACHE.get(key);
  const T = TYPES[type], N = NATIONS[nation];
  const S = 128, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
  const dead = state === 'dead';
  const col = dead ? '#6b6b6b' : type === 'city' ? '#ffd27a' : N.color;
  g.translate(S / 2, S / 2);
  // disc
  g.fillStyle = 'rgba(3,9,18,0.82)'; g.beginPath(); g.arc(0, 0, 50, 0, 7); g.fill();
  g.shadowColor = col; g.shadowBlur = dead ? 0 : 14;
  g.strokeStyle = col; g.lineWidth = 5; g.beginPath(); g.arc(0, 0, 50, 0, 7); g.stroke();
  g.shadowBlur = 0;
  // flag arc
  if (type !== 'city' && !dead) {
    const f = N.flag; const a0 = Math.PI * 0.62, a1 = Math.PI * 0.38 + Math.PI * 2 - Math.PI * 2; const span = Math.PI * 0.76; const st = Math.PI / 2 - span / 2;
    f.forEach((fc, i) => { g.strokeStyle = fc; g.lineWidth = 7; g.beginPath(); g.arc(0, 0, 58, st + (span / f.length) * i, st + (span / f.length) * (i + 1)); g.stroke(); });
  }
  // category ring marks
  if (T.cat === 'strategic' && !dead) { g.strokeStyle = '#ffe14d'; g.setLineDash([6, 5]); g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 43, 0, 7); g.stroke(); g.setLineDash([]); }
  // silhouette
  g.fillStyle = dead ? '#8a8a8a' : '#f2f8ff'; g.strokeStyle = g.fillStyle;
  g.save(); g.scale(1.15, 1.15); (SIL[T.icon] || SIL.node)(g); g.restore();
  if (dead) { g.strokeStyle = '#ff3b3b'; g.lineWidth = 7; g.beginPath(); g.moveTo(-32, -32); g.lineTo(32, 32); g.moveTo(32, -32); g.lineTo(-32, 32); g.stroke(); }
  if (state === 'jam') { g.strokeStyle = '#c77dff'; g.lineWidth = 4; g.setLineDash([8, 6]); g.beginPath(); g.arc(0, 0, 60, 0, 7); g.stroke(); }
  if (state === 'alert') { g.strokeStyle = '#ff2d55'; g.lineWidth = 6; g.beginPath(); g.arc(0, 0, 61, 0, 7); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  ICON_CACHE.set(key, t); return t;
}


SIL.helo = (g) => { P(g, () => g.ellipse(0, 4, 8, 16, 0, 0, 7)); g.fill(); P(g, () => g.rect(-2, 14, 4, 18)); g.fill(); P(g, () => g.rect(-8, 28, 16, 3)); g.fill(); g.save(); g.strokeStyle = 'currentColor'; g.lineWidth = 3; P(g, () => { g.moveTo(-28, -16); g.lineTo(28, 24); g.moveTo(28, -16); g.lineTo(-28, 24); }); g.stroke(); g.restore(); };
SIL.tanker = (g) => { SIL.airliner(g); g.save(); g.strokeStyle = 'currentColor'; g.lineWidth = 3; P(g, () => { g.moveTo(0, 24); g.lineTo(0, 34); }); g.stroke(); P(g, () => g.arc(0, 34, 3, 0, 7)); g.fill(); g.restore(); };
SIL.airliner = (g) => { P(g, () => { g.moveTo(0, -30); g.lineTo(4, -22); g.lineTo(4, -4); g.lineTo(30, 6); g.lineTo(30, 10); g.lineTo(4, 6); g.lineTo(3, 20); g.lineTo(11, 26); g.lineTo(11, 29); g.lineTo(0, 27); g.lineTo(-11, 29); g.lineTo(-11, 26); g.lineTo(-3, 20); g.lineTo(-4, 6); g.lineTo(-30, 10); g.lineTo(-30, 6); g.lineTo(-4, -4); g.lineTo(-4, -22); g.closePath(); }); g.fill(); };
SIL.mpa = (g) => { SIL.airliner(g); g.save(); g.strokeStyle = 'currentColor'; g.lineWidth = 2.5; for (const r of [8, 14]) { P(g, () => g.arc(0, 36, r, Math.PI * 1.15, Math.PI * 1.85)); g.stroke(); } g.restore(); };
SIL.amphib = (g) => { P(g, () => g.roundRect(-11, -30, 22, 60, 3)); g.fill(); g.save(); g.fillStyle = 'rgba(4,10,20,.85)'; g.fillRect(4, -6, 5, 14); g.fillRect(-7, 16, 14, 10); g.restore(); };
SIL.aux = (g) => { SIL.ship(g); g.save(); g.strokeStyle = 'rgba(4,10,20,.85)'; g.lineWidth = 2; for (const y of [-14, -2, 10]) { P(g, () => { g.moveTo(-7, y); g.lineTo(7, y); }); g.stroke(); } g.restore(); };

// ---------- coverage domes for air defence ----------
export function buildCoverage(nation, rangeDeg, kind) {
  const r = (rangeDeg * Math.PI / 180) * R;
  const col = new THREE.Color(NATIONS[nation].color);
  const g = new THREE.Group();
  const shell = new THREE.Mesh(new THREE.SphereGeometry(r, 40, 14, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: kind === 'bmd' ? 0.025 : 0.035, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  shell.scale.y = kind === 'bmd' ? 0.6 : 0.32; g.add(shell);
  const wire = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 6, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: col, wireframe: true, transparent: true, opacity: 0.045, depthWrite: false }));
  wire.scale.y = shell.scale.y; g.add(wire);
  const ring = new THREE.Mesh(new THREE.RingGeometry(r * 0.985, r, 96),
    new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; g.add(ring);
  g.userData.shell = shell;
  return g;
}

export function buildJammer(rangeDeg) {
  const r = (rangeDeg * Math.PI / 180) * R;
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 16), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { t: { value: 0 } },
    vertexShader: `varying vec3 vP; varying vec3 vN; varying vec3 vV; void main(){ vP=position; vN=normalize(normalMatrix*normal); vec4 mv=modelViewMatrix*vec4(position,1.); vV=-mv.xyz; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `uniform float t; varying vec3 vP; varying vec3 vN; varying vec3 vV;
      float h(vec3 p){ return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453); }
      void main(){ float f=1.0-abs(dot(vN,normalize(vV))); float s=step(0.5,fract(vP.y*1.6+t*3.0)); float n=h(floor(vP*3.0)+floor(t*12.0));
        gl_FragColor=vec4(0.75,0.35,1.0, (pow(f,2.5)*0.35+s*0.03+n*0.04)); }`,
  }));
  m.scale.y = 0.5;
  return m;
}
