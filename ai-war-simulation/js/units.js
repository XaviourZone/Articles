import * as THREE from 'three';
import { FACTIONS, TYPES } from './data.js';
import { R } from './terrain.js';

// ---------- shared materials ----------
const MAT = {};
function mats(side) {
  if (MAT[side]) return MAT[side];
  const f = FACTIONS[side];
  const base = new THREE.Color(side === 'A' ? 0x5d7486 : 0x7a5f56);
  MAT[side] = {
    hull: new THREE.MeshStandardMaterial({ color: base, roughness: 0.6, metalness: 0.5 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x23292f, roughness: 0.7, metalness: 0.4 }),
    accent: new THREE.MeshStandardMaterial({ color: f.color, emissive: f.color, emissiveIntensity: 1.4, roughness: 0.4 }),
    glow: new THREE.MeshBasicMaterial({ color: f.color, transparent: true, opacity: 0.9 }),
    deck: new THREE.MeshStandardMaterial({ color: 0x3a4148, roughness: 0.9 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x9fe8ff, emissive: 0x2a9fd6, emissiveIntensity: 0.8, roughness: 0.1, metalness: 0.9 }),
  };
  return MAT[side];
}
export const WRECK = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 1, emissive: 0x220800, emissiveIntensity: 0.6 });

const box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
const cyl = (rt, rb, h, m, s = 10) => new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, s), m);

function hullShape(len, beam) {
  const s = new THREE.Shape();
  s.moveTo(-beam / 2, -len / 2); s.lineTo(beam / 2, -len / 2); s.lineTo(beam / 2, len * 0.25);
  s.quadraticCurveTo(beam * 0.35, len * 0.45, 0, len / 2); s.quadraticCurveTo(-beam * 0.35, len * 0.45, -beam / 2, len * 0.25);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: beam * 0.45, bevelEnabled: false });
  g.rotateX(-Math.PI / 2); // shape Y -> -Z ... make bow toward +Z
  g.rotateY(Math.PI);
  g.translate(0, 0, 0);
  return g;
}

// Every builder returns a Group with nose toward +Z and up +Y. Sizes in world units (globe R=100).
const BUILD = {
  core(m) {
    const g = new THREE.Group();
    const base = cyl(1.4, 1.7, 0.6, m.dark, 6); base.position.y = 0.3; g.add(base);
    const tower = cyl(0.7, 0.9, 2.2, m.hull, 6); tower.position.y = 1.6; g.add(tower);
    const crown = cyl(0.3, 0.7, 0.6, m.accent, 6); crown.position.y = 3; g.add(crown);
    const spin = new THREE.Group(); spin.name = 'spin'; spin.position.y = 1.8;
    const t1 = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.05, 6, 48), m.glow); t1.rotation.x = Math.PI / 2; spin.add(t1);
    const t2 = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.035, 6, 48), m.glow); t2.rotation.x = Math.PI / 2.4; spin.add(t2);
    g.add(spin);
    const beam = cyl(0.05, 0.05, 6, m.glow, 6); beam.position.y = 4.5; beam.material = m.glow; g.add(beam);
    return g;
  },
  node(m) {
    const g = new THREE.Group();
    const b = box(1.1, 0.5, 0.8, m.hull); b.position.y = 0.25; g.add(b);
    const a = cyl(0.04, 0.04, 1.4, m.dark); a.position.set(0.3, 1, 0); g.add(a);
    const spin = new THREE.Group(); spin.name = 'spin'; spin.position.y = 0.7;
    const t = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.04, 6, 32), m.glow); t.rotation.x = Math.PI / 2; spin.add(t); g.add(spin);
    const l = box(0.9, 0.05, 0.05, m.accent); l.position.set(0, 0.52, 0.41); g.add(l);
    return g;
  },
  ncb(m) { const g = BUILD.node(m); g.scale.setScalar(1.2); const d = new THREE.Mesh(new THREE.SphereGeometry(0.7, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), m.dark); g.add(d); return g; },
  cyber(m) {
    const g = new THREE.Group();
    for (let i = 0; i < 3; i++) { const r = box(0.3, 1 + i * 0.2, 0.3, m.hull); r.position.set(-0.4 + i * 0.4, 0.5 + i * 0.1, 0); g.add(r); const s = box(0.31, 0.05, 0.31, m.accent); s.position.set(-0.4 + i * 0.4, 0.8 + i * 0.2, 0); g.add(s); }
    return g;
  },
  ewr(m) {
    const g = new THREE.Group();
    const b = cyl(0.3, 0.45, 1.2, m.hull, 8); b.position.y = 0.6; g.add(b);
    const spin = new THREE.Group(); spin.name = 'spin'; spin.position.y = 1.35;
    const dish = box(1.6, 0.6, 0.08, m.dark); spin.add(dish);
    const face = box(1.5, 0.5, 0.02, m.accent); face.position.z = 0.05; spin.add(face);
    g.add(spin); return g;
  },
  launcherTruck(m, tubes = 4, tilt = 0.9, long = 1.4) {
    const g = new THREE.Group();
    const cab = box(0.5, 0.35, 0.4, m.hull); cab.position.set(0, 0.25, long / 2); g.add(cab);
    const bed = box(0.55, 0.2, long, m.dark); bed.position.set(0, 0.15, 0); g.add(bed);
    const rack = new THREE.Group(); rack.position.set(0, 0.35, -long / 2 + 0.1); rack.rotation.x = -tilt;
    for (let i = 0; i < tubes; i++) { const t = cyl(0.08, 0.08, long * 0.9, m.hull, 8); t.rotation.x = Math.PI / 2; t.position.set((i % 2 - 0.5) * 0.2, Math.floor(i / 2) * 0.18, long * 0.45); rack.add(t); }
    g.add(rack); return g;
  },
  dome(m) { const g = BUILD.launcherTruck(m, 6, 0.7, 1.0); const r = BUILD.ewr(m); r.scale.setScalar(0.45); r.position.set(1, 0, 0); g.add(r); return g; },
  mrsam(m) { const g = BUILD.launcherTruck(m, 4, 0.9, 1.3); return g; },
  lrsam(m) {
    const g = new THREE.Group();
    for (let i = 0; i < 3; i++) { const l = BUILD.launcherTruck(m, 4, 1.4, 1.5); l.position.set((i - 1) * 0.9, 0, 0); g.add(l); }
    const r = BUILD.ewr(m); r.scale.setScalar(0.6); r.position.set(0, 0, -1.6); g.add(r); return g;
  },
  bmd(m) { const g = BUILD.launcherTruck(m, 8, 1.2, 1.5); const r = box(1.4, 0.9, 0.2, m.accent); r.position.set(1.2, 0.6, 0); g.add(r); return g; },
  cruise(m) { return BUILD.launcherTruck(m, 4, 0.5, 1.6); },
  hypersonic(m) { const g = BUILD.launcherTruck(m, 1, 1.3, 2); g.scale.setScalar(1.1); return g; },
  mlrs(m) { return BUILD.launcherTruck(m, 6, 0.6, 1.1); },
  icbm(m) {
    const g = new THREE.Group();
    for (let i = 0; i < 4; i++) { const s = cyl(0.3, 0.3, 0.2, m.dark, 12); s.position.set((i % 2 - 0.5) * 1.4, 0.1, (Math.floor(i / 2) - 0.5) * 1.4); g.add(s); const c = cyl(0.22, 0.22, 0.22, m.accent, 12); c.position.copy(s.position); g.add(c); }
    return g;
  },
  airbase(m) {
    const g = new THREE.Group();
    const rw = box(0.6, 0.04, 4, m.deck); rw.position.y = 0.02; g.add(rw);
    const rw2 = box(0.5, 0.04, 3, m.deck); rw2.rotation.y = 0.8; rw2.position.set(0.8, 0.02, 0); g.add(rw2);
    for (let i = 0; i < 3; i++) { const h = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.8, 12, 1, false, 0, Math.PI), m.hull); h.rotation.z = Math.PI / 2; h.position.set(-0.9, 0.0, -1 + i * 0.9); g.add(h); }
    const tw = cyl(0.1, 0.12, 0.8, m.hull); tw.position.set(1, 0.4, 1.2); g.add(tw);
    const lt = box(0.12, 0.1, 0.12, m.accent); lt.position.set(1, 0.85, 1.2); g.add(lt);
    return g;
  },
  fighter(m) {
    const g = new THREE.Group();
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.12, 1.0, 6), m.hull); f.rotation.x = Math.PI / 2; g.add(f);
    const ws = new THREE.Shape(); ws.moveTo(0, 0.35); ws.lineTo(0.55, -0.25); ws.lineTo(-0.55, -0.25); ws.closePath();
    const w = new THREE.Mesh(new THREE.ShapeGeometry(ws), m.hull); w.rotation.x = -Math.PI / 2; g.add(w);
    const w2 = w.clone(); w2.material = m.dark; w2.position.y = -0.01; w2.rotation.x = Math.PI / 2; g.add(w2);
    const tail = box(0.02, 0.22, 0.2, m.hull); tail.position.set(0, 0.1, -0.35); g.add(tail);
    const ck = box(0.08, 0.06, 0.18, m.glass); ck.position.set(0, 0.08, 0.15); g.add(ck);
    const eng = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), m.glow); eng.position.z = -0.5; g.add(eng);
    return g;
  },
  bomber(m) {
    const g = new THREE.Group();
    const s = new THREE.Shape(); s.moveTo(0, 0.6); s.lineTo(1.2, -0.3); s.lineTo(0.9, -0.4); s.lineTo(0.45, -0.2); s.lineTo(0, -0.4); s.lineTo(-0.45, -0.2); s.lineTo(-0.9, -0.4); s.lineTo(-1.2, -0.3); s.closePath();
    const w = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: false }), m.dark); w.rotation.x = -Math.PI / 2; g.add(w);
    const ck = box(0.15, 0.06, 0.2, m.glass); ck.position.set(0, 0.07, 0.35); g.add(ck);
    return g;
  },
  awacs(m) {
    const g = BUILD.fighter(m); g.scale.set(1.3, 1.3, 1.6);
    const spin = new THREE.Group(); spin.name = 'spin'; spin.position.y = 0.22;
    const disc = cyl(0.35, 0.35, 0.06, m.accent, 20); spin.add(disc); g.add(spin);
    return g;
  },
  male_drone(m) {
    const g = new THREE.Group();
    const b = cyl(0.05, 0.08, 0.8, m.hull, 8); b.rotation.x = Math.PI / 2; g.add(b);
    const w = box(1.4, 0.02, 0.12, m.hull); g.add(w);
    const t = box(0.4, 0.02, 0.08, m.hull); t.position.z = -0.38; t.rotation.z = 0.5; g.add(t);
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), m.glow); e.position.z = 0.42; g.add(e);
    return g;
  },
  swarm(m) {
    const g = new THREE.Group();
    const geo = new THREE.TetrahedronGeometry(0.09);
    const inst = new THREE.InstancedMesh(geo, m.accent, 40); inst.name = 'swarm';
    inst.userData.seeds = Array.from({ length: 40 }, () => [Math.random() * 6.28, Math.random() * 6.28, 0.3 + Math.random() * 0.9, 0.5 + Math.random()]);
    g.add(inst); return g;
  },
  ship(m, len, beam, extras) {
    const g = new THREE.Group();
    const hull = new THREE.Mesh(hullShape(len, beam), m.hull); hull.position.y = -0.1; g.add(hull);
    extras(g, m); return g;
  },
  carrier(m) {
    return BUILD.ship(m, 3.2, 0.8, (g) => {
      const deck = box(0.95, 0.06, 3.1, m.deck); deck.position.y = 0.38; deck.rotation.y = 0.05; g.add(deck);
      const isl = box(0.18, 0.5, 0.5, m.hull); isl.position.set(0.38, 0.65, -0.2); g.add(isl);
      const r = box(0.25, 0.08, 0.04, m.accent); r.position.set(0.38, 0.95, -0.2); g.add(r);
      for (let i = 0; i < 4; i++) { const a = BUILD.fighter(m); a.scale.setScalar(0.35); a.position.set(-0.2, 0.45, -1 + i * 0.5); g.add(a); }
      const stripe = box(0.02, 0.07, 2.6, m.accent); stripe.position.set(0, 0.42, 0); g.add(stripe);
    });
  },
  destroyer(m) {
    return BUILD.ship(m, 2.0, 0.45, (g) => {
      const sup = box(0.3, 0.35, 0.6, m.hull); sup.position.set(0, 0.45, 0); g.add(sup);
      const mast = cyl(0.03, 0.05, 0.6, m.dark); mast.position.set(0, 0.9, 0); g.add(mast);
      const panel = box(0.31, 0.2, 0.02, m.accent); panel.position.set(0, 0.5, 0.31); g.add(panel);
      const gun = cyl(0.02, 0.02, 0.3, m.dark); gun.rotation.x = Math.PI / 2; gun.position.set(0, 0.32, 0.75); g.add(gun);
      const vls = box(0.2, 0.04, 0.3, m.dark); vls.position.set(0, 0.28, 0.45); g.add(vls);
    });
  },
  frigate(m) {
    return BUILD.ship(m, 1.6, 0.38, (g) => {
      const sup = box(0.25, 0.3, 0.5, m.hull); sup.position.set(0, 0.38, -0.05); g.add(sup);
      const mast = cyl(0.03, 0.04, 0.4, m.dark); mast.position.set(0, 0.7, 0); g.add(mast);
      const r = box(0.26, 0.05, 0.02, m.accent); r.position.set(0, 0.5, 0.21); g.add(r);
    });
  },
  ssn(m) {
    const g = new THREE.Group();
    const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 1.3, 6, 12), m.dark); b.rotation.x = Math.PI / 2; g.add(b);
    const sail = box(0.06, 0.25, 0.3, m.dark); sail.position.set(0, 0.2, 0.25); g.add(sail);
    const l = box(0.07, 0.03, 0.2, m.accent); l.position.set(0, 0.33, 0.25); g.add(l);
    return g;
  },
  ssbn(m) { const g = BUILD.ssn(m); g.scale.set(1.3, 1.3, 1.5); const hump = box(0.2, 0.08, 0.6, m.dark); hump.position.set(0, 0.14, -0.2); g.add(hump); return g; },
  tank(m) {
    const g = new THREE.Group();
    const h = box(0.42, 0.16, 0.7, m.hull); h.position.y = 0.12; g.add(h);
    const tr1 = box(0.1, 0.14, 0.72, m.dark); tr1.position.set(0.23, 0.07, 0); g.add(tr1); const tr2 = tr1.clone(); tr2.position.x = -0.23; g.add(tr2);
    const tu = box(0.28, 0.12, 0.32, m.hull); tu.position.set(0, 0.26, -0.03); g.add(tu);
    const br = cyl(0.025, 0.025, 0.55, m.dark, 6); br.rotation.x = Math.PI / 2; br.position.set(0, 0.27, 0.38); g.add(br);
    const l = box(0.06, 0.03, 0.06, m.accent); l.position.set(0.1, 0.33, -0.1); g.add(l);
    return g;
  },
  ifv(m) { const g = BUILD.tank(m); g.children[5].scale.set(1, 0.6, 0.6); g.scale.set(0.95, 1.1, 0.9); return g; },
  sph(m) { const g = BUILD.tank(m); g.children[5].scale.set(1.2, 1, 1.6); g.children[4].scale.set(1, 1.5, 1.3); return g; },
  infantry(m) {
    const g = new THREE.Group();
    for (let i = 0; i < 6; i++) {
      const p = new THREE.Group();
      const body = cyl(0.04, 0.05, 0.18, m.hull, 6); body.position.y = 0.09; p.add(body);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), m.dark); head.position.y = 0.22; p.add(head);
      const visor = box(0.05, 0.015, 0.02, m.accent); visor.position.set(0, 0.22, 0.04); p.add(visor);
      p.position.set((i % 3 - 1) * 0.18, 0, (Math.floor(i / 3) - 0.5) * 0.2); g.add(p);
    }
    return g;
  },
  ew(m) { const g = BUILD.launcherTruck(m, 0, 0, 1.2); const d = new THREE.Mesh(new THREE.SphereGeometry(0.25, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), m.accent); d.position.y = 0.3; g.add(d); const a = cyl(0.02, 0.02, 0.8, m.dark); a.position.set(0.2, 0.6, -0.3); g.add(a); return g; },
  logistics(m) { const g = new THREE.Group(); for (let i = 0; i < 4; i++) { const t = box(0.3, 0.28, 0.6, i % 2 ? m.hull : m.dark); t.position.set(0, 0.16, -i * 0.75); g.add(t); } return g; },
  sat_isr(m) {
    const g = new THREE.Group();
    const b = box(0.5, 0.5, 0.8, m.hull); g.add(b);
    const p1 = box(2.2, 0.02, 0.6, m.glass); p1.position.x = 1.4; g.add(p1); const p2 = p1.clone(); p2.position.x = -1.4; g.add(p2);
    const lens = cyl(0.15, 0.2, 0.3, m.accent); lens.position.y = -0.35; g.add(lens);
    g.scale.setScalar(1.3); return g;
  },
  sat_com(m) {
    const g = BUILD.sat_isr(m);
    const dish = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 8, 0, Math.PI * 2, 0, Math.PI / 3), m.accent); dish.position.y = -0.6; dish.rotation.x = Math.PI; g.add(dish);
    return g;
  },
  city(m) {
    const g = new THREE.Group();
    const cm = new THREE.MeshStandardMaterial({ color: 0x8aa0b0, emissive: 0xffcc80, emissiveIntensity: 0.35, roughness: 0.6 });
    for (let i = 0; i < 26; i++) {
      const h = 0.2 + Math.pow(Math.random(), 2) * 1.6;
      const b = box(0.22, h, 0.22, cm); const r = Math.random() * 1.4, a = Math.random() * 6.28;
      b.position.set(Math.cos(a) * r, h / 2, Math.sin(a) * r); g.add(b);
    }
    return g;
  },
};

// ---------- icon sprites ----------
const ICON_CACHE = new Map();
export function iconTexture(side, type, state = 'ok') {
  const key = side + type + state;
  if (ICON_CACHE.has(key)) return ICON_CACHE.get(key);
  const T = TYPES[type];
  const c = document.createElement('canvas'); c.width = c.height = 96; const g = c.getContext('2d');
  const col = state === 'dead' ? '#6b6b6b' : (type === 'city' ? '#ffd27a' : FACTIONS[side].css);
  g.lineWidth = 6; g.strokeStyle = col; g.fillStyle = 'rgba(4,10,20,0.72)';
  g.shadowColor = col; g.shadowBlur = state === 'dead' ? 0 : 12;
  g.beginPath();
  if (type === 'city') { g.arc(48, 48, 26, 0, 7); }
  else if (side === 'A') { g.roundRect(14, 22, 68, 52, 8); }
  else { g.moveTo(48, 10); g.lineTo(86, 48); g.lineTo(48, 86); g.lineTo(10, 48); g.closePath(); }
  g.fill(); g.stroke();
  if (T.cat === 'air') { g.beginPath(); g.moveTo(30, 18); g.lineTo(48, 6); g.lineTo(66, 18); g.stroke(); }
  if (T.cat === 'ad') { g.beginPath(); g.arc(48, 86, 22, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); }
  if (T.cat === 'strategic') { g.fillStyle = state === 'dead' ? '#555' : '#ffe14d'; g.beginPath(); g.arc(80, 18, 9, 0, 7); g.fill(); }
  g.shadowBlur = 0; g.fillStyle = state === 'dead' ? '#888' : '#eaf6ff';
  const txt = T.glyph; g.font = `700 ${txt.length > 2 ? 22 : 28}px "Rajdhani", "Segoe UI", sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 48, 49);
  if (state === 'dead') { g.strokeStyle = '#ff3b3b'; g.lineWidth = 5; g.beginPath(); g.moveTo(20, 20); g.lineTo(76, 76); g.moveTo(76, 20); g.lineTo(20, 76); g.stroke(); }
  if (state === 'jam') { g.strokeStyle = '#c77dff'; g.lineWidth = 3; g.setLineDash([6, 5]); g.beginPath(); g.arc(48, 48, 44, 0, 7); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  ICON_CACHE.set(key, t); return t;
}

export function buildModel(side, type) {
  const m = mats(side);
  const fn = BUILD[type] || BUILD.node;
  const g = fn(m);
  g.traverse(o => { if (o.isMesh) { o.castShadow = false; } });
  return g;
}

// ---------- coverage domes for air defence ----------
export function buildCoverage(side, rangeDeg, kind) {
  const r = (rangeDeg * Math.PI / 180) * R;
  const col = FACTIONS[side].color;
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
