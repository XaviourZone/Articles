// Basic mode: a 3D gallery of 12 animated quantum concepts, laid out as a numbered walk-through.
import * as THREE from '../lib/three/three.module.min.js';
import { makeScene, canvasTex } from './reg.js';

const CYAN = 0x38d6ff, PINK = 0xff4f9a, VIOLET = 0xa98bff, GOLD = 0xf2c063, GREEN = 0x58e6a6, HOT = 0xff7a3c;

function textSprite(txt, { size = 0.5, color = '#e9eefc', weight = 700, bg = null } = {}) {
  const c = document.createElement('canvas'); const ctx = c.getContext('2d'); ctx.font = `${weight} 64px Sora, Inter, sans-serif`;
  const w = Math.ceil(ctx.measureText(txt).width) + 40; c.width = w; c.height = 96;
  const g = c.getContext('2d'); if (bg) { g.fillStyle = bg; g.beginPath(); g.roundRect(0, 4, w, 88, 44); g.fill(); }
  g.font = `${weight} 64px Sora, Inter, sans-serif`; g.fillStyle = color; g.textBaseline = 'middle'; g.fillText(txt, 20, 50);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false })); s.scale.set(size * w / 96, size, 1); return s;
}

export function buildBasic(glowTex) {
  const S = makeScene('basic'); const g = S.group, reg = S.reg;
  const M = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, metalness: 0.3, roughness: 0.45, ...o });
  const E = (c, i = 0.9) => new THREE.MeshStandardMaterial({ color: 0x1a1d2a, emissive: c, emissiveIntensity: i * 1.3, metalness: 0.2, roughness: 0.4 });
  const add = (geo, m, x = 0, y = 0, z = 0, p = g) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); p.add(o); return o; };
  const glow = (col, sc, p) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: col, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); s.scale.setScalar(sc); p.add(s); return s; };

  // floor
  const floorTex = canvasTex(1024, 1024, (c) => {
    const gr = c.createRadialGradient(512, 512, 60, 512, 512, 520); gr.addColorStop(0, '#18213a'); gr.addColorStop(1, '#070a12'); c.fillStyle = gr; c.fillRect(0, 0, 1024, 1024);
    c.strokeStyle = 'rgba(110,160,255,0.09)'; c.lineWidth = 2; for (let i = 0; i <= 1024; i += 48) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, 1024); c.stroke(); c.beginPath(); c.moveTo(0, i); c.lineTo(1024, i); c.stroke(); }
  });
  const floor = add(new THREE.PlaneGeometry(40, 30), new THREE.MeshStandardMaterial({ map: floorTex, metalness: 0.2, roughness: 0.7 })); floor.rotation.x = -Math.PI / 2;

  // Bloch sphere helper
  const blochGroup = (R, col = CYAN) => {
    const grp = new THREE.Group(); const lm = new THREE.LineBasicMaterial({ color: 0x8fb4ff, transparent: true, opacity: 0.45 });
    const circ = rot => { const pts = []; for (let k = 0; k <= 64; k++) { const a = k / 64 * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a) * R, 0, Math.sin(a) * R)); } const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lm); l.rotation.set(...rot); grp.add(l); };
    circ([0, 0, 0]); circ([Math.PI / 2, 0, 0]); circ([0, 0, Math.PI / 2]);
    grp.add(new THREE.Mesh(new THREE.SphereGeometry(R, 32, 16), new THREE.MeshBasicMaterial({ color: 0x5f7dff, transparent: true, opacity: 0.08, depthWrite: false })));
    const am = E(col, 1.2); const arrow = new THREE.Group(); const sh = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.05, R * 0.05, 1, 10), am); sh.position.y = 0.5;
    const hd = new THREE.Mesh(new THREE.ConeGeometry(R * 0.12, 0.22, 14), am); hd.position.y = 1; arrow.add(sh, hd); arrow.scale.set(1, R, 1); hd.scale.set(1, 1 / R * R * 0.9, 1); grp.add(arrow);
    const tipGlow = glow(col, R * 0.9, grp);
    const up = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3(), cc = new THREE.Color();
    grp.userData.set = (v, len = 1) => { d.set(v[0], v[2], -v[1]); const L = d.length() || 1e-3; arrow.quaternion.setFromUnitVectors(up, d.clone().normalize()); arrow.scale.set(1, R * len * L, 1); tipGlow.position.copy(d).normalize().multiplyScalar(R * len * L); const z = v[2] / L; cc.setHex(z > 0.35 ? CYAN : z < -0.35 ? PINK : VIOLET); am.emissive.copy(cc); tipGlow.material.color.copy(cc); };
    return grp;
  };

  // exhibits grid
  const IDS = ['cBit', 'cSuper', 'cMeasure', 'cEntangle', 'cInterfere', 'cGate', 'cScale', 'cAlgo', 'cDecohere', 'cCold', 'cQEC', 'cLoop'];
  const TITLES = ['Bit vs qubit', 'Superposition', 'Measurement', 'Entanglement', 'Interference', 'Quantum gates', 'Exponential power', 'Quantum search', 'Decoherence', 'Why so cold?', 'Error correction', 'How it runs'];
  const grid = cols => IDS.map((_, i) => cols === 4 ? [(i % 4 - 1.5) * 6.4, 0, (Math.floor(i / 4) - 1) * 6.6] : [(i % 3 - 1) * 5.0, 0, (Math.floor(i / 3) - 1.5) * 6.0]);
  const POS = grid(4); const groups = [];
  const tops = {};
  IDS.forEach((id, i) => {
    const [x, , z] = POS[i]; const grp = new THREE.Group(); grp.position.set(x, 0, z); g.add(grp); groups.push(grp);
    add(new THREE.CylinderGeometry(1.75, 1.95, 0.35, 48), M(0x1a2236, { metalness: 0.5 }), 0, 0.175, 0, grp);
    const ring = add(new THREE.TorusGeometry(1.76, 0.035, 8, 64), new THREE.MeshBasicMaterial({ color: 0x4f8cff }), 0, 0.36, 0, grp); ring.rotation.x = Math.PI / 2;
    const num = textSprite(String(i + 1), { size: 0.5, color: '#1a1205', bg: '#f2c063' }); num.position.set(-1.5, 0.75, 1.3); grp.add(num);
    const title = textSprite(TITLES[i], { size: 0.42 }); title.position.set(0, 3.2, -0.4); grp.add(title);
    const hit = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 4.2, 16), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false })); hit.position.y = 1.8; grp.add(hit);
    const top = new THREE.Group(); top.position.y = 1.7; grp.add(top); tops[id] = top;
    reg(id, grp);
  });
  // walking path between exhibits
  const pathPts = POS.map(([x, , z]) => new THREE.Vector3(x, 0.03, z + 2.3));
  const pathMesh = add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pathPts, false, 'catmullrom', 0.2), 300, 0.04, 6), new THREE.MeshBasicMaterial({ color: 0x2b4fa8 }));
  const startSign = textSprite('Start here → tap any exhibit', { size: 0.36, color: '#f2c063' }); startSign.position.set(POS[0][0], 0.5, POS[0][2] + 3.2); g.add(startSign);
  let curCols = 4;
  S.isolate = id => {
    groups.forEach((gr, i) => { gr.visible = !id || IDS[i] === id; });
    pathMesh.visible = !id; startSign.visible = !id && !startSign.userData.hide;
    if (!id) return null;
    const p = groups[IDS.indexOf(id)].position; return { t: [p.x, 1.9, p.z], th: 0 };
  };
  S.layout = cols => {
    if (cols === curCols) return false; curCols = cols; const P = grid(cols);
    groups.forEach((gr, i) => gr.position.set(P[i][0], 0, P[i][2]));
    pathMesh.geometry.dispose(); pathMesh.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P.map(([x, , z]) => new THREE.Vector3(x, 0.03, z + 2.3)), false, 'catmullrom', 0.2), 300, 0.04, 6);
    startSign.position.set(P[0][0], 0.5, P[0][2] + 3.2); startSign.userData.hide = cols !== 4; startSign.visible = cols === 4;
    g.updateMatrixWorld(true); return true;
  };

  // ---- 1. bit vs qubit ----
  const A = {};
  { const t = tops.cBit; const sw = new THREE.Group(); sw.position.x = -0.85; t.add(sw);
    add(new THREE.BoxGeometry(0.7, 1.0, 0.3), M(0x2a3142), 0, 0, 0, sw); const lever = new THREE.Group(); sw.add(lever); add(new THREE.BoxGeometry(0.12, 0.5, 0.12), M(0xe9edf3), 0, 0.25, 0.15, lever);
    const lamp = add(new THREE.SphereGeometry(0.16, 20, 12), E(CYAN, 1), 0, 0.75, 0, sw); const b = blochGroup(0.7); b.position.set(0.85, 0.2, 0); t.add(b); A.bit = { lever, lamp, b }; }
  // ---- 2. superposition: spinning coin ----
  { const t = tops.cSuper; const coin = add(new THREE.CylinderGeometry(0.85, 0.85, 0.08, 48), [M(GOLD, { metalness: 1, roughness: 0.2 }), E(CYAN, 0.8), E(PINK, 0.8)], 0, 0.4, 0, t); coin.rotation.x = Math.PI / 2;
    const s0 = textSprite('0', { size: 0.5, color: '#38d6ff' }), s1 = textSprite('1', { size: 0.5, color: '#ff4f9a' }); s0.position.set(-1.1, 1.0, 0); s1.position.set(1.1, 1.0, 0); t.add(s0, s1); A.sup = { coin, s0, s1 }; }
  // ---- 3. measurement ----
  { const t = tops.cMeasure; const b = blochGroup(0.9); b.position.y = 0.5; t.add(b); const flash = glow(0xffffff, 0.1, t); flash.position.y = 0.5;
    const eye = add(new THREE.TorusGeometry(0.25, 0.05, 8, 24), M(GOLD, { metalness: 1 }), 1.3, 1.2, 0, t); A.meas = { b, flash, eye, last: -1, res: 1 }; }
  // ---- 4. entanglement ----
  { const t = tops.cEntangle; const ma = E(VIOLET, 0.9), mb = E(VIOLET, 0.9);
    const a = add(new THREE.SphereGeometry(0.4, 28, 14), ma, -1.0, 0.5, 0, t), b = add(new THREE.SphereGeometry(0.4, 28, 14), mb, 1.0, 0.5, 0, t);
    const pts = []; for (let i = 0; i <= 40; i++) pts.push(new THREE.Vector3(-0.6 + i / 40 * 1.2, 0.5, 0));
    const link = add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.04, 6), new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0.8 }), 0, 0, 0, t);
    A.ent = { ma, mb, link, a, b }; }
  // ---- 5. interference: water surface ----
  { const t = tops.cInterfere; const N = 56, geo = new THREE.PlaneGeometry(3.0, 3.0, N, N); geo.rotateX(-Math.PI / 2);
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 3), 3));
    const m = add(geo, new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.3, roughness: 0.35, side: THREE.DoubleSide }), 0, 0.1, 0, t);
    const src = [[-0.6, -1.2], [0.6, -1.2]].map(([x, z]) => { const s = add(new THREE.SphereGeometry(0.09, 12, 8), E(GOLD, 1.2), x, 0.3, z, t); return s; });
    A.wav = { geo, m, src }; }
  // ---- 6. gates: pulse rotates arrow ----
  { const t = tops.cGate; const b = blochGroup(0.85); b.position.set(0.3, 0.6, 0); t.add(b); const pulse = glow(GOLD, 0.6, t);
    const line = add(new THREE.CylinderGeometry(0.03, 0.03, 1.4, 8), M(0x9aa3b5, { metalness: 0.9 }), -1.15, 0.6, 0, t); line.rotation.z = Math.PI / 2;
    const lab = textSprite('X', { size: 0.4, color: '#f2c063' }); lab.position.set(-1.3, 1.25, 0); t.add(lab); A.gate = { b, pulse, lab, labSet: '' }; }
  // ---- 7. exponential: doubling cubes ----
  { const t = tops.cScale; const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 0.16, 0.16), E(CYAN, 0.7), 256); t.add(inst);
    const lab = new THREE.Group(); t.add(lab); A.scale = { inst, lab, last: -1 }; }
  // ---- 8. quantum search: 8 boxes with amplitude bars ----
  { const t = tops.cAlgo; const boxes = [], bars = [];
    for (let i = 0; i < 8; i++) { const x = (i - 3.5) * 0.36; boxes.push(add(new THREE.BoxGeometry(0.28, 0.28, 0.28), M(i === 5 ? 0x6b5320 : 0x2a3142), x, 0, 0, t)); const bm = E(i === 5 ? GOLD : CYAN, 0.8); const bar = add(new THREE.BoxGeometry(0.22, 1, 0.22), bm, x, 0.5, 0, t); bars.push({ bar, bm }); }
    const prize = glow(GOLD, 0.1, t); prize.position.set((5 - 3.5) * 0.36, 0.1, 0); A.algo = { bars, prize, cur: new Array(8).fill(0) }; }
  // ---- 9. decoherence ----
  { const t = tops.cDecohere; const b = blochGroup(0.85); b.position.y = 0.6; t.add(b);
    const parts = Array.from({ length: 14 }, () => { const s = glow(HOT, 0.25, t); s.userData.a = Math.random() * 6.28; s.userData.e = Math.random() * 2 - 1; s.userData.o = Math.random(); return s; }); A.dec = { b, parts }; }
  // ---- 10. cold: box of particles + thermometer ----
  { const t = tops.cCold; add(new THREE.BoxGeometry(2.0, 1.4, 1.2), new THREE.MeshPhysicalMaterial({ color: 0x9fd4ff, transparent: true, opacity: 0.12, roughness: 0.05, depthWrite: false, side: THREE.DoubleSide }), -0.2, 0.5, 0, t);
    const parts = Array.from({ length: 22 }, () => { const s = add(new THREE.SphereGeometry(0.06, 10, 6), E(HOT, 1), 0, 0, 0, t); s.userData.p = [Math.random(), Math.random(), Math.random()]; s.userData.v = [Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5]; return s; });
    add(new THREE.CylinderGeometry(0.09, 0.09, 1.5, 12), new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.2 }), 1.15, 0.55, 0, t);
    const merc = add(new THREE.CylinderGeometry(0.06, 0.06, 1, 10), E(HOT, 1), 1.15, 0.2, 0, t); const bulb = add(new THREE.SphereGeometry(0.13, 12, 8), E(HOT, 1), 1.15, -0.25, 0, t);
    A.cold = { parts, merc, bulb }; }
  // ---- 11. error correction ----
  { const t = tops.cQEC; const data = [], checks = [];
    for (let i = 0; i < 5; i++) { const m = E(CYAN, 0.9); data.push({ s: add(new THREE.SphereGeometry(0.2, 18, 10), m, (i - 2) * 0.55, 0.3, 0, t), m }); }
    for (let i = 0; i < 4; i++) { const m = E(0x5f6fa8, 0.3); checks.push({ s: add(new THREE.BoxGeometry(0.2, 0.2, 0.2), m, (i - 1.5) * 0.55, 0.95, 0, t), m }); }
    A.qec = { data, checks }; }
  // ---- 12. the loop: mini machine ----
  { const t = tops.cLoop; const pts = [[-1.2, 0, 0.6], [-1.1, 0.2, -0.6], [0, 1.3, -0.7], [0.1, 0.2, -0.2], [1.1, 0.3, -0.5], [1.2, 0, 0.6], [0, 0, 0.9], [-1.2, 0, 0.6]].map(p => new THREE.Vector3(...p));
    const curve = new THREE.CatmullRomCurve3(pts, true); add(new THREE.TubeGeometry(curve, 120, 0.03, 6, true), M(0x3a4a70), 0, 0, 0, t);
    add(new THREE.BoxGeometry(0.45, 0.04, 0.3), M(0x9aa3b5, { metalness: 0.8 }), -1.2, 0, 0.6, t); add(new THREE.BoxGeometry(0.45, 0.28, 0.02), E(0x223355, 0.5), -1.2, 0.15, 0.46, t);
    add(new THREE.BoxGeometry(0.4, 0.35, 0.3), M(0x1b2232), -1.1, 0.15, -0.6, t);
    [0.9, 0.65, 0.4].forEach((y, k) => add(new THREE.CylinderGeometry(0.3 - k * 0.05, 0.3 - k * 0.05, 0.04, 24), M(GOLD, { metalness: 1, roughness: 0.2 }), 0, y, -0.6, t));
    add(new THREE.CylinderGeometry(0.2, 0.2, 0.45, 3), M(0x2f9e8f), 1.1, 0.3, -0.5, t).rotation.z = Math.PI / 2;
    add(new THREE.BoxGeometry(0.5, 0.35, 0.03), E(0x403010, 0.6), 1.2, 0.2, 0.6, t);
    const pk = glow(GOLD, 0.35, t); A.loop = { curve, pk }; }

  S.home = { t: [0, 0.4, 0.9], r: 27, th: 0, ph: 0.78 };
  S.mobileHome = { t: [0, 0.4, 1.4], r: 47, th: 0, ph: 0.58 };
  S.fog = [45, 140];
  const tmp = new THREE.Color(), m4 = new THREE.Matrix4();
  S.update = (t) => {
    // 1
    { const on = Math.floor(t / 1.5) % 2; A.bit.lever.rotation.x = on ? -0.5 : 0.5; A.bit.lamp.material.emissive.setHex(on ? PINK : CYAN);
      const th = (Math.sin(t * 0.8) + 1) / 2 * Math.PI, ph = t * 1.3; A.bit.b.userData.set([Math.sin(th) * Math.cos(ph), Math.sin(th) * Math.sin(ph), Math.cos(th)]); }
    // 2
    { const spin = (t % 5) < 3.8; A.sup.coin.rotation.z = spin ? t * 14 : 0; A.sup.coin.rotation.x = spin ? Math.PI / 2 : Math.PI / 2; A.sup.coin.position.y = spin ? 0.4 + Math.abs(Math.sin(t * 3)) * 0.15 : 0.4;
      const f = spin ? (Math.sin(t * 6) + 1) / 2 : 1; A.sup.s0.material.opacity = spin ? 0.4 + f * 0.6 : 1; A.sup.s1.material.opacity = spin ? 1.4 - f : 0.15; }
    // 3
    { const cyc = t % 4, k = Math.floor(t / 4); if (k !== A.meas.last) { A.meas.last = k; A.meas.res = Math.sin(k * 91.7) > 0 ? 1 : -1; }
      A.meas.b.userData.set(cyc < 2.6 ? [Math.cos(t * 2), Math.sin(t * 2), 0] : [0, 0, A.meas.res]); A.meas.flash.scale.setScalar(cyc > 2.6 && cyc < 2.9 ? 3.5 : 0.01); A.meas.eye.rotation.y = t; }
    // 4
    { const cyc = t % 3, k = Math.floor(t / 3), res = Math.sin(k * 51.3) > 0; const col = cyc < 1.6 ? VIOLET : res ? CYAN : PINK;
      A.ent.ma.emissive.setHex(col); A.ent.mb.emissive.setHex(col); A.ent.a.position.y = A.ent.b.position.y = 0.5 + Math.sin(t * 2) * 0.08; A.ent.link.material.opacity = 0.5 + 0.4 * Math.sin(t * 6); }
    // 5
    { const p = A.wav.geo.attributes.position, c = A.wav.geo.attributes.color;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); const d1 = Math.hypot(x + 0.6, z + 1.2), d2 = Math.hypot(x - 0.6, z + 1.2); const y = (Math.sin(d1 * 9 - t * 4) + Math.sin(d2 * 9 - t * 4)) * 0.06; p.setY(i, y);
        const k = THREE.MathUtils.clamp(y / 0.12 * 0.5 + 0.5, 0, 1); tmp.setHex(0x1b2a6b).lerp(tmp.clone().setHex(0x7fe8ff), k); c.setXYZ(i, tmp.r, tmp.g, tmp.b); }
      p.needsUpdate = true; c.needsUpdate = true; A.wav.geo.computeVertexNormals(); }
    // 6
    { const cyc = t % 6, gate = cyc < 3 ? 'X' : 'H', ph = cyc % 3; const k = THREE.MathUtils.clamp((ph - 0.8) / 1.4, 0, 1);
      if (A.gate.labSet !== gate) { A.gate.labSet = gate; const nl = textSprite(gate, { size: 0.4, color: '#f2c063' }); A.gate.lab.material.map = nl.material.map; A.gate.lab.scale.copy(nl.scale); A.gate.lab.material.needsUpdate = true; }
      const ax = gate === 'X' ? [1, 0, 0] : [Math.SQRT1_2, 0, Math.SQRT1_2]; const a = Math.PI * k, c0 = Math.cos(a), s0 = Math.sin(a), d = ax[2];
      const v = [ax[0] * d * (1 - c0) + ax[1] * s0 * 0, -ax[0] * s0 + 0, c0 + ax[2] * d * (1 - c0)]; A.gate.b.userData.set(v);
      A.gate.pulse.position.set(-1.85 + Math.min(1, ph / 0.8) * 1.4, 0.6, 0); A.gate.pulse.scale.setScalar(ph < 0.9 ? 0.6 : 0.01); }
    // 7
    { const n = 1 + Math.floor(t / 1.1) % 8, N = 2 ** n; if (n !== A.scale.last) { A.scale.last = n; const side = Math.ceil(Math.cbrt(N)); let i = 0;
        for (; i < N; i++) { const x = i % side, y = Math.floor(i / (side * side)), z = Math.floor(i / side) % side; m4.makeTranslation((x - (side - 1) / 2) * 0.19, 0.1 + y * 0.19, (z - (side - 1) / 2) * 0.19); A.scale.inst.setMatrixAt(i, m4); }
        A.scale.inst.count = N; A.scale.inst.instanceMatrix.needsUpdate = true; A.scale.lab.clear(); const s = textSprite(`${n} qubit${n > 1 ? 's' : ''} → ${N}`, { size: 0.3, color: '#f2c063' }); s.position.set(0, 1.6, 0); A.scale.lab.add(s); } }
    // 8
    { const steps = [[1, 0, 0, 0, 0, 0, 0, 0], Array(8).fill(0.354), [0.354, 0.354, 0.354, 0.354, 0.354, -0.354, 0.354, 0.354], [0.177, 0.177, 0.177, 0.177, 0.177, 0.884, 0.177, 0.177], [0.177, 0.177, 0.177, 0.177, 0.177, -0.884, 0.177, 0.177], [-0.088, -0.088, -0.088, -0.088, -0.088, 0.972, -0.088, -0.088], [0, 0, 0, 0, 0, 1, 0, 0]];
      const si = Math.floor(t / 1.4) % steps.length; const tgt = steps[si];
      A.algo.bars.forEach((b, i) => { A.algo.cur[i] += (tgt[i] - A.algo.cur[i]) * 0.08; const v = A.algo.cur[i]; const h = Math.max(0.02, Math.abs(v) * 1.6); b.bar.scale.y = h; b.bar.position.y = v >= 0 ? 0.16 + h / 2 : -0.16 - h / 2 + 0.3; b.bm.emissive.setHex(i === 5 ? GOLD : v < 0 ? PINK : CYAN); });
      A.algo.prize.scale.setScalar(si === 6 ? 1.4 : 0.01); }
    // 9
    { const tt = t % 7, r = Math.exp(-tt / 2.4), z = 1 - Math.exp(-tt / 4); A.dec.b.userData.set([r * Math.cos(tt * 4), r * Math.sin(tt * 4), z * 0.9]);
      A.dec.parts.forEach(p => { const k = (t * 0.5 + p.userData.o) % 1; const R = 1.8 * (1 - k); p.position.set(Math.cos(p.userData.a) * R, 0.6 + p.userData.e * R * 0.6, Math.sin(p.userData.a) * R); p.material.opacity = k; }); }
    // 10
    { const hot = Math.floor(t / 3.5) % 2 === 0, sp = hot ? 2.2 : 0.08; A.cold.parts.forEach(p => { const P = p.userData.p, V = p.userData.v; for (let j = 0; j < 3; j++) { P[j] += V[j] * sp * 0.016 * 3; if (P[j] < 0 || P[j] > 1) { V[j] *= -1; P[j] = THREE.MathUtils.clamp(P[j], 0, 1); } } p.position.set(-1.1 + P[0] * 1.8, -0.1 + P[1] * 1.2, -0.5 + P[2] * 1.0); p.material.emissive.setHex(hot ? HOT : CYAN); });
      const lvl = hot ? 0.95 : 0.1; A.cold.merc.scale.y += (lvl - A.cold.merc.scale.y) * 0.05; A.cold.merc.position.y = -0.2 + A.cold.merc.scale.y / 2; A.cold.merc.material.emissive.setHex(hot ? HOT : CYAN); A.cold.bulb.material.emissive.setHex(hot ? HOT : CYAN); }
    // 11
    { const ph = t % 5, err = ph > 1.2 && ph < 3.8; A.qec.data.forEach((d, i) => d.m.emissive.setHex(err && i === 2 ? PINK : CYAN)); A.qec.checks.forEach((c, i) => c.m.emissive.setHex(err && ph > 2.4 && (i === 1 || i === 2) ? GOLD : 0x5f6fa8)); A.qec.checks.forEach(c => c.m.emissiveIntensity = 0.9); }
    // 12
    { A.loop.curve.getPointAt((t * 0.12) % 1, A.loop.pk.position); }
  };
  return S;
}
