import * as THREE from 'three';
import { NATIONS, TYPES } from './data.js';
import { R } from './terrain.js';

// ---------- shared materials ----------
const MAT = {};
function mats(nation) {
  if (MAT[nation]) return MAT[nation];
  const col = new THREE.Color(NATIONS[nation].color);
  const base = new THREE.Color(0x66717c).lerp(col, 0.18);
  MAT[nation] = {
    hull: new THREE.MeshStandardMaterial({ color: base, roughness: 0.55, metalness: 0.55 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x252b31, roughness: 0.7, metalness: 0.4 }),
    accent: new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.6, roughness: 0.4 }),
    glow: new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9 }),
    deck: new THREE.MeshStandardMaterial({ color: 0x3a4148, roughness: 0.9 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x9fe8ff, emissive: 0x2a9fd6, emissiveIntensity: 0.8, roughness: 0.1, metalness: 0.9 }),
  };
  return MAT[nation];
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
  fac(m) {
    const g = new THREE.Group();
    for (let i = 0; i < 3; i++) { const b = BUILD.ship(m, 0.7, 0.2, (h) => { const c = box(0.1, 0.1, 0.18, m.hull); c.position.y = 0.15; h.add(c); }); b.position.set((i - 1) * 0.35, 0, -Math.abs(i - 1) * 0.3); g.add(b); }
    return g;
  },
  usv(m) {
    const g = new THREE.Group();
    for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.5, 6), m.dark); b.rotation.x = Math.PI / 2; b.position.set((i - 1) * 0.3, 0.03, -Math.abs(i - 1) * 0.25); g.add(b); const l = box(0.04, 0.03, 0.04, m.accent); l.position.set((i - 1) * 0.3, 0.1, -Math.abs(i - 1) * 0.25); g.add(l); }
    return g;
  },
  owa(m) {
    const g = BUILD.launcherTruck(m, 0, 0, 1.0);
    const rail = box(0.08, 0.06, 1.2, m.dark); rail.position.set(0, 0.45, -0.1); rail.rotation.x = -0.35; g.add(rail);
    const dr = new THREE.Shape(); dr.moveTo(0, 0.3); dr.lineTo(0.3, -0.2); dr.lineTo(-0.3, -0.2); dr.closePath();
    const d = new THREE.Mesh(new THREE.ShapeGeometry(dr), m.accent); d.rotation.x = -Math.PI / 2 - 0.35; d.position.set(0, 0.62, 0.15); g.add(d);
    return g;
  },
  laser(m) {
    const g = BUILD.launcherTruck(m, 0, 0, 1.2);
    const tur = cyl(0.22, 0.25, 0.25, m.hull, 12); tur.position.y = 0.45; g.add(tur);
    const lens = cyl(0.12, 0.12, 0.4, m.glass, 12); lens.rotation.x = Math.PI / 2.6; lens.position.set(0, 0.7, 0.1); g.add(lens);
    return g;
  },
  cyber(m) {
    const g = new THREE.Group();
    for (let i = 0; i < 3; i++) { const r = box(0.3, 1 + i * 0.2, 0.3, m.hull); r.position.set(-0.4 + i * 0.4, 0.5 + i * 0.1, 0); g.add(r); const st = box(0.31, 0.05, 0.31, m.accent); st.position.set(-0.4 + i * 0.4, 0.8 + i * 0.2, 0); g.add(st); }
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

export function buildModel(nation, type) {
  const m = mats(nation);
  const fn = BUILD[type] || BUILD.node;
  const g = fn(m);
  g.traverse(o => { if (o.isMesh) { o.castShadow = false; } });
  return g;
}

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
