// The full quantum computer: cryostat with dilution unit, wiring, microwave parts, control racks,
// cooling plant and workstation. deep=true builds the high-capacity version with every sub-component.
import * as THREE from '../lib/three/three.module.min.js';
import { makeScene, ribbon, canvasTex } from './reg.js';

export const PLATES = [
  { id: 'topFlange', y: 3.0, r: 1.05, temp: 300 },
  { id: 'plate50', y: 2.5, r: 0.96, temp: 50 },
  { id: 'plate4', y: 2.0, r: 0.86, temp: 4 },
  { id: 'plateStill', y: 1.5, r: 0.76, temp: 0.8 },
  { id: 'plateCP', y: 1.05, r: 0.66, temp: 0.1 },
  { id: 'plateMXC', y: 0.6, r: 0.56, temp: 0.01 },
];

const mat = (color, metalness = 1, roughness = 0.25, extra = {}) => new THREE.MeshStandardMaterial({ color, metalness, roughness, ...extra });

export function buildMachine(glowTex, deep = false) {
  const S = makeScene(deep ? 'deep' : 'mid');
  const g = S.group, reg = S.reg;
  const M = {
    gold: mat(0xe6ad4f, 1, 0.2), goldDeep: mat(0xc28a35, 1, 0.32), copper: mat(0xd07a45, 1, 0.28), steel: mat(0xd3d8e0, 1, 0.22),
    coax: mat(0xbfc6d2, 0.95, 0.25), att: mat(0x5d7bd6, 0.8, 0.3), dark: mat(0x1b2130, 0.4, 0.55), frame: mat(0x2a3142, 0.7, 0.35),
    rack: mat(0x141924, 0.6, 0.4), black: mat(0x0d0f15, 0.3, 0.6), ferrite: mat(0xb23b3b, 0.6, 0.35), twpa: mat(0x6c4bd6, 0.7, 0.3),
    filter: mat(0x2c2c34, 0.5, 0.5), flex: new THREE.MeshStandardMaterial({ color: 0xd08a2a, metalness: 0.4, roughness: 0.45, side: THREE.DoubleSide }),
    white: mat(0xe9edf3, 0.2, 0.45), pipe: mat(0xb9c2cf, 1, 0.3), hemt: mat(0x2f9e8f, 0.7, 0.3), unit: mat(0x232a3a, 0.7, 0.35),
  };
  const add = (geo, m, x, y, z, parent = g) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); parent.add(o); return o; };
  const cyl = (r, h, s = 24) => new THREE.CylinderGeometry(r, r, h, s);

  // ---------------- plates ----------------
  PLATES.forEach((p, i) => {
    const grp = new THREE.Group(); g.add(grp);
    add(cyl(p.r, 0.06, 72), M.gold, 0, p.y, 0, grp);
    const rim = add(new THREE.TorusGeometry(p.r, 0.018, 8, 72), M.goldDeep, 0, p.y + 0.03, 0, grp); rim.rotation.x = Math.PI / 2;
    for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2 + 0.2; add(cyl(0.028, 0.065, 10), M.dark, Math.cos(a) * p.r * 0.78, p.y, Math.sin(a) * p.r * 0.78, grp); }
    reg(p.id, grp);
    const n = PLATES[i + 1];
    if (n) {
      const rods = new THREE.Group(); g.add(rods);
      for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2 + Math.PI / 6, rr = n.r * 0.88, h = p.y - n.y; add(cyl(0.02, h, 10), M.white, Math.cos(a) * rr, n.y + h / 2, Math.sin(a) * rr, rods); }
      reg('rods', rods);
    }
    if (deep) reg('thermometer', add(new THREE.BoxGeometry(0.06, 0.03, 0.04), M.black, p.r * 0.6, p.y - 0.045, -p.r * 0.55));
  });

  // ---------------- wiring ----------------
  const lines = [];
  const addLine = (kind, a, R) => lines.push({ kind, a, R });
  if (!deep) { [0.3, 1.35, 2.4, 3.45].forEach(a => addLine('drive', a, 0.42)); addLine('rin', 4.5, 0.36); addLine('rout', 5.4, 0.36); }
  else {
    for (let i = 0; i < 16; i++) addLine('drive', i / 16 * Math.PI * 2 + 0.1, i % 2 ? 0.5 : 0.44);
    for (let i = 0; i < 4; i++) addLine('rin', i / 4 * Math.PI * 2 + 0.45, 0.33);
    for (let i = 0; i < 4; i++) addLine('rout', i / 4 * Math.PI * 2 + 1.2, 0.27);
  }
  const lineCurve = (a, R) => {
    const pts = [new THREE.Vector3(Math.cos(a) * R, 3.35, Math.sin(a) * R)];
    PLATES.forEach((p, i) => {
      pts.push(new THREE.Vector3(Math.cos(a) * R, p.y, Math.sin(a) * R));
      const n = PLATES[i + 1];
      if (n) { const ym = (p.y + n.y) / 2, aa = a + (i % 2 ? 0.14 : -0.14); pts.push(new THREE.Vector3(Math.cos(aa) * (R + 0.06), ym, Math.sin(aa) * (R + 0.06))); }
    });
    pts.push(new THREE.Vector3(Math.cos(a) * 0.21, 0.42, Math.sin(a) * 0.21));
    pts.push(new THREE.Vector3(Math.cos(a) * 0.1, 0.27, Math.sin(a) * 0.1));
    return new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.3);
  };
  const sma = new THREE.Group(); g.add(sma);
  lines.forEach(L => {
    L.curve = lineCurve(L.a, L.R);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(L.curve, 240, deep ? 0.009 : 0.011, 6), M.coax); g.add(tube);
    reg(L.kind === 'rout' ? 'readoutLines' : 'coax', tube);
    add(cyl(0.028, 0.12, 12), M.steel, Math.cos(L.a) * L.R, 3.33, Math.sin(L.a) * L.R, sma);
    if (L.kind !== 'rout') {
      const atts = new THREE.Group(); g.add(atts);
      PLATES.slice(2).forEach(p => add(cyl(0.022, 0.075, 12), M.att, Math.cos(L.a) * L.R, p.y - 0.075, Math.sin(L.a) * L.R, atts));
      reg('attenuators', atts);
      if (deep) reg('irFilter', add(cyl(0.02, 0.06, 12), M.filter, Math.cos(L.a) * L.R, PLATES[5].y + 0.1, Math.sin(L.a) * L.R));
    }
  });
  reg('feedthrough', sma);

  // readout output chain
  const routs = lines.filter(l => l.kind === 'rout');
  routs.forEach(L => {
    const P = y => L.curve.getPointAt(findU(L.curve, y));
    const hemt = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 0.09), M.hemt); hemt.position.copy(P(1.88)); g.add(hemt); reg('hemt', hemt);
    if (deep) {
      const circ = add(cyl(0.045, 0.03, 20), M.ferrite, 0, 0, 0); circ.position.copy(P(0.68)); reg('circulator', circ);
      [0.75, 0.81].forEach(y => { const iso = add(cyl(0.04, 0.028, 20), M.steel, 0, 0, 0); iso.position.copy(P(y)); reg('isolator', iso); });
      const tw = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.05, 0.07), M.twpa); tw.position.copy(P(0.9)); g.add(tw); reg('twpa', tw);
      const dc = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.035, 0.05), M.steel); dc.position.copy(P(0.97)); g.add(dc); reg('dirCoupler', dc);
    }
  });

  // flex ribbons for flux / DC lines (deep)
  const fluxCurves = [];
  if (deep) {
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2 + 0.26, R = 0.62;
      const pts = [new THREE.Vector3(Math.cos(a) * R, 3.4, Math.sin(a) * R)];
      PLATES.forEach(p => { const rr = Math.min(R, p.r - 0.12); pts.push(new THREE.Vector3(Math.cos(a) * rr, p.y, Math.sin(a) * rr)); });
      pts.push(new THREE.Vector3(Math.cos(a) * 0.3, 0.35, Math.sin(a) * 0.3)); pts.push(new THREE.Vector3(Math.cos(a) * 0.16, 0.27, Math.sin(a) * 0.16));
      const c = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.2); fluxCurves.push(c);
      const rb = ribbon(c, 0.07, M.flex); g.add(rb); reg('fluxLines', rb);
      const lp = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.04, 0.05), M.filter); lp.position.copy(c.getPointAt(findU(c, 0.7))); g.add(lp); reg('lpFilter', lp);
    }
  }

  // ---------------- cooling hardware ----------------
  const pt = new THREE.Group(); g.add(pt);
  add(cyl(0.13, 0.7), M.steel, 0.66, 3.38, 0.0, pt);
  add(new THREE.BoxGeometry(0.34, 0.22, 0.3), M.dark, 0.66, 3.82, 0.0, pt);
  add(cyl(0.07, 1.0, 16), M.copper, 0.66, 2.5, 0.0, pt);
  add(cyl(0.1, 0.08, 20), M.copper, 0.66, 2.04, 0.0, pt);
  reg('pulseTube', pt);
  reg('still', add(cyl(0.2, 0.2, 32), M.copper, 0, 1.36, 0));
  const helix = [];
  for (let i = 0; i <= 120; i++) { const t = i / 120; helix.push(new THREE.Vector3(Math.cos(t * 28) * 0.17, 1.24 - t * 0.14, Math.sin(t * 28) * 0.17)); }
  for (let i = 0; i <= 60; i++) { const t = i / 60; helix.push(new THREE.Vector3(Math.cos(t * 20) * 0.15, 1.0 - t * 0.33, Math.sin(t * 20) * 0.15)); }
  const hex = new THREE.Group(); g.add(hex);
  hex.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(helix), 400, 0.012, 6), M.copper));
  add(new THREE.BoxGeometry(0.12, 0.08, 0.12), M.steel, 0, 0.84, 0, hex);
  reg('heatExchanger', hex);
  reg('mixingChamber', add(cyl(0.17, 0.2, 32), M.gold, 0, 0.47, 0));
  reg('coldFinger', add(cyl(0.05, 0.22, 16), M.gold, 0, 0.36, 0));

  const pkg = new THREE.Group(); g.add(pkg);
  add(new THREE.BoxGeometry(0.36, 0.12, 0.36), M.gold, 0, 0.2, 0, pkg);
  const lid = add(new THREE.BoxGeometry(0.2, 0.01, 0.2), new THREE.MeshBasicMaterial({ color: 0x4ad8ff }), 0, 0.262, 0, pkg);
  reg('qpuPackage', pkg);
  if (deep) {
    const cons = new THREE.Group(); g.add(cons);
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; add(cyl(0.012, 0.05, 8), M.steel, Math.cos(a) * 0.15, 0.285, Math.sin(a) * 0.15, cons); }
    reg('connectors', cons);
  }
  const qpuGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x48d6ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  qpuGlow.scale.set(0.8, 0.8, 1); qpuGlow.position.set(0, 0.24, 0); g.add(qpuGlow);

  // ---------------- shields ----------------
  const shields = [];
  const mkCan = (id, r, top, bottom, color) => {
    const grp = new THREE.Group();
    const m = new THREE.MeshStandardMaterial({ color, metalness: 1, roughness: 0.16, transparent: true, opacity: 1, side: THREE.DoubleSide });
    const h = top - bottom;
    add(new THREE.CylinderGeometry(r, r, h, 72, 1, true), m, 0, bottom + h / 2, 0, grp);
    const cap = add(new THREE.CircleGeometry(r, 72), m, 0, bottom, 0, grp); cap.rotation.x = Math.PI / 2;
    const ring = add(new THREE.TorusGeometry(r, 0.02, 8, 72), m, 0, top - 0.02, 0, grp); ring.rotation.x = Math.PI / 2;
    g.add(grp); reg(id, grp); shields.push({ grp, m });
  };
  if (deep) mkCan('magShield', 0.3, 0.52, 0.02, 0x6b7080);
  mkCan('mxcShield', 0.62, 0.6, -0.06, 0xe8c37a);
  mkCan('radShield', 0.88, 2.0, -0.12, 0xd9dee6);
  mkCan('radShield', 0.98, 2.5, -0.18, 0xc8ced8);
  mkCan('vacuumCan', 1.14, 2.98, -0.26, 0xeef1f5);

  // ---------------- frame ----------------
  const frame = new THREE.Group(); g.add(frame);
  [[1.45, 1.45], [-1.45, 1.45], [1.45, -1.45], [-1.45, -1.45]].forEach(([x, z]) => { add(new THREE.BoxGeometry(0.1, 5.0, 0.1), M.frame, x, 1.45, z, frame); add(cyl(0.12, 0.1, 16), M.black, x, -0.95, z, frame); });
  [[0, 3.95, 1.45, 3, 0.1, 0.1], [0, 3.95, -1.45, 3, 0.1, 0.1], [1.45, 3.95, 0, 0.1, 0.1, 3], [-1.45, 3.95, 0, 0.1, 0.1, 3], [0, 3.02, 0, 3, 0.06, 0.12], [0, 3.02, 0, 0.12, 0.06, 3]]
    .forEach(([x, y, z, a, b, c]) => add(new THREE.BoxGeometry(a, b, c), M.frame, x, y, z, frame));
  reg('frame', frame);

  // ---------------- racks & instruments ----------------
  const leds = [];
  const texCache = {};
  const panelTex = (label, color, kind) => texCache[label + kind] ||= canvasTex(512, 96, (c, w, h) => {
    c.fillStyle = '#1b2232'; c.fillRect(0, 0, w, h); c.fillStyle = color; c.fillRect(0, 0, 10, h);
    c.fillStyle = '#e9eefc'; c.font = '600 30px Inter, sans-serif'; c.fillText(label, 26, 40);
    c.fillStyle = '#0a1020'; c.fillRect(300, 14, 140, 66);
    c.strokeStyle = color; c.lineWidth = 3; c.beginPath();
    for (let x = 0; x < 140; x++) { const y = kind === 'pulse' ? Math.exp(-((x - 70) ** 2) / 300) * Math.sin(x * 0.8) * 26 : kind === 'sine' ? Math.sin(x * 0.3) * 20 : kind === 'bars' ? (x % 20 < 12 ? -((x * 7) % 26) : 0) : Math.sin(x * 0.15) * 8; x ? c.lineTo(300 + x, 47 - y) : c.moveTo(300, 47 - y); }
    c.stroke(); for (let i = 0; i < 6; i++) { c.fillStyle = '#7d8bb0'; c.beginPath(); c.arc(462 + (i % 2) * 22, 26 + Math.floor(i / 2) * 22, 7, 0, 7); c.fill(); }
  });
  const rackAt = (x, z, id, units) => {
    reg(id, add(new THREE.BoxGeometry(0.8, 2.3, 0.8), M.rack, x, 0.15, z));
    let y = 1.12;
    units.forEach(([uid, uh, label, color, kind]) => {
      y -= uh;
      const face = new THREE.MeshStandardMaterial({ map: panelTex(label, color, kind), metalness: 0.3, roughness: 0.5 });
      reg(uid, add(new THREE.BoxGeometry(0.72, uh - 0.015, 0.05), [M.unit, M.unit, M.unit, M.unit, face, M.unit], x, y + uh / 2, z + 0.42));
      for (let k = 0; k < 4; k++) leds.push(new THREE.Vector3(x + 0.33, y + uh / 2 - 0.04 + k * 0.025, z + 0.447));
    });
  };
  if (!deep) {
    rackAt(-3.9, -1.0, 'rackControl', [['rackControl', 0.2, 'Clock + sequencer', '#f2c063', 'bars'], ['rackControl', 0.22, 'Pulse generator', '#38d6ff', 'pulse'], ['rackControl', 0.22, 'Pulse generator', '#38d6ff', 'pulse'], ['rackControl', 0.2, 'Microwave source', '#a98bff', 'sine'], ['rackControl', 0.2, 'Up-converters', '#a98bff', 'pulse'], ['rackControl', 0.2, 'Flux bias', '#58e6a6', 'dc'], ['power', 0.24, 'Power / UPS', '#888888', '']]);
    rackAt(-3.0, -1.0, 'rackReadout', [['rackReadout', 0.22, 'Readout source', '#a98bff', 'sine'], ['rackReadout', 0.22, 'Down-converter', '#a98bff', 'pulse'], ['rackReadout', 0.24, 'Digitizer (ADC)', '#58e6a6', 'bars'], ['rackReadout', 0.2, 'RT amplifiers', '#58e6a6', ''], ['power', 0.24, 'Power / UPS', '#888888', '']]);
  } else {
    rackAt(-5.6, -1.6, 'rackControl', [['clock', 0.16, '10 MHz clock', '#f2c063', 'dc'], ['fpga', 0.2, 'FPGA controller', '#f2c063', 'bars'], ['awg', 0.2, 'AWG 1–8', '#38d6ff', 'pulse'], ['awg', 0.2, 'AWG 9–16', '#38d6ff', 'pulse'], ['lo', 0.18, 'LO synthesizer', '#a98bff', 'sine'], ['iqMixer', 0.18, 'IQ up-converters', '#a98bff', 'pulse'], ['iqMixer', 0.18, 'IQ up-converters', '#a98bff', 'pulse'], ['power', 0.22, 'Power / UPS', '#888888', '']]);
    rackAt(-4.75, -1.6, 'rackControl', [['fpga', 0.2, 'FPGA controller', '#f2c063', 'bars'], ['awg', 0.2, 'AWG 17–24', '#38d6ff', 'pulse'], ['dcSource', 0.18, 'Flux bias 1–12', '#58e6a6', 'dc'], ['dcSource', 0.18, 'Flux bias 13–24', '#58e6a6', 'dc'], ['dcSource', 0.18, 'Flux pulses', '#58e6a6', 'pulse'], ['lo', 0.18, 'LO synthesizer', '#a98bff', 'sine'], ['power', 0.22, 'Power / UPS', '#888888', '']]);
    rackAt(-3.9, -1.6, 'rackReadout', [['lo', 0.18, 'Readout LO', '#a98bff', 'sine'], ['iqMixer', 0.18, 'Readout tones', '#a98bff', 'pulse'], ['rtAmp', 0.18, 'RT amplifiers', '#58e6a6', ''], ['downconv', 0.18, 'Down-converters', '#a98bff', 'pulse'], ['digitizer', 0.2, 'Digitizer 1–8', '#58e6a6', 'bars'], ['digitizer', 0.2, 'Digitizer 9–16', '#58e6a6', 'bars'], ['power', 0.22, 'Power / UPS', '#888888', '']]);
    rackAt(-3.05, -1.6, 'server', [['netSwitch', 0.12, 'Network switch', '#38d6ff', 'bars'], ['server', 0.2, 'Decoder node', '#ff4f9a', 'bars'], ['server', 0.2, 'Decoder node', '#ff4f9a', 'bars'], ['server', 0.2, 'GPU node', '#ff4f9a', 'bars'], ['server', 0.2, 'GPU node', '#ff4f9a', 'bars'], ['server', 0.2, 'Compiler node', '#ff4f9a', 'bars'], ['power', 0.22, 'Power / UPS', '#888888', '']]);
  }
  const ledMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.02, 0.012, 0.006), new THREE.MeshBasicMaterial({ color: 0xffffff }), leds.length);
  const mtx = new THREE.Matrix4(); leds.forEach((p, i) => { mtx.makeTranslation(p.x, p.y, p.z); ledMesh.setMatrixAt(i, mtx); });
  g.add(ledMesh);
  const ledPh = leds.map(() => [Math.random() * 6.28, 1 + Math.random() * 5, Math.random()]);

  // cables racks -> fridge top
  const rackTops = deep ? [[-5.6, -1.6], [-4.75, -1.6], [-3.9, -1.6]] : [[-3.9, -1.0], [-3.0, -1.0]];
  const cableGrp = new THREE.Group(); g.add(cableGrp);
  lines.forEach((L, i) => {
    const top = L.curve.points[0];
    const ri = L.kind === 'rout' || L.kind === 'rin' ? rackTops.length - 1 : i % (deep ? 2 : 1);
    const [rx, rz] = rackTops[ri];
    L.feed = new THREE.CatmullRomCurve3([new THREE.Vector3(rx + 0.2 - (i % 4) * 0.1, 1.3, rz - 0.1 + (i % 3) * 0.1), new THREE.Vector3(rx + 0.1, 2.6 + (i % 5) * 0.03, rz + 0.1),
      new THREE.Vector3(-2.0, 4.3 + (i % 7) * 0.03, -0.7 + (i % 5) * 0.05), new THREE.Vector3(top.x * 0.6, 4.05, top.z * 0.6), new THREE.Vector3(top.x, 3.55, top.z), top.clone()]);
    if (!deep || i % 3 === 0) cableGrp.add(new THREE.Mesh(new THREE.TubeGeometry(L.feed, 100, deep ? 0.012 : 0.016, 6), M.dark));
  });
  reg('signalCables', cableGrp);
  const path = (a, b) => { const p = new THREE.CurvePath(); p.add(a); p.add(b); return p; };
  S.paths.down = lines.filter(l => l.kind === 'drive').map(L => path(L.feed, L.curve));
  S.paths.rin = lines.filter(l => l.kind === 'rin').map(L => path(L.feed, L.curve));
  S.paths.up = routs.map(L => path(L.feed, L.curve));
  S.paths.flux = fluxCurves;

  // ---------------- desk & workstation ----------------
  const desk = new THREE.Group(); g.add(desk);
  add(new THREE.BoxGeometry(1.5, 0.05, 0.75), M.frame, 3.3, -0.2, 0.6, desk);
  [[-0.68, -0.32], [0.68, -0.32], [-0.68, 0.32], [0.68, 0.32]].forEach(([dx, dz]) => add(new THREE.BoxGeometry(0.05, 0.8, 0.05), M.frame, 3.3 + dx, -0.6, 0.6 + dz, desk));
  const screenCanvas = document.createElement('canvas'); screenCanvas.width = 1024; screenCanvas.height = 600;
  const screenTex = new THREE.CanvasTexture(screenCanvas); screenTex.colorSpace = THREE.SRGBColorSpace;
  add(new THREE.BoxGeometry(1.0, 0.6, 0.04), M.dark, 3.3, 0.33, 0.45, desk);
  add(new THREE.PlaneGeometry(0.94, 0.55), new THREE.MeshBasicMaterial({ map: screenTex }), 3.3, 0.33, 0.472, desk);
  add(new THREE.BoxGeometry(0.06, 0.3, 0.06), M.frame, 3.3, -0.03, 0.43, desk);
  add(new THREE.BoxGeometry(0.6, 0.02, 0.2), M.dark, 3.3, -0.165, 0.8, desk);
  reg('workstation', desk);

  // ---------------- cooling plant ----------------
  const comp = new THREE.Group(); g.add(comp);
  add(new THREE.BoxGeometry(0.75, 0.95, 0.6), M.white, 3.7, -0.52, -2.3, comp);
  add(new THREE.BoxGeometry(0.5, 0.18, 0.02), M.dark, 3.7, -0.3, -1.99, comp);
  reg('compressor', comp);
  const he = new THREE.Group(); g.add(he);
  [[0.05, 0x2f6fd0], [-0.05, 0x8a96aa]].forEach(([o, col], k) => {
    const c = new THREE.CatmullRomCurve3([new THREE.Vector3(3.5 + o, -0.04, -2.05), new THREE.Vector3(3.2 + o, 1.2, -1.6), new THREE.Vector3(2.0, 3.9 + k * 0.05, -0.8), new THREE.Vector3(0.9, 4.1, -0.1 + o), new THREE.Vector3(0.7 + o, 3.9, 0)]);
    he.add(new THREE.Mesh(new THREE.TubeGeometry(c, 80, 0.025, 8), mat(col, 0.9, 0.35)));
    if (!k) S.paths.helium = [c];
  });
  reg('heliumLines', he);
  const ghsTex = canvasTex(512, 640, (c, w, h) => {
    c.fillStyle = '#e9edf3'; c.fillRect(0, 0, w, h); c.fillStyle = '#1b2232'; c.fillRect(30, 40, w - 60, h * 0.55);
    c.strokeStyle = '#38d6ff'; c.lineWidth = 6; c.strokeRect(80, 90, w - 160, h * 0.4);
    [[80, 90], [w - 80, 90], [w - 80, 90 + h * 0.4], [80, 90 + h * 0.4], [w / 2, 90], [w / 2, 90 + h * 0.4]].forEach(([x, y]) => { c.fillStyle = '#f2c063'; c.beginPath(); c.arc(x, y, 14, 0, 7); c.fill(); });
    c.fillStyle = '#e9eefc'; c.font = '600 34px Inter, sans-serif'; c.fillText('Gas handling', 60, 80 + h * 0.5);
    for (let i = 0; i < 4; i++) { c.fillStyle = '#2a3142'; c.beginPath(); c.arc(110 + i * 100, h * 0.82, 34, 0, 7); c.fill(); c.strokeStyle = '#f2c063'; c.lineWidth = 4; c.beginPath(); c.moveTo(110 + i * 100, h * 0.82); c.lineTo(130 + i * 100, h * 0.82 - 22); c.stroke(); }
  });
  const ghs = new THREE.Group(); g.add(ghs);
  add(new THREE.BoxGeometry(1.0, 1.5, 0.6), [M.white, M.white, M.white, M.white, new THREE.MeshStandardMaterial({ map: ghsTex, roughness: 0.6 }), M.white], 2.3, -0.25, -2.4, ghs);
  const pumpLine = new THREE.CatmullRomCurve3([new THREE.Vector3(2.3, 0.5, -2.2), new THREE.Vector3(2.2, 2.6, -1.8), new THREE.Vector3(1.2, 3.8, -0.9), new THREE.Vector3(0.3, 3.6, -0.35), new THREE.Vector3(0.2, 3.05, -0.25)]);
  ghs.add(new THREE.Mesh(new THREE.TubeGeometry(pumpLine, 80, 0.045, 10), M.pipe));
  reg('ghs', ghs); S.paths.ghs = [pumpLine];
  let rotor = null;
  if (deep) {
    const tb = new THREE.Group(); g.add(tb);
    add(cyl(0.14, 0.32, 24), M.steel, 1.62, -0.35, -2.25, tb);
    rotor = add(new THREE.CylinderGeometry(0.15, 0.15, 0.04, 6), M.dark, 1.62, -0.17, -2.25, tb);
    reg('turbo', tb);
    const sp = new THREE.Group(); g.add(sp);
    add(new THREE.BoxGeometry(0.45, 0.3, 0.35), M.frame, 1.55, -0.85, -1.75, sp);
    add(cyl(0.12, 0.36, 20), M.white, 1.55, -0.62, -1.75, sp).rotation.z = Math.PI / 2;
    reg('scrollPump', sp);
    const wat = new THREE.Group(); g.add(wat);
    [[0xd04545, 0], [0x3f7bd9, 0.1]].forEach(([col, o]) => {
      const c = new THREE.CatmullRomCurve3([new THREE.Vector3(3.95, -0.8, -2.3 + o), new THREE.Vector3(4.6, -0.9, -2.3 + o), new THREE.Vector3(5.6, -0.9, -2.8 + o), new THREE.Vector3(6.4, -0.9, -3.4 + o)]);
      wat.add(new THREE.Mesh(new THREE.TubeGeometry(c, 40, 0.03, 8), mat(col, 0.6, 0.4)));
    });
    reg('water', wat);
  }

  // ---------------- floor ----------------
  const floorTex = canvasTex(1024, 1024, (fc) => {
    const grd = fc.createRadialGradient(512, 512, 40, 512, 512, 512); grd.addColorStop(0, '#1a2236'); grd.addColorStop(1, '#070a12');
    fc.fillStyle = grd; fc.fillRect(0, 0, 1024, 1024); fc.strokeStyle = 'rgba(110,160,255,0.10)'; fc.lineWidth = 2;
    for (let i = 0; i <= 1024; i += 64) { fc.beginPath(); fc.moveTo(i, 0); fc.lineTo(i, 1024); fc.stroke(); fc.beginPath(); fc.moveTo(0, i); fc.lineTo(1024, i); fc.stroke(); }
  });
  const floor = new THREE.Mesh(new THREE.CircleGeometry(deep ? 11 : 9, 96), new THREE.MeshStandardMaterial({ map: floorTex, metalness: 0.3, roughness: 0.6 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -1.0; g.add(floor);

  S.home = deep ? { t: [-0.9, 1.1, -0.7], r: 13, th: 0.42, ph: 1.25 } : { t: [-0.2, 1.2, -0.4], r: 10.5, th: 0.5, ph: 1.27 };
  S.hasChip = true;

  const tmpC = new THREE.Color();
  let screenT = 0, screenMode = 'code';
  S.setScreen = m => { screenMode = m; drawScreen(screenCanvas, 0, m); screenTex.needsUpdate = true; };
  S.update = (t, dt, W) => {
    shields.forEach(({ m }) => { const target = W.xray ? 0.06 : 1; m.opacity += (target - m.opacity) * Math.min(1, dt * 4); m.depthWrite = m.opacity > 0.9; });
    ledPh.forEach(([ph, sp, hue], i) => {
      const on = Math.sin(t * sp * (1 + W.busy * 3) + ph) > 0.2;
      tmpC.set(hue < 0.6 ? 0x3ce7a0 : hue < 0.85 ? 0x3fb6ff : 0xffb347).multiplyScalar(on ? 1.4 : 0.15);
      ledMesh.setColorAt(i, tmpC);
    });
    ledMesh.instanceColor.needsUpdate = true;
    qpuGlow.material.opacity = (0.45 + 0.35 * Math.sin(t * 2.4)) * (W.xray ? 1 : 0.15);
    lid.material.color.setHSL(0.53, 1, 0.55 + 0.1 * Math.sin(t * 2.4));
    if (rotor) rotor.rotation.y += dt * 25;
    screenT += dt; if (screenT > 0.5) { screenT = 0; drawScreen(screenCanvas, t, screenMode); screenTex.needsUpdate = true; }
  };
  drawScreen(screenCanvas, 0, 'code'); screenTex.needsUpdate = true;
  return S;
}

function findU(curve, y) {
  let best = 0, bd = 1e9;
  for (let i = 0; i <= 300; i++) { const u = i / 300; const d = Math.abs(curve.getPointAt(u).y - y); if (d < bd) { bd = d; best = u; } }
  return best;
}

export function drawScreen(cv, t, mode = 'code') {
  const c = cv.getContext('2d');
  c.fillStyle = '#0b1020'; c.fillRect(0, 0, cv.width, cv.height);
  c.fillStyle = '#16203a'; c.fillRect(0, 0, cv.width, 46);
  c.fillStyle = '#7fe3ff'; c.font = '600 24px monospace'; c.fillText(mode === 'result' ? 'results' : 'grover_search.py', 22, 31);
  if (mode === 'result') {
    [6, 4, 6, 9, 10, 945, 12, 8].forEach((p, i) => { const h = p / 945 * 380; c.fillStyle = i === 5 ? '#f2c063' : '#a98bff'; c.fillRect(60 + i * 115, 540 - h, 80, Math.max(3, h)); c.fillStyle = '#9aa7c7'; c.font = '22px monospace'; c.fillText(i.toString(2).padStart(3, '0'), 78 + i * 115, 578); });
    c.fillStyle = '#7dffb2'; c.font = '600 30px monospace'; c.fillText('answer: 101  (945 / 1000 shots)', 60, 100); return;
  }
  const lines = [['#8fa1c7', '# search 8 boxes for the one marked 101'], ['#ffffff', 'qc = QuantumCircuit(3)'], ['#ffffff', 'qc.h([0, 1, 2])'], ['#ffd479', 'for _ in range(2):'], ['#ffffff', '    oracle(qc, "101")'], ['#ffffff', '    diffuser(qc)'], ['#ffffff', 'qc.measure_all()'], ['#7dffb2', 'job = backend.run(qc, shots=1000)']];
  c.font = '24px monospace'; lines.forEach(([col, s], i) => { c.fillStyle = col; c.fillText(s, 30, 95 + i * 40); });
  if (mode === 'compiling') { c.fillStyle = '#f2c063'; c.fillText('compiling → native gates … sending …', 30, 95 + 9 * 40); }
  else if (Math.floor(t * 2) % 2) { c.fillStyle = '#7fe3ff'; c.fillRect(30, 95 + 8 * 40, 14, 26); }
}
